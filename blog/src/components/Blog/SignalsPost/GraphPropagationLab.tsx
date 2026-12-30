import type { GraphNodeSpec, PresetGraph, PresetId } from './graphPresets';
import type { TraceEvent } from './reactiveCore';
import type { ReplayView } from './traceReplay';
import type { LabComponentProps } from './types';
import { ChevronsRight, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { createPreset, GRAPH_VIEW } from './graphPresets';
import { useLabVisibility, useReducedMotion } from './hooks';
import { SIGNALS_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';
import { beginAction, phaseAt, replay } from './traceReplay';

type PlayMode = 'auto' | 'step';
type Speed = '0.5' | '1' | '2';

interface Playback {
  base: ReplayView;
  events: TraceEvent[];
  cursor: number;
  actionLabel: string | null;
}

interface LabState {
  presetId: PresetId;
  graph: PresetGraph;
  playback: Playback;
}

const BASE_INTERVAL_MS = 460;
const LOG_LINES = 4;

function initState(presetId: PresetId): LabState {
  const graph = createPreset(presetId);
  return { presetId, graph, playback: { base: graph.baseView, events: [], cursor: 0, actionLabel: null } };
}

function edgePath(from: GraphNodeSpec, to: GraphNodeSpec): string {
  const half = GRAPH_VIEW.nodeWidth / 2;
  const x1 = from.x + half;
  const x2 = to.x - half - 4;
  const dx = Math.max(24, (x2 - x1) / 2);
  return `M${x1} ${from.y} C${x1 + dx} ${from.y} ${x2 - dx} ${to.y} ${x2} ${to.y}`;
}

function nodeShape(node: GraphNodeSpec): { points?: string; rx: number } {
  const { nodeWidth: w, nodeHeight: h } = GRAPH_VIEW;
  const left = node.x - w / 2;
  const top = node.y - h / 2;
  if (node.kind === 'effect') {
    const c = 9;
    const points = [
      [left + c, top],
      [left + w - c, top],
      [left + w, top + c],
      [left + w, top + h - c],
      [left + w - c, top + h],
      [left + c, top + h],
      [left, top + h - c],
      [left, top + c],
    ].map((point) => point.join(',')).join(' ');
    return { points, rx: 0 };
  }
  return { rx: node.kind === 'source' ? h / 2 : 6 };
}

export function GraphPropagationLab({ locale = 'ko' }: LabComponentProps) {
  const copy = SIGNALS_LABS_COPY[locale].graph;
  const reducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const isActive = useLabVisibility(stageRef);

  const [state, setState] = useState<LabState>(() => initState('diamond'));
  const stateRef = useRef(state);
  const [userMode, setUserMode] = useState<PlayMode | null>(null);
  const [speed, setSpeed] = useState<Speed>('1');
  const mode: PlayMode = userMode ?? (reducedMotion ? 'step' : 'auto');

  const commit = (next: LabState) => {
    stateRef.current = next;
    setState(next);
  };

  const { graph, playback, presetId } = state;
  const view = useMemo(() => replay(playback.base, playback.events, playback.cursor), [playback]);
  const total = playback.events.length;
  const finished = playback.cursor >= total;
  const lastEvent = playback.cursor > 0 ? playback.events[playback.cursor - 1] : null;

  const nodeById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph]);
  const nameOf = (id: number) => nodeById.get(id)?.label ?? `#${id}`;

  // Auto mode walks through the recorded events one by one.
  useEffect(() => {
    if (mode !== 'auto' || !isActive || playback.cursor >= playback.events.length)
      return;
    const timer = window.setTimeout(() => {
      const current = stateRef.current;
      if (current.playback.cursor >= current.playback.events.length)
        return;
      commit({ ...current, playback: { ...current.playback, cursor: current.playback.cursor + 1 } });
    }, BASE_INTERVAL_MS / Number(speed));
    return () => window.clearTimeout(timer);
  }, [mode, isActive, playback, speed]);

  const startPlayback = (label: string, body: () => void) => {
    const current = stateRef.current;
    // Finish whatever was still replaying, then record the new action against the live graph.
    const settled = replay(current.playback.base, current.playback.events);
    const events = current.graph.perform(body).slice();
    commit({
      ...current,
      playback: { base: beginAction(settled), events, cursor: Math.min(1, events.length), actionLabel: label },
    });
  };

  const runAction = (actionId: string) => {
    const action = stateRef.current.graph.actions.find((candidate) => candidate.id === actionId);
    if (action)
      startPlayback(copy.actions[actionId] ?? actionId, action.run);
  };

  const readNode = (node: GraphNodeSpec) => {
    if (node.read)
      startPlayback(copy.readNode(node.label), node.read);
  };

  const changePreset = (next: PresetId) => {
    commit(initState(next));
  };

  const stepForward = () => {
    const current = stateRef.current;
    if (current.playback.cursor < current.playback.events.length)
      commit({ ...current, playback: { ...current.playback, cursor: current.playback.cursor + 1 } });
  };

  const phase = lastEvent === null ? 'idle' : finished ? 'done' : phaseAt(playback.events, playback.cursor - 1);
  const logEvents = playback.events.slice(Math.max(0, playback.cursor - LOG_LINES), playback.cursor);
  const noPropagation = total > 0 && playback.events.every((event) => event.type === 'set') && playback.actionLabel !== null;

  const stage = (
    <div ref={stageRef} className="px-2 pb-2 pt-2.5 sm:px-3">
      <ul className="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 px-1 text-[11px] text-muted-foreground" aria-label="legend">
        {(['clean', 'check', 'dirty'] as const).map((color) => (
          <li key={color} className="flex items-center gap-1.5 font-mono">
            <span className="sg-legend-dot" data-color={color} aria-hidden="true" />
            {copy.legend[color]}
          </li>
        ))}
      </ul>

      <svg
        viewBox={`0 0 ${GRAPH_VIEW.width} ${GRAPH_VIEW.height}`}
        className="sg-graph"
        role="group"
        aria-label={copy.ariaGraph}
        data-testid="graph-svg"
      >
        <defs>
          <marker id="sg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="sg-arrow-head" />
          </marker>
          <marker id="sg-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="sg-arrow-head sg-arrow-head--active" />
          </marker>
        </defs>

        {view.edges.map((edge) => {
          const [sourceId, observerId] = edge.split('>').map(Number);
          const from = nodeById.get(sourceId);
          const to = nodeById.get(observerId);
          if (!from || !to)
            return null;
          const active = view.active !== null && view.active.cause === sourceId && view.active.id === observerId;
          return (
            <path
              key={edge}
              d={edgePath(from, to)}
              className="sg-edge"
              data-active={active}
              data-testid={`graph-edge-${from.label}-${to.label}`}
              markerEnd={active ? 'url(#sg-arrow-active)' : 'url(#sg-arrow)'}
            />
          );
        })}

        {graph.nodes.map((node) => {
          const color = view.colors[node.id] ?? 'clean';
          const ran = (view.runs[node.id] ?? 0) > 0;
          const skipped = view.skipped[node.id];
          const active = view.active?.id === node.id;
          const shape = nodeShape(node);
          const interactive = node.read !== null && node.kind === 'computed';
          const valueText = node.kind === 'effect' ? (ran ? 'ran' : '') : (view.values[node.id] ?? '');
          return (
            <g
              key={node.id}
              className="sg-node"
              data-testid={`graph-node-${node.label}`}
              data-color={color}
              data-kind={node.kind}
              data-ran={ran}
              data-skipped={skipped ?? undefined}
              data-active={active}
              data-interactive={interactive}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? copy.readNode(node.label) : undefined}
              onClick={interactive ? () => readNode(node) : undefined}
              onKeyDown={interactive
                ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      readNode(node);
                    }
                  }
                : undefined}
            >
              {shape.points
                ? <polygon points={shape.points} className="sg-node-box" />
                : (
                    <rect
                      x={node.x - GRAPH_VIEW.nodeWidth / 2}
                      y={node.y - GRAPH_VIEW.nodeHeight / 2}
                      width={GRAPH_VIEW.nodeWidth}
                      height={GRAPH_VIEW.nodeHeight}
                      rx={shape.rx}
                      className="sg-node-box"
                    />
                  )}
              <text x={node.x} y={node.y - 2} textAnchor="middle" className="sg-node-label">{node.label}</text>
              <text x={node.x} y={node.y + 14} textAnchor="middle" className="sg-node-value">{valueText}</text>
              {skipped && (
                <text x={node.x} y={node.y + GRAPH_VIEW.nodeHeight / 2 + 13} textAnchor="middle" className="sg-node-tag">
                  {copy.tags[skipped]}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="mt-1 px-1" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-testid="graph-phase" data-phase={phase}>
          <span
            className={cn(
              'rounded border px-1.5 py-px font-mono text-[11px] font-semibold',
              phase === 'push' && 'border-amber-500/50 text-amber-700 dark:text-amber-300',
              phase === 'pull' && 'border-emerald-500/50 text-emerald-700 dark:text-emerald-300',
              (phase === 'idle' || phase === 'done') && 'border-border text-muted-foreground',
            )}
          >
            {phase === 'idle' ? '-' : phase === 'done' ? 'done' : phase}
          </span>
          <span className="text-muted-foreground">{copy.phase[phase]}</span>
          <span className="ml-auto font-mono tabular-nums text-muted-foreground" data-testid="graph-event-count">
            {playback.cursor}
            /
            {total}
          </span>
        </div>
        <ol className="sg-log" data-testid="graph-log">
          {noPropagation && finished
            ? <li className="text-muted-foreground">{copy.nothingHappened}</li>
            : logEvents.map((event, index) => {
                const position = playback.cursor - logEvents.length + index;
                const isLast = position === playback.cursor - 1;
                return (
                  <li key={position} data-current={isLast} className={cn(isLast ? 'text-foreground' : 'text-muted-foreground')}>
                    <span className="sg-log-index">{String(position + 1).padStart(2, '0')}</span>
                    {copy.caption(event, nameOf)}
                  </li>
                );
              })}
        </ol>
      </div>
    </div>
  );

  const controls = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <LabSegmented
          label={copy.preset}
          value={presetId}
          onChange={changePreset}
          testIdPrefix="graph-preset"
          options={(Object.keys(copy.presets) as PresetId[]).map((value) => ({ value, label: copy.presets[value] }))}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {graph.actions.map((action) => (
            <LabButton
              key={action.id}
              variant="primary"
              testId={`graph-action-${action.id}`}
              icon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => runAction(action.id)}
            >
              {copy.actions[action.id] ?? action.id}
            </LabButton>
          ))}
        </div>
        <LabSegmented
          label={copy.mode}
          value={mode}
          onChange={setUserMode}
          testIdPrefix="graph-mode"
          options={[{ value: 'auto', label: copy.modes.auto }, { value: 'step', label: copy.modes.step }]}
        />
        {mode === 'step'
          ? (
              <LabButton
                testId="graph-next"
                disabled={finished}
                icon={<ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={stepForward}
              >
                {copy.next}
              </LabButton>
            )
          : (
              <LabSegmented
                label={copy.speed}
                value={speed}
                onChange={setSpeed}
                testIdPrefix="graph-speed"
                options={[{ value: '0.5', label: '0.5x' }, { value: '1', label: '1x' }, { value: '2', label: '2x' }]}
              />
            )}
      </div>
    </div>
  );

  return (
    <LabFrame
      locale={locale}
      badge={copy.badge}
      title={copy.title}
      hint={copy.hint}
      testId="signals-lab-graph"
      reducedMotion={reducedMotion}
      onReset={() => changePreset(presetId)}
      stage={stage}
      controls={controls}
    />
  );
}
