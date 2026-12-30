import type { NodeColor, TraceEvent } from './reactiveCore';

/** What the graph lab shows after applying the first N trace events of one action. */
export interface ReplayView {
  colors: Readonly<Record<number, NodeColor>>;
  values: Readonly<Record<number, string>>;
  /** Edges as `${sourceId}>${observerId}`. */
  edges: readonly string[];
  /** How many times each node recomputed or ran during the current action. */
  runs: Readonly<Record<number, number>>;
  /** Nodes that were checked and then skipped during the current action. */
  skipped: Readonly<Record<number, 'equal' | 'unchanged'>>;
  /** The most recent event, used to pulse the node and the edge it travelled along. */
  active: { id: number; cause: number | null; type: TraceEvent['type'] } | null;
}

export type ReplayPhase = 'push' | 'pull';

export function edgeKey(sourceId: number, observerId: number): string {
  return `${sourceId}>${observerId}`;
}

export function createReplayView(
  values: Readonly<Record<number, string>>,
  edges: readonly string[],
  colors: Readonly<Record<number, NodeColor>>,
): ReplayView {
  return { colors, values, edges, runs: {}, skipped: {}, active: null };
}

/** Starts a new action: keeps colors, values and edges, clears the per-action counters. */
export function beginAction(view: ReplayView): ReplayView {
  return { ...view, runs: {}, skipped: {}, active: null };
}

const PULL_EVENTS: ReadonlySet<TraceEvent['type']> = new Set(['recompute', 'skip-equal', 'effect-run', 'link', 'unlink', 'cycle']);

/**
 * Push marks nodes without running user code; the first recompute, skip or effect run starts the
 * pull phase. A `mark-dirty` that escalates a CHECK node during the pull phase belongs to pull.
 */
export function phaseAt(events: readonly TraceEvent[], index: number): ReplayPhase {
  const firstPull = events.findIndex((event) => PULL_EVENTS.has(event.type));
  return firstPull === -1 || index < firstPull ? 'push' : 'pull';
}

export function applyEvent(view: ReplayView, event: TraceEvent): ReplayView {
  const active = {
    id: event.id,
    cause: 'cause' in event ? event.cause : 'sourceId' in event ? event.sourceId : null,
    type: event.type,
  };
  switch (event.type) {
    case 'set':
      return { ...view, colors: { ...view.colors, [event.id]: 'clean' }, values: { ...view.values, [event.id]: event.value }, active };
    case 'mark-dirty':
      return { ...view, colors: { ...view.colors, [event.id]: 'dirty' }, active };
    case 'mark-check':
      return { ...view, colors: { ...view.colors, [event.id]: 'check' }, active };
    case 'recompute':
      return {
        ...view,
        colors: { ...view.colors, [event.id]: 'clean' },
        values: { ...view.values, [event.id]: event.value },
        runs: { ...view.runs, [event.id]: (view.runs[event.id] ?? 0) + 1 },
        active,
      };
    case 'skip-equal':
      return {
        ...view,
        colors: { ...view.colors, [event.id]: 'clean' },
        skipped: { ...view.skipped, [event.id]: event.reason },
        active,
      };
    case 'effect-run':
      return {
        ...view,
        colors: { ...view.colors, [event.id]: 'clean' },
        runs: { ...view.runs, [event.id]: (view.runs[event.id] ?? 0) + 1 },
        active,
      };
    case 'link': {
      const key = edgeKey(event.sourceId, event.id);
      return view.edges.includes(key) ? { ...view, active } : { ...view, edges: [...view.edges, key], active };
    }
    case 'unlink': {
      const key = edgeKey(event.sourceId, event.id);
      return { ...view, edges: view.edges.filter((edge) => edge !== key), active };
    }
    case 'cycle':
    case 'dispose':
      return { ...view, active };
  }
}

export function replay(base: ReplayView, events: readonly TraceEvent[], count = events.length): ReplayView {
  let view = base;
  const limit = Math.min(count, events.length);
  for (let index = 0; index < limit; index++)
    view = applyEvent(view, events[index]);
  return view;
}
