import type {
  BrowserCapabilities,
  LockScenarioId,
  LockTimelineEntry,
  SnapshotOpResult,
  SnapshotStore,
} from './browserPrimitives';
import type { LabLocale, OptionItem } from './types';
import {
  Check,
  Database,
  HardDrive,
  Lock,
  Minus,
  Play,
  Radio,
  Users,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import {
  createSnapshotStore,
  detectBrowserCapabilities,
  getLockScenarioTasks,
  runLockScenario,
} from './browserPrimitives';
import { useLabVisibility, useReducedMotion } from './hooks';
import { CRDT_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';

const CHANNEL_NAME = 'jun-devlog-local-first-crdt-v1';

let cachedCapabilities: BrowserCapabilities | null = null;
function subscribeNoop() {
  return () => {};
}
function getClientCapabilities(): BrowserCapabilities {
  if (!cachedCapabilities) {
    cachedCapabilities = detectBrowserCapabilities();
  }
  return cachedCapabilities;
}
function getServerCapabilities(): BrowserCapabilities | null {
  return null;
}
function useBrowserCapabilities(): BrowserCapabilities | null {
  return useSyncExternalStore(subscribeNoop, getClientCapabilities, getServerCapabilities);
}

interface ChannelEvent {
  readonly id: string;
  readonly sender: string;
  readonly key: string;
  readonly value: string;
  readonly revision: number;
  readonly at: string;
  readonly transport: 'broadcast' | 'simulated';
}

interface BroadcastPacket {
  readonly sender: string;
  readonly key: string;
  readonly value: string;
  readonly revision: number;
}

interface BrowserSyncPrimitivesLabProps {
  locale: LabLocale;
}

export function BrowserSyncPrimitivesLab({ locale }: BrowserSyncPrimitivesLabProps) {
  const copy = CRDT_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const visibility = useLabVisibility(containerRef);
  const baseId = useId();
  const tabIdRef = useRef('tab-local');
  const storeRef = useRef<SnapshotStore | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const caps = useBrowserCapabilities();
  const [scenario, setScenario] = useState<LockScenarioId>('exclusive-queue');
  const [lockRunning, setLockRunning] = useState(false);
  const [lockTimeline, setLockTimeline] = useState<{
    entries: LockTimelineEntry[];
    totalMs: number;
    usedNativeApi: boolean;
  } | null>(null);

  const [draftKey, setDraftKey] = useState('doc/status');
  const [draftVal, setDraftVal] = useState('synced-offline');
  const [revision, setRevision] = useState(0);
  const [lastIo, setLastIo] = useState<{ op: 'write' | 'read'; result: SnapshotOpResult } | null>(null);
  const [channelEvents, setChannelEvents] = useState<readonly ChannelEvent[]>([]);

  // Initialize tab ID, OPFS store, and BroadcastChannel on client mount
  useEffect(() => {
    tabIdRef.current = `tab-${Math.random().toString(36).slice(2, 6)}`;
    storeRef.current = createSnapshotStore(true);

    if (typeof BroadcastChannel === 'function') {
      try {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.onmessage = (event: MessageEvent<BroadcastPacket>) => {
          const data = event.data;
          if (!data || typeof data.key !== 'string')
            return;
          setChannelEvents((prev) => [
            {
              id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              sender: data.sender,
              key: data.key,
              value: data.value,
              revision: data.revision,
              at: new Date().toISOString().slice(11, 19),
              transport: 'broadcast',
            },
            ...prev.slice(0, 5),
          ]);
        };
        channelRef.current = ch;
      }
      catch {
        channelRef.current = null;
      }
    }

    return () => {
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, []);

  const scenarioOptions: readonly OptionItem<LockScenarioId>[] = useMemo(
    () => [
      { value: 'exclusive-queue', label: copy.primitives.scenarioExclusive },
      { value: 'shared-then-exclusive', label: copy.primitives.scenarioShared },
    ],
    [copy.primitives.scenarioExclusive, copy.primitives.scenarioShared],
  );

  async function handleRunLocks() {
    if (lockRunning)
      return;
    setLockRunning(true);
    try {
      const tasks = getLockScenarioTasks(scenario);
      const result = await runLockScenario(tasks, 'jun-devlog:crdt-doc-lock', true);
      setLockTimeline(result);
    }
    finally {
      setLockRunning(false);
    }
  }

  async function handleSaveOpfs() {
    const store = storeRef.current ?? createSnapshotStore(true);
    storeRef.current = store;
    const nextRev = revision + 1;
    const res = await store.write({
      docId: 'local-first-demo',
      revision: nextRev,
      entries: { [draftKey.trim() || 'doc/status']: draftVal.trim() || 'ready' },
      savedAtIso: new Date().toISOString(),
    });
    setRevision(nextRev);
    setLastIo({ op: 'write', result: res });
  }

  async function handleReadOpfs() {
    const store = storeRef.current ?? createSnapshotStore(true);
    storeRef.current = store;
    const res = await store.read();
    if (res) {
      setLastIo({ op: 'read', result: res });
      const firstEntry = Object.entries(res.payload.entries)[0];
      if (firstEntry) {
        setDraftKey(firstEntry[0]);
        setDraftVal(firstEntry[1]);
      }
      setRevision(res.payload.revision);
    }
  }

  function handleBroadcast() {
    const nextRev = Math.max(1, revision);
    const packet: BroadcastPacket = {
      sender: tabIdRef.current,
      key: draftKey.trim() || 'doc/status',
      value: draftVal.trim() || 'ready',
      revision: nextRev,
    };
    channelRef.current?.postMessage(packet);
    setChannelEvents((prev) => [
      {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sender: `${packet.sender} (self)`,
        key: packet.key,
        value: packet.value,
        revision: packet.revision,
        at: new Date().toISOString().slice(11, 19),
        transport: 'broadcast',
      },
      ...prev.slice(0, 5),
    ]);
  }

  function handleSimulatePeerMessage() {
    const nextRev = revision + 1;
    const incomingVal = `peer-merge-r${nextRev}`;
    setRevision(nextRev);
    setDraftVal(incomingVal);
    setChannelEvents((prev) => [
      {
        id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sender: 'tab-peer2',
        key: draftKey.trim() || 'doc/status',
        value: incomingVal,
        revision: nextRev,
        at: new Date().toISOString().slice(11, 19),
        transport: 'simulated',
      },
      ...prev.slice(0, 5),
    ]);
  }

  function handleReset() {
    setLockTimeline(null);
    setDraftKey('doc/status');
    setDraftVal('synced-offline');
    setRevision(0);
    setLastIo(null);
    setChannelEvents([]);
    void storeRef.current?.clear();
  }

  const capabilityBadges = [
    { id: 'opfs', label: 'OPFS', ok: caps ? caps.opfs && caps.opfsWritable : null },
    { id: 'locks', label: 'Web Locks', ok: caps ? caps.webLocks : null },
    { id: 'bc', label: 'BroadcastChannel', ok: caps ? caps.broadcastChannel : null },
  ];

  return (
    <LabFrame
      containerRef={containerRef}
      locale={locale}
      badge={copy.primitives.badge}
      title={copy.primitives.title}
      hint={copy.primitives.hint}
      testId="crdt-lab-primitives"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      stage={(
        <div className="flex flex-col gap-3" data-active={visibility.isActive ? 'true' : 'false'}>
          {/* Feature Detection Strip */}
          <ul
            data-testid="crdt-primitives-caps"
            className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2"
          >
            {capabilityBadges.map((item) => (
              <li
                key={item.id}
                data-testid={`crdt-cap-${item.id}`}
                className="inline-flex items-center gap-1.5 font-mono text-[11px]"
              >
                {item.ok === true
                  ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  : <Minus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />}
                <span className="font-semibold text-foreground">{item.label}</span>
                <span className="text-muted-foreground">
                  {item.ok === null ? '…' : item.ok ? copy.primitives.supported : copy.primitives.fallback}
                </span>
              </li>
            ))}
          </ul>

          {/* Panel 1: Web Locks Contention Timeline */}
          <div className="rounded-md border border-border bg-card p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {copy.primitives.locksTitle}
              </span>
              {lockTimeline && (
                <span
                  data-testid="crdt-locks-summary"
                  className="font-mono text-[11px] text-muted-foreground"
                >
                  {copy.primitives.locksSummary(lockTimeline.totalMs, lockTimeline.usedNativeApi)}
                </span>
              )}
            </div>

            {lockTimeline
              ? (
                  <div data-testid="crdt-locks-timeline" className="flex flex-col gap-2">
                    {lockTimeline.entries.map((entry) => {
                      const waitLeftPct = (entry.requestedAt / lockTimeline.totalMs) * 100;
                      const waitWidthPct = Math.max(0, ((entry.acquiredAt - entry.requestedAt) / lockTimeline.totalMs) * 100);
                      const holdLeftPct = (entry.acquiredAt / lockTimeline.totalMs) * 100;
                      const holdWidthPct = Math.max(3, ((entry.releasedAt - entry.acquiredAt) / lockTimeline.totalMs) * 100);
                      return (
                        <div key={entry.worker} className="flex flex-col gap-0.5">
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="font-medium text-foreground">{entry.worker}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {`wait ${entry.waitMs}ms · hold ${entry.releasedAt - entry.acquiredAt}ms`}
                            </span>
                          </div>
                          <div className="relative h-5 w-full overflow-hidden rounded border border-border/70 bg-muted/30">
                            {waitWidthPct > 0.5 && (
                              <div
                                style={{ left: `${waitLeftPct}%`, width: `${waitWidthPct}%` }}
                                className="absolute inset-y-0.5 rounded-sm border border-dashed border-muted-foreground/60 bg-muted/70"
                              />
                            )}
                            <div
                              style={{ left: `${holdLeftPct}%`, width: `${holdWidthPct}%` }}
                              className={cn(
                                'absolute inset-y-0.5 rounded-sm',
                                entry.mode === 'shared'
                                  ? 'bg-emerald-600/80 dark:bg-emerald-500/80'
                                  : 'bg-zinc-700 dark:bg-zinc-300',
                              )}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <span className="inline-block h-2.5 w-3 rounded-xs border border-dashed border-muted-foreground/70 bg-muted/70" />
                        {copy.primitives.waitLegend}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="inline-block h-2.5 w-3 rounded-xs bg-emerald-600/80 dark:bg-emerald-500/80" />
                        {copy.primitives.sharedLegend}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="inline-block h-2.5 w-3 rounded-xs bg-zinc-700 dark:bg-zinc-300" />
                        {copy.primitives.exclusiveLegend}
                      </span>
                    </div>
                  </div>
                )
              : (
                  <p className="text-xs text-muted-foreground">{copy.primitives.locksEmpty}</p>
                )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
              <LabSegmented
                label={copy.primitives.scenarioLabel}
                options={scenarioOptions}
                value={scenario}
                onChange={setScenario}
                testIdPrefix="crdt-locks-scenario"
              />
              <LabButton
                variant="primary"
                testId="crdt-locks-run"
                disabled={lockRunning}
                icon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void handleRunLocks()}
              >
                {lockRunning ? copy.primitives.running : copy.primitives.runLocks}
              </LabButton>
            </div>
          </div>

          {/* Panel 2: OPFS Snapshot & BroadcastChannel */}
          <div className="rounded-md border border-border bg-card p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <HardDrive className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{copy.primitives.storageTitle}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor={`${baseId}-opfs-key`} className="text-[11px] font-medium text-muted-foreground">
                  {copy.primitives.keyLabel}
                </label>
                <input
                  id={`${baseId}-opfs-key`}
                  type="text"
                  value={draftKey}
                  data-testid="crdt-opfs-key"
                  onChange={(e) => setDraftKey(e.target.value)}
                  className="crdt-ctl rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${baseId}-opfs-val`} className="text-[11px] font-medium text-muted-foreground">
                  {copy.primitives.valLabel}
                </label>
                <input
                  id={`${baseId}-opfs-val`}
                  type="text"
                  value={draftVal}
                  data-testid="crdt-opfs-val"
                  onChange={(e) => setDraftVal(e.target.value)}
                  className="crdt-ctl rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground"
                />
              </div>
            </div>

            {lastIo && (
              <div
                data-testid="crdt-opfs-metrics"
                className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-4"
              >
                <div className="rounded border border-border/70 bg-muted/30 px-2 py-1.5">
                  <div className="text-muted-foreground">{copy.primitives.backendLabel}</div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {lastIo.result.backend.toUpperCase()}
                  </div>
                </div>
                <div className="rounded border border-border/70 bg-muted/30 px-2 py-1.5">
                  <div className="text-muted-foreground">{copy.primitives.latencyLabel}</div>
                  <div className="font-semibold tabular-nums text-foreground">
                    {`${lastIo.op}: ${lastIo.result.durationMs}ms`}
                  </div>
                </div>
                <div className="rounded border border-border/70 bg-muted/30 px-2 py-1.5">
                  <div className="text-muted-foreground">{copy.primitives.sizeLabel}</div>
                  <div className="font-semibold tabular-nums text-foreground">
                    {`${lastIo.result.bytes} B`}
                  </div>
                </div>
                <div className="rounded border border-border/70 bg-muted/30 px-2 py-1.5">
                  <div className="text-muted-foreground">{copy.primitives.revisionLabel}</div>
                  <div className="font-semibold tabular-nums text-foreground">
                    {`r${lastIo.result.payload.revision}`}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-2.5 border-t border-border/70 pt-2">
              <div className="mb-1 text-[11px] font-semibold text-muted-foreground">
                {copy.primitives.channelLogTitle}
              </div>
              {channelEvents.length === 0
                ? (
                    <p className="text-xs text-muted-foreground">{copy.primitives.channelEmpty}</p>
                  )
                : (
                    <ul
                      data-testid="crdt-channel-log"
                      className="flex flex-col gap-1 font-mono text-[11px]"
                    >
                      {channelEvents.map((ev) => (
                        <li
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/60 bg-muted/25 px-2 py-1"
                        >
                          <span className="text-foreground">
                            {`[${ev.at}] ${ev.sender} → ${ev.key}=${ev.value} (r${ev.revision})`}
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {ev.transport}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
            </div>
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-wrap items-center gap-2">
          <LabButton
            variant="primary"
            testId="crdt-opfs-save"
            icon={<Database className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleSaveOpfs()}
          >
            {copy.primitives.saveOpfs}
          </LabButton>
          <LabButton
            testId="crdt-opfs-read"
            icon={<HardDrive className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleReadOpfs()}
          >
            {copy.primitives.readOpfs}
          </LabButton>
          <LabButton
            testId="crdt-bc-send"
            icon={<Radio className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handleBroadcast}
          >
            {copy.primitives.broadcastBtn}
          </LabButton>
          <LabButton
            testId="crdt-bc-simulate"
            icon={<Users className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handleSimulatePeerMessage}
          >
            {copy.primitives.simulatePeerBtn}
          </LabButton>
        </div>
      )}
    />
  );
}
