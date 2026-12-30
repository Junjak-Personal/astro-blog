import type { RgaDoc, RgaOp } from './rgaText';
import type { LabLocale, OptionItem } from './types';
import {
  CheckCircle2,
  CopyPlus,
  FastForward,
  Send,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from './hooks';
import { CRDT_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';
import {
  applyRgaOp,
  applyRgaOps,
  createRgaDoc,
  diffTextToRgaOps,
  localDeleteRga,
  localInsertRga,
  rgaStats,
  rgaToString,
  seedRgaText,
} from './rgaText';

type DeliveryMode = 'live' | 'offline' | 'reverse';

interface QueuedPacket {
  readonly uid: string;
  readonly from: 'A' | 'B';
  readonly to: 'A' | 'B';
  readonly op: RgaOp;
}

interface RgaLabState {
  mode: DeliveryMode;
  alice: RgaDoc;
  bob: RgaDoc;
  queue: readonly QueuedPacket[];
  packetCounter: number;
  showTombstones: boolean;
}

function createInitialRgaState(): RgaLabState {
  const { ops } = seedRgaText('CRDT');
  const alice = applyRgaOps(createRgaDoc('A'), ops);
  const bob = applyRgaOps(createRgaDoc('B'), ops);
  return {
    mode: 'offline',
    alice,
    bob,
    queue: [],
    packetCounter: 1,
    showTombstones: true,
  };
}

function describeOp(op: RgaOp): string {
  if (op.type === 'insert') {
    const ch = op.char === ' ' ? '␣' : op.char;
    return `INS ${op.idKey} '${ch}' ← ${op.afterId}`;
  }
  return `DEL ${op.targetId} (${op.clock}@${op.replicaId})`;
}

interface RgaTextCrdtLabProps {
  locale: LabLocale;
}

export function RgaTextCrdtLab({ locale }: RgaTextCrdtLabProps) {
  const copy = CRDT_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const baseId = useId();
  const [state, setState] = useState<RgaLabState>(() => createInitialRgaState());

  const modeOptions: readonly OptionItem<DeliveryMode>[] = useMemo(
    () => [
      { value: 'live', label: copy.rga.modeLive },
      { value: 'offline', label: copy.rga.modeOffline },
      { value: 'reverse', label: copy.rga.modeReverse },
    ],
    [copy.rga.modeLive, copy.rga.modeOffline, copy.rga.modeReverse],
  );

  const aliceText = rgaToString(state.alice);
  const bobText = rgaToString(state.bob);
  const converged = aliceText === bobText
    && state.queue.length === 0
    && state.alice.nodes.length === state.bob.nodes.length;
  const stats = rgaStats(state.alice);

  function handleReset() {
    setState(createInitialRgaState());
  }

  function handleEditorChange(peer: 'A' | 'B', nextValue: string) {
    setState((prev) => {
      const source = peer === 'A' ? prev.alice : prev.bob;
      const { doc: updatedSource, ops } = diffTextToRgaOps(source, nextValue);
      if (ops.length === 0)
        return prev;

      if (prev.mode === 'live') {
        const nextAlice = peer === 'A' ? updatedSource : applyRgaOps(prev.alice, ops);
        const nextBob = peer === 'B' ? updatedSource : applyRgaOps(prev.bob, ops);
        return {
          ...prev,
          alice: nextAlice,
          bob: nextBob,
        };
      }

      let seq = prev.packetCounter;
      const newPackets: QueuedPacket[] = ops.map((op) => ({
        uid: `pkt-${seq++}`,
        from: peer,
        to: peer === 'A' ? 'B' : 'A',
        op,
      }));

      const nextQueue = prev.mode === 'reverse'
        ? [...newPackets.reverse(), ...prev.queue]
        : [...prev.queue, ...newPackets];

      return {
        ...prev,
        alice: peer === 'A' ? updatedSource : prev.alice,
        bob: peer === 'B' ? updatedSource : prev.bob,
        queue: nextQueue,
        packetCounter: seq,
      };
    });
  }

  function handleConcurrentCollision() {
    setState((prev) => {
      const aLen = rgaToString(prev.alice).length;
      const bLen = rgaToString(prev.bob).length;
      const insertPos = Math.min(2, aLen, bLen);

      let alice = prev.alice;
      let bob = prev.bob;
      const aOps: RgaOp[] = [];
      const bOps: RgaOp[] = [];

      // Alice inserts '1' at insertPos and deletes last char if length >= 3
      const aIns = localInsertRga(alice, insertPos, '1');
      alice = aIns.doc;
      aOps.push(aIns.op);

      if (rgaToString(alice).length >= 4) {
        const aDel = localDeleteRga(alice, rgaToString(alice).length - 1);
        alice = aDel.doc;
        if (aDel.op)
          aOps.push(aDel.op);
      }

      // Bob concurrently inserts '2' and 'B' at the exact same insertPos
      const bIns1 = localInsertRga(bob, insertPos, '2');
      bob = bIns1.doc;
      bOps.push(bIns1.op);
      const bIns2 = localInsertRga(bob, insertPos + 1, 'B');
      bob = bIns2.doc;
      bOps.push(bIns2.op);

      let seq = prev.packetCounter;
      const queued: QueuedPacket[] = [
        ...aOps.map((op) => ({ uid: `pkt-${seq++}`, from: 'A' as const, to: 'B' as const, op })),
        ...bOps.map((op) => ({ uid: `pkt-${seq++}`, from: 'B' as const, to: 'A' as const, op })),
      ];

      return {
        ...prev,
        mode: 'offline',
        alice,
        bob,
        queue: [...prev.queue, ...queued],
        packetCounter: seq,
      };
    });
  }

  function handleDeliverOne() {
    setState((prev) => {
      if (prev.queue.length === 0)
        return prev;
      const [head, ...rest] = prev.queue;
      return {
        ...prev,
        alice: head.to === 'A' ? applyRgaOp(prev.alice, head.op) : prev.alice,
        bob: head.to === 'B' ? applyRgaOp(prev.bob, head.op) : prev.bob,
        queue: rest,
      };
    });
  }

  function handleDeliverAll() {
    setState((prev) => {
      if (prev.queue.length === 0)
        return prev;
      let alice = prev.alice;
      let bob = prev.bob;
      for (const packet of prev.queue) {
        if (packet.to === 'A')
          alice = applyRgaOp(alice, packet.op);
        else
          bob = applyRgaOp(bob, packet.op);
      }
      return { ...prev, alice, bob, queue: [] };
    });
  }

  function handleShuffleQueue() {
    setState((prev) => {
      if (prev.queue.length <= 1)
        return prev;
      const copyQueue = [...prev.queue];
      // Deterministic Fisher-Yates rotation + swap so every click visibly reorders packets
      for (let i = copyQueue.length - 1; i > 0; i--) {
        const j = (i * 7 + prev.packetCounter) % (i + 1);
        const tmp = copyQueue[i];
        copyQueue[i] = copyQueue[j];
        copyQueue[j] = tmp;
      }
      // Guarantee order changes when length >= 2
      if (copyQueue[0].uid === prev.queue[0].uid) {
        const first = copyQueue.shift();
        if (first)
          copyQueue.push(first);
      }
      return {
        ...prev,
        queue: copyQueue,
        packetCounter: prev.packetCounter + 1,
      };
    });
  }

  function handleDuplicateTop() {
    setState((prev) => {
      if (prev.queue.length === 0)
        return prev;
      const head = prev.queue[0];
      const dup: QueuedPacket = {
        ...head,
        uid: `dup-${prev.packetCounter}`,
      };
      return {
        ...prev,
        queue: [head, dup, ...prev.queue.slice(1)],
        packetCounter: prev.packetCounter + 1,
      };
    });
  }

  const inspectorNodes = state.showTombstones
    ? state.alice.nodes
    : state.alice.nodes.filter((n) => !n.deleted);

  return (
    <LabFrame
      containerRef={containerRef}
      locale={locale}
      badge={copy.rga.badge}
      title={copy.rga.title}
      hint={copy.rga.hint}
      testId="crdt-lab-rga"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      headerExtra={(
        <span
          data-testid="crdt-rga-status"
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium',
            converged
              ? 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
          )}
        >
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          {converged ? copy.common.converged : copy.common.diverged}
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          {/* Dual Peer Editors */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {([
              { id: 'A' as const, label: copy.common.alice, doc: state.alice, text: aliceText },
              { id: 'B' as const, label: copy.common.bob, doc: state.bob, text: bobText },
            ]).map((peer) => {
              const inputId = `${baseId}-editor-${peer.id}`;
              return (
                <div
                  key={peer.id}
                  className="flex flex-col gap-1.5 rounded-md border border-border bg-card p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={inputId} className="text-xs font-semibold text-foreground">
                      {peer.label}
                    </label>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {`clock=${peer.doc.clock}`}
                    </span>
                  </div>
                  <input
                    id={inputId}
                    type="text"
                    value={peer.text}
                    aria-label={copy.rga.editorLabel(peer.label)}
                    data-testid={`crdt-rga-input-${peer.id}`}
                    onChange={(event) => handleEditorChange(peer.id, event.target.value)}
                    className="crdt-ctl w-full rounded-md border border-border bg-background px-2.5 font-mono text-sm text-foreground"
                  />
                </div>
              );
            })}
          </div>

          {/* Pending Op Packet Queue */}
          <div className="rounded-md border border-border bg-card p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {copy.rga.queueTitle}
                {' '}
                <span className="font-mono text-muted-foreground">
                  {`(${state.queue.length})`}
                </span>
              </span>
              <span className="text-[11px] text-muted-foreground">
                {converged
                  ? copy.rga.convergedSummary
                  : copy.rga.divergedSummary(state.queue.length)}
              </span>
            </div>

            {state.queue.length === 0
              ? (
                  <p className="text-xs text-muted-foreground">{copy.rga.queueEmpty}</p>
                )
              : (
                  <ul
                    data-testid="crdt-rga-queue"
                    className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto"
                  >
                    {state.queue.map((pkt, idx) => (
                      <li
                        key={pkt.uid}
                        className={cn(
                          'inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px]',
                          idx === 0
                            ? 'border-emerald-600/50 bg-emerald-600/10 text-foreground'
                            : 'border-border bg-muted/40 text-muted-foreground',
                        )}
                      >
                        <span className="font-semibold text-foreground">
                          {`${pkt.from}→${pkt.to}`}
                        </span>
                        <span>{describeOp(pkt.op)}</span>
                      </li>
                    ))}
                  </ul>
                )}

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <LabButton
                testId="crdt-rga-deliver-one"
                disabled={state.queue.length === 0}
                icon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleDeliverOne}
              >
                {copy.rga.deliverOne}
              </LabButton>
              <LabButton
                testId="crdt-rga-shuffle"
                disabled={state.queue.length < 2}
                icon={<Shuffle className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleShuffleQueue}
              >
                {copy.rga.shuffleQueue}
              </LabButton>
              <LabButton
                testId="crdt-rga-duplicate"
                disabled={state.queue.length === 0}
                icon={<CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleDuplicateTop}
              >
                {copy.rga.duplicateTop}
              </LabButton>
              <LabButton
                variant="primary"
                testId="crdt-rga-deliver-all"
                disabled={state.queue.length === 0}
                icon={<FastForward className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleDeliverAll}
              >
                {copy.rga.deliverAll}
              </LabButton>
            </div>
          </div>

          {/* Internal Linked List & Tombstone Inspector */}
          <div className="rounded-md border border-border bg-card p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {copy.rga.inspectorTitle}
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-muted-foreground">
                  {copy.rga.statsLabel(stats.visible, stats.tombstones)}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={state.showTombstones}
                    data-testid="crdt-rga-toggle-tombstones"
                    onChange={(e) => setState((prev) => ({ ...prev, showTombstones: e.target.checked }))}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  <span>{copy.rga.showTombstones}</span>
                </label>
              </div>
            </div>

            <div
              data-testid="crdt-rga-nodes"
              className="flex items-stretch gap-1.5 overflow-x-auto pb-1"
            >
              <div className="flex shrink-0 flex-col justify-center rounded border border-border bg-muted/50 px-2 py-1.5 font-mono text-[11px] font-semibold text-muted-foreground">
                ROOT
              </div>
              {inspectorNodes.map((node) => (
                <div
                  key={node.idKey}
                  className={cn(
                    'flex shrink-0 flex-col rounded border px-2 py-1 font-mono text-[11px]',
                    node.deleted
                      ? 'border-dashed border-border bg-muted/20 text-muted-foreground opacity-70'
                      : 'border-border bg-background text-foreground',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      {node.idKey}
                    </span>
                    {node.deleted && <span aria-label="tombstone">†</span>}
                  </div>
                  <div
                    className={cn(
                      'my-0.5 text-center text-sm font-semibold',
                      node.deleted && 'line-through',
                    )}
                  >
                    {node.char === ' ' ? '␣' : node.char}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {`← ${node.afterId}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <LabSegmented
            label={copy.rga.modeLabel}
            options={modeOptions}
            value={state.mode}
            onChange={(next) => setState((prev) => ({ ...prev, mode: next }))}
            testIdPrefix="crdt-rga-mode"
          />
          <LabButton
            testId="crdt-rga-concurrent"
            icon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handleConcurrentCollision}
          >
            {copy.rga.concurrentBtn}
          </LabButton>
        </div>
      )}
    />
  );
}
