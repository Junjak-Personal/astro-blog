import type {
  PeerId,
  PeerNodeState,
  SyncProtocol,
  SyncStepResult,
  TopologyEdge,
} from './merkleSync';
import type { LabLocale, OptionItem } from './types';
import {
  CheckCircle2,
  GitBranch,
  Link2,
  Pencil,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from './hooks';
import { CRDT_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';
import {
  BUCKET_IDS,
  createInitialNetwork,
  INITIAL_KEYS,
  mutatePeerKey,
  PEER_IDS,
  runSyncStep,
} from './merkleSync';

const NODE_COORDS: Record<PeerId, { x: number; y: number }> = {
  A: { x: 84, y: 54 },
  B: { x: 336, y: 54 },
  C: { x: 336, y: 162 },
  D: { x: 84, y: 162 },
};

const MUTATION_VALUES: readonly string[] = [
  'emerald-v2',
  'offline-rev',
  'merkle-ok',
  'delta-sync',
  'edge-cache',
];

interface MerkleLabState {
  peers: Record<PeerId, PeerNodeState>;
  edges: TopologyEdge[];
  protocol: SyncProtocol;
  activePeer: PeerId;
  selectedKey: string;
  clockMs: number;
  mutationSeq: number;
  lastStep: SyncStepResult | null;
}

function createInitialMerkleState(): MerkleLabState {
  const { peers, edges } = createInitialNetwork(1_700_000_000_000);
  // Seed one initial divergence on Peer A so users see bucket diff immediately
  peers.A = mutatePeerKey(peers.A, 'doc/title', 'CRDT Spec v2 (A)', 1_700_000_000_500);
  return {
    peers,
    edges,
    protocol: 'merkle-delta',
    activePeer: 'A',
    selectedKey: 'task/status',
    clockMs: 1_700_000_001_000,
    mutationSeq: 1,
    lastStep: null,
  };
}

interface MerkleSyncLabProps {
  locale: LabLocale;
}

export function MerkleSyncLab({ locale }: MerkleSyncLabProps) {
  const copy = CRDT_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const baseId = useId();
  const [state, setState] = useState<MerkleLabState>(() => createInitialMerkleState());

  const protocolOptions: readonly OptionItem<SyncProtocol>[] = useMemo(
    () => [
      { value: 'full-state', label: copy.merkle.protoFull },
      { value: 'merkle-delta', label: copy.merkle.protoDelta },
    ],
    [copy.merkle.protoDelta, copy.merkle.protoFull],
  );

  const peerOptions: readonly OptionItem<PeerId>[] = useMemo(
    () => PEER_IDS.map((id) => ({ value: id, label: `Peer ${id}` })),
    [],
  );

  const allConverged = useMemo(() => {
    const hashes = new Set(PEER_IDS.map((id) => state.peers[id].merkle.rootHash));
    return hashes.size === 1;
  }, [state.peers]);

  function handleReset() {
    setState(createInitialMerkleState());
  }

  function handleToggleEdge(edgeId: string) {
    setState((prev) => ({
      ...prev,
      edges: prev.edges.map((edge) =>
        edge.id === edgeId ? { ...edge, connected: !edge.connected } : edge,
      ),
    }));
  }

  function handleSetTopology(preset: 'all' | 'split') {
    setState((prev) => ({
      ...prev,
      edges: prev.edges.map((edge) => ({
        ...edge,
        connected: preset === 'all' ? true : edge.id === 'A-B' || edge.id === 'C-D',
      })),
    }));
  }

  function handleMutateKey() {
    setState((prev) => {
      const nextSeq = prev.mutationSeq + 1;
      const nextVal = `${MUTATION_VALUES[nextSeq % MUTATION_VALUES.length]}#${nextSeq}`;
      const nextTime = prev.clockMs + 100;
      const updatedPeer = mutatePeerKey(
        prev.peers[prev.activePeer],
        prev.selectedKey,
        nextVal,
        nextTime,
      );
      return {
        ...prev,
        clockMs: nextTime,
        mutationSeq: nextSeq,
        peers: {
          ...prev.peers,
          [prev.activePeer]: updatedPeer,
        },
      };
    });
  }

  function handleSyncStep() {
    setState((prev) => {
      const result = runSyncStep(prev.peers, prev.edges, prev.protocol);
      return {
        ...prev,
        peers: { ...result.peers },
        lastStep: result,
      };
    });
  }

  const transferredBuckets = useMemo(() => {
    const set = new Set<string>();
    if (state.lastStep) {
      for (const transfer of state.lastStep.transfers) {
        for (const bucket of transfer.diffBuckets) set.add(bucket);
      }
    }
    return set;
  }, [state.lastStep]);

  return (
    <LabFrame
      containerRef={containerRef}
      locale={locale}
      badge={copy.merkle.badge}
      title={copy.merkle.title}
      hint={copy.merkle.hint}
      testId="crdt-lab-merkle"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      headerExtra={(
        <span
          data-testid="crdt-merkle-status"
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium',
            allConverged
              ? 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
          )}
        >
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          {allConverged ? copy.common.converged : copy.common.diverged}
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* SVG 4-Node Topology */}
            <div className="rounded-md border border-border bg-card p-3 lg:col-span-7">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {copy.merkle.edgeHint}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="crdt-merkle-connect-all"
                    onClick={() => handleSetTopology('all')}
                    className="crdt-ctl-sm inline-flex items-center gap-1 whitespace-nowrap rounded border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{copy.merkle.connectAll}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="crdt-merkle-split"
                    onClick={() => handleSetTopology('split')}
                    className="crdt-ctl-sm inline-flex items-center gap-1 whitespace-nowrap rounded border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Unlink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{copy.merkle.partitionBridge}</span>
                  </button>
                </div>
              </div>

              <svg
                viewBox="0 0 420 216"
                role="img"
                aria-label="4-node distributed CRDT topology"
                className="crdt-topo-svg rounded bg-muted/20"
              >
                {state.edges.map((edge) => {
                  const p1 = NODE_COORDS[edge.from];
                  const p2 = NODE_COORDS[edge.to];
                  const mx = (p1.x + p2.x) / 2;
                  const my = (p1.y + p2.y) / 2;
                  return (
                    <g key={edge.id} className="cursor-pointer" onClick={() => handleToggleEdge(edge.id)}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke="transparent"
                        strokeWidth={22}
                      />
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        className="crdt-topo-edge"
                        stroke={edge.connected ? '#10b981' : 'currentColor'}
                        strokeOpacity={edge.connected ? 0.85 : 0.25}
                        strokeWidth={edge.connected ? 2.5 : 1.5}
                        strokeDasharray={edge.connected ? undefined : '5 5'}
                      />
                      <rect
                        x={mx - 18}
                        y={my - 9}
                        width={36}
                        height={18}
                        rx={4}
                        fill="hsl(var(--card))"
                        stroke={edge.connected ? '#10b981' : 'hsl(var(--border))'}
                        strokeWidth={1}
                      />
                      <text
                        x={mx}
                        y={my + 3.5}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fill={edge.connected ? '#10b981' : 'hsl(var(--muted-foreground))'}
                      >
                        {edge.id}
                      </text>
                    </g>
                  );
                })}

                {PEER_IDS.map((id) => {
                  const peer = state.peers[id];
                  const pos = NODE_COORDS[id];
                  const isActive = state.activePeer === id;
                  const matchesA = peer.merkle.rootHash === state.peers.A.merkle.rootHash;
                  return (
                    <g
                      key={id}
                      transform={`translate(${pos.x} ${pos.y})`}
                      className="cursor-pointer"
                      onClick={() => setState((prev) => ({ ...prev, activePeer: id }))}
                    >
                      <rect
                        x={-54}
                        y={-30}
                        width={108}
                        height={60}
                        rx={8}
                        fill="hsl(var(--card))"
                        stroke={isActive ? '#059669' : matchesA ? '#10b981' : '#d97706'}
                        strokeWidth={isActive ? 2.5 : 1.5}
                      />
                      <text
                        x={0}
                        y={-11}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight={700}
                        fill="hsl(var(--foreground))"
                      >
                        {`Peer ${id}`}
                      </text>
                      <text
                        x={0}
                        y={6}
                        textAnchor="middle"
                        fontSize={10}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fill={matchesA ? '#10b981' : '#d97706'}
                      >
                        {`#${peer.merkle.rootHash}`}
                      </text>
                      <text
                        x={0}
                        y={21}
                        textAnchor="middle"
                        fontSize={9}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fill="hsl(var(--muted-foreground))"
                      >
                        {`SV[${peer.stateVector.A},${peer.stateVector.B},${peer.stateVector.C},${peer.stateVector.D}]`}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Accessible keyboard/touch edge toggle buttons */}
              <div
                role="group"
                aria-label={copy.merkle.edgesLabel}
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {state.edges.map((edge) => (
                  <button
                    key={edge.id}
                    type="button"
                    aria-pressed={edge.connected}
                    data-testid={`crdt-merkle-edge-${edge.id}`}
                    onClick={() => handleToggleEdge(edge.id)}
                    className={cn(
                      'crdt-ctl-sm rounded border px-2 font-mono text-[11px] transition-colors',
                      edge.connected
                        ? 'border-emerald-600/45 bg-emerald-600/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {edge.id}
                    {': '}
                    {edge.connected ? 'ON' : 'OFF'}
                  </button>
                ))}
              </div>
            </div>

            {/* Payload Metrics & Bucket Diff Tree */}
            <div className="flex flex-col gap-3 lg:col-span-5">
              <div className="rounded-md border border-border bg-card p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <GitBranch className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>{copy.merkle.metricsTitle}</span>
                </div>

                {state.lastStep
                  ? (
                      <div
                        data-testid="crdt-merkle-metrics"
                        className="grid grid-cols-2 gap-2 font-mono text-xs"
                      >
                        <div className="rounded border border-border/70 bg-muted/30 p-2">
                          <div className="text-[11px] text-muted-foreground">{copy.merkle.sentBytes}</div>
                          <div className="text-sm font-semibold tabular-nums text-foreground">
                            {`${state.lastStep.totalBytesSent} B`}
                          </div>
                        </div>
                        <div className="rounded border border-border/70 bg-muted/30 p-2">
                          <div className="text-[11px] text-muted-foreground">{copy.merkle.fullBaseline}</div>
                          <div className="text-sm font-semibold tabular-nums text-muted-foreground">
                            {`${state.lastStep.fullStateBaselineBytes} B`}
                          </div>
                        </div>
                        <div className="rounded border border-border/70 bg-muted/30 p-2">
                          <div className="text-[11px] text-muted-foreground">{copy.merkle.packets}</div>
                          <div className="text-sm font-semibold tabular-nums text-foreground">
                            {state.lastStep.totalPackets}
                          </div>
                        </div>
                        <div className="rounded border border-emerald-600/35 bg-emerald-600/10 p-2">
                          <div className="text-[11px] text-muted-foreground">{copy.merkle.saved}</div>
                          <div className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {`${state.lastStep.savedPercent}%`}
                          </div>
                        </div>
                      </div>
                    )
                  : (
                      <p className="text-xs text-muted-foreground">{copy.merkle.noSyncYet}</p>
                    )}
              </div>

              {/* 4-Bucket Merkle Diff Table (Peer A vs Peer C) */}
              <div className="rounded-md border border-border bg-card p-3">
                <div className="mb-2 text-xs font-semibold text-foreground">
                  {copy.merkle.bucketDiffTitle}
                </div>
                <div className="crdt-table-wrap rounded border border-border/70">
                  <table className="text-left font-mono text-[11px]">
                    <thead>
                      <tr className="bg-muted/40 text-muted-foreground">
                        <th scope="col">{copy.merkle.bucketCol}</th>
                        <th scope="col">{copy.merkle.peerHashCol('A')}</th>
                        <th scope="col">{copy.merkle.peerHashCol('C')}</th>
                        <th scope="col">{copy.merkle.statusCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {BUCKET_IDS.map((bucket) => {
                        const hA = state.peers.A.merkle.bucketHashes[bucket];
                        const hC = state.peers.C.merkle.bucketHashes[bucket];
                        const differs = hA !== hC;
                        const highlighted = differs || transferredBuckets.has(bucket);
                        return (
                          <tr
                            key={bucket}
                            className={cn(highlighted && 'bg-amber-500/10')}
                          >
                            <th scope="row" className="whitespace-nowrap font-semibold text-foreground">
                              {`${bucket}/*`}
                            </th>
                            <td className="whitespace-nowrap text-foreground">{hA.slice(0, 6)}</td>
                            <td className="whitespace-nowrap text-foreground">{hC.slice(0, 6)}</td>
                            <td
                              className={cn(
                                'whitespace-nowrap',
                                differs
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-emerald-700 dark:text-emerald-400',
                              )}
                            >
                              {differs ? copy.merkle.statusDiff : copy.merkle.statusMatch}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <LabSegmented
              label={copy.merkle.activePeerLabel}
              options={peerOptions}
              value={state.activePeer}
              onChange={(next) => setState((prev) => ({ ...prev, activePeer: next }))}
              testIdPrefix="crdt-merkle-peer"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <label htmlFor={`${baseId}-key`} className="text-xs font-medium text-muted-foreground">
                {copy.merkle.mutateKeyLabel}
              </label>
              <select
                id={`${baseId}-key`}
                value={state.selectedKey}
                data-testid="crdt-merkle-key-select"
                onChange={(e) => setState((prev) => ({ ...prev, selectedKey: e.target.value }))}
                className="crdt-ctl rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground"
              >
                {INITIAL_KEYS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.key}
                  </option>
                ))}
              </select>
              <LabButton
                testId="crdt-merkle-mutate"
                icon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleMutateKey}
              >
                {copy.merkle.mutateBtn}
              </LabButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border/70 pt-2.5">
            <LabSegmented
              label={copy.merkle.protocolLabel}
              options={protocolOptions}
              value={state.protocol}
              onChange={(next) => setState((prev) => ({ ...prev, protocol: next }))}
              testIdPrefix="crdt-merkle-proto"
            />
            <LabButton
              variant="primary"
              testId="crdt-merkle-sync-step"
              icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={handleSyncStep}
            >
              {copy.merkle.syncStep}
            </LabButton>
          </div>
        </div>
      )}
    />
  );
}
