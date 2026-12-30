import type { NodeColor, NodeKind, Readable, TraceEvent, Writable } from './reactiveCore';
import type { ReplayView } from './traceReplay';
import { createReactiveCore } from './reactiveCore';
import { createReplayView, edgeKey } from './traceReplay';

export type PresetId = 'diamond' | 'cutoff' | 'dynamic';

export const GRAPH_VIEW = { width: 500, height: 300, nodeWidth: 84, nodeHeight: 46 } as const;

export interface GraphNodeSpec {
  id: number;
  label: string;
  kind: NodeKind;
  x: number;
  y: number;
  /** Reads a computed node; clicking it in the lab shows that reading is what triggers recomputation. */
  read: (() => void) | null;
}

export interface GraphAction {
  id: string;
  run: () => void;
}

export interface PresetGraph {
  id: PresetId;
  nodes: GraphNodeSpec[];
  actions: GraphAction[];
  baseView: ReplayView;
  /** Runs `body` while recording every trace event it causes. */
  perform: (body: () => void) => TraceEvent[];
  /** Current core state, used by tests to compare against the replay. */
  snapshot: () => { colors: Record<number, NodeColor>; edges: string[] };
}

interface NodeEntry {
  label: string;
  handle: Readable<unknown> | { id: number; info: () => { color: NodeColor; sourceIds: number[] } };
  kind: NodeKind;
  x: number;
  y: number;
  readable: Readable<unknown> | null;
}

function buildGraph(id: PresetId, entries: NodeEntry[], actions: GraphAction[], recorder: { active: boolean; events: TraceEvent[] }): PresetGraph {
  const nodes: GraphNodeSpec[] = entries.map((entry) => ({
    id: entry.handle.id,
    label: entry.label,
    kind: entry.kind,
    x: entry.x,
    y: entry.y,
    read: entry.readable ? () => void entry.readable?.peek() : null,
  }));

  const snapshot = () => {
    const colors: Record<number, NodeColor> = {};
    const edges: string[] = [];
    for (const entry of entries) {
      const info = entry.handle.info();
      colors[entry.handle.id] = info.color;
      for (const sourceId of info.sourceIds)
        edges.push(edgeKey(sourceId, entry.handle.id));
    }
    return { colors, edges };
  };

  const values: Record<number, string> = {};
  for (const entry of entries) {
    if (entry.kind !== 'effect' && entry.readable)
      values[entry.handle.id] = String(entry.readable.peek());
  }
  const initial = snapshot();
  const baseView = createReplayView(values, initial.edges, initial.colors);

  return {
    id,
    nodes,
    actions,
    baseView,
    perform: (body) => {
      recorder.events = [];
      recorder.active = true;
      try {
        body();
      }
      finally {
        recorder.active = false;
      }
      return recorder.events;
    },
    snapshot,
  };
}

function source<T>(handle: Writable<T>, label: string, x: number, y: number): NodeEntry {
  return { label, handle, kind: 'source', x, y, readable: handle };
}

function derived<T>(handle: Readable<T>, label: string, x: number, y: number): NodeEntry {
  return { label, handle, kind: 'computed', x, y, readable: handle };
}

export function createPreset(id: PresetId): PresetGraph {
  const recorder = { active: false, events: [] as TraceEvent[] };
  const core = createReactiveCore({
    onTrace: (event) => {
      if (recorder.active)
        recorder.events.push(event);
    },
  });

  if (id === 'diamond') {
    const a = core.signal(1, { name: 'a' });
    const b = core.signal(10, { name: 'b' });
    const sum = core.computed(() => a.get() + b.get(), { name: 'sum' });
    const double = core.computed(() => a.get() * 2, { name: 'double' });
    const isEven = core.computed(() => a.get() % 2 === 0, { name: 'isEven' });
    const unread = core.computed(() => double.get() * 100, { name: 'unread' });
    const total = core.computed(() => sum.get() + double.get(), { name: 'total' });
    const render = core.effect(() => {
      total.get();
      isEven.get();
    }, { name: 'render' });
    return buildGraph(
      id,
      [
        source(b, 'b', 52, 48),
        source(a, 'a', 52, 152),
        derived(sum, 'sum', 190, 48),
        derived(double, 'double', 190, 122),
        derived(isEven, 'isEven', 190, 196),
        derived(total, 'total', 330, 84),
        derived(unread, 'unread', 330, 252),
        { label: 'render', handle: render, kind: 'effect', x: 450, y: 140, readable: null },
      ],
      [
        { id: 'a-inc', run: () => a.update((value) => value + 1) },
        { id: 'b-inc', run: () => b.update((value) => value + 1) },
      ],
      recorder,
    );
  }

  if (id === 'cutoff') {
    const a = core.signal(1, { name: 'a' });
    const double = core.computed(() => a.get() * 2, { name: 'double' });
    const parity = core.computed(() => a.get() % 2, { name: 'parity' });
    const label = core.computed(() => (parity.get() === 0 ? 'even' : 'odd'), { name: 'label' });
    const log = core.effect(() => {
      double.get();
    }, { name: 'log' });
    const render = core.effect(() => {
      label.get();
    }, { name: 'render' });
    return buildGraph(
      id,
      [
        source(a, 'a', 52, 136),
        derived(double, 'double', 190, 62),
        derived(parity, 'parity', 190, 210),
        derived(label, 'label', 330, 210),
        { label: 'log', handle: log, kind: 'effect', x: 330, y: 62, readable: null },
        { label: 'render', handle: render, kind: 'effect', x: 450, y: 210, readable: null },
      ],
      [
        { id: 'a-inc1', run: () => a.update((value) => value + 1) },
        { id: 'a-inc2', run: () => a.update((value) => value + 2) },
      ],
      recorder,
    );
  }

  const show = core.signal(true, { name: 'show' });
  const a = core.signal(1, { name: 'a' });
  const b = core.signal(100, { name: 'b' });
  const picked = core.computed(() => (show.get() ? a.get() : b.get()), { name: 'picked' });
  const double = core.computed(() => picked.get() * 2, { name: 'double' });
  const render = core.effect(() => {
    double.get();
  }, { name: 'render' });
  return buildGraph(
    'dynamic',
    [
      source(show, 'show', 52, 50),
      source(a, 'a', 52, 150),
      source(b, 'b', 52, 250),
      derived(picked, 'picked', 190, 150),
      derived(double, 'double', 330, 150),
      { label: 'render', handle: render, kind: 'effect', x: 450, y: 150, readable: null },
    ],
    [
      { id: 'toggle', run: () => show.update((value) => !value) },
      { id: 'a-inc', run: () => a.update((value) => value + 1) },
      { id: 'b-inc', run: () => b.update((value) => value + 1) },
    ],
    recorder,
  );
}
