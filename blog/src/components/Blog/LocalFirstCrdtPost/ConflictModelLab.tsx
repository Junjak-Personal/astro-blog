import type { AxiomReport, LwwRegister, OrSet, PnCounter } from './crdtPrimitives';
import type { HlcTimestamp } from './hlc';
import type { LabLocale, OptionItem } from './types';
import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  activeEntriesOrSet,
  addOrSet,
  createLwwRegister,
  createOrSet,
  createPnCounter,
  decrementPn,
  elementsOrSet,
  incrementPn,
  lwwEquals,
  mergeLwwRegister,
  mergeOrSet,
  mergePnCounter,
  orSetEquals,
  pnEquals,
  removeOrSet,
  setLwwRegister,
  valuePn,
  verifySemilatticeAxioms,
} from './crdtPrimitives';
import { createHlc, formatHlc, receiveHlc, tickHlc } from './hlc';
import { useReducedMotion } from './hooks';
import { CRDT_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented, LabSlider, LabTabs } from './LabFrame';

type ConflictTab = 'lww' | 'pn' | 'orset';
type NetworkState = 'online' | 'offline';

const BASE_TIME = 10_000;
const CANDIDATE_TAGS = ['offline', 'draft', 'sync', 'review'] as const;

interface ConflictModelLabProps {
  locale: LabLocale;
}

interface LabState {
  network: NetworkState;
  bobSkewMs: number;
  simTimeMs: number;
  aliceClock: HlcTimestamp;
  bobClock: HlcTimestamp;
  // LWW
  lwwAlice: LwwRegister<string>;
  lwwBob: LwwRegister<string>;
  lwwDraftAlice: string;
  lwwDraftBob: string;
  lwwDirtyAlice: boolean;
  lwwDirtyBob: boolean;
  lwwMergeNote: 'none' | 'lost-update' | 'clean';
  // PN-Counter
  pnAlice: PnCounter;
  pnBob: PnCounter;
  // OR-Set
  orAlice: OrSet;
  orBob: OrSet;
  orTagSeq: number;
  // Axiom verification
  axiomReport: AxiomReport | null;
}

function createInitialState(): LabState {
  const initTs = createHlc(BASE_TIME, 'init', 0);
  const baseLww = createLwwRegister('Local-First Spec v1', initTs);
  const basePn = incrementPn(createPnCounter(['alice', 'bob']), 'alice', 2);
  const baseOr = addOrSet(addOrSet(createOrSet(), 'offline', 'init#1'), 'draft', 'init#2');

  return {
    network: 'offline',
    bobSkewMs: 250,
    simTimeMs: BASE_TIME + 100,
    aliceClock: createHlc(BASE_TIME, 'alice', 0),
    bobClock: createHlc(BASE_TIME, 'bob', 0),
    lwwAlice: baseLww,
    lwwBob: baseLww,
    lwwDraftAlice: 'Local-First Spec v2',
    lwwDraftBob: 'Offline Draft B',
    lwwDirtyAlice: false,
    lwwDirtyBob: false,
    lwwMergeNote: 'none',
    pnAlice: basePn,
    pnBob: basePn,
    orAlice: baseOr,
    orBob: baseOr,
    orTagSeq: 3,
    axiomReport: null,
  };
}

export function ConflictModelLab({ locale }: ConflictModelLabProps) {
  const copy = CRDT_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const baseId = useId();

  const [tab, setTab] = useState<ConflictTab>('lww');
  const [state, setState] = useState<LabState>(() => createInitialState());

  const tabOptions: readonly OptionItem<ConflictTab>[] = useMemo(
    () => [
      { value: 'lww', label: copy.conflict.tabLww },
      { value: 'pn', label: copy.conflict.tabPn },
      { value: 'orset', label: copy.conflict.tabOrSet },
    ],
    [copy.conflict.tabLww, copy.conflict.tabOrSet, copy.conflict.tabPn],
  );

  const networkOptions: readonly OptionItem<NetworkState>[] = useMemo(
    () => [
      { value: 'online', label: copy.common.online },
      { value: 'offline', label: copy.common.offline },
    ],
    [copy.common.offline, copy.common.online],
  );

  const isConverged = useMemo(() => {
    if (tab === 'lww')
      return lwwEquals(state.lwwAlice, state.lwwBob);
    if (tab === 'pn')
      return pnEquals(state.pnAlice, state.pnBob);
    return orSetEquals(state.orAlice, state.orBob);
  }, [state.lwwAlice, state.lwwBob, state.orAlice, state.orBob, state.pnAlice, state.pnBob, tab]);

  function handleReset() {
    setState(createInitialState());
  }

  function handleNetworkChange(next: NetworkState) {
    setState((prev) => {
      if (next === 'online') {
        return syncAllState({ ...prev, network: 'online' });
      }
      return { ...prev, network: 'offline', axiomReport: null };
    });
  }

  function syncAllState(prev: LabState): LabState {
    const now = prev.simTimeMs + 50;
    const mergedLww = mergeLwwRegister(prev.lwwAlice, prev.lwwBob);
    const mergedPn = mergePnCounter(prev.pnAlice, prev.pnBob);
    const mergedOr = mergeOrSet(prev.orAlice, prev.orBob);
    const lostUpdate = prev.lwwDirtyAlice && prev.lwwDirtyBob && prev.lwwAlice.value !== prev.lwwBob.value;

    const nextAliceClock = receiveHlc(prev.aliceClock, prev.bobClock, now);
    const nextBobClock = receiveHlc(prev.bobClock, prev.aliceClock, now + prev.bobSkewMs);

    return {
      ...prev,
      simTimeMs: now,
      aliceClock: nextAliceClock,
      bobClock: nextBobClock,
      lwwAlice: mergedLww,
      lwwBob: mergedLww,
      lwwDirtyAlice: false,
      lwwDirtyBob: false,
      lwwMergeNote: lostUpdate ? 'lost-update' : (prev.lwwDirtyAlice || prev.lwwDirtyBob ? 'clean' : prev.lwwMergeNote),
      pnAlice: mergedPn,
      pnBob: mergedPn,
      orAlice: mergedOr,
      orBob: mergedOr,
      axiomReport: null,
    };
  }

  function handleLwwWrite(peer: 'alice' | 'bob') {
    setState((prev) => {
      const nextTime = prev.simTimeMs + 100;
      if (peer === 'alice') {
        const ts = tickHlc(prev.aliceClock, nextTime);
        const nextReg = setLwwRegister(prev.lwwAlice, prev.lwwDraftAlice.trim() || copy.conflict.lwwPresetA, ts);
        const updated: LabState = {
          ...prev,
          simTimeMs: nextTime,
          aliceClock: ts,
          lwwAlice: nextReg,
          lwwDirtyAlice: true,
          lwwMergeNote: 'none',
          axiomReport: null,
        };
        return prev.network === 'online' ? syncAllState(updated) : updated;
      }

      const ts = tickHlc(prev.bobClock, nextTime + prev.bobSkewMs);
      const nextReg = setLwwRegister(prev.lwwBob, prev.lwwDraftBob.trim() || copy.conflict.lwwPresetB, ts);
      const updated: LabState = {
        ...prev,
        simTimeMs: nextTime,
        bobClock: ts,
        lwwBob: nextReg,
        lwwDirtyBob: true,
        lwwMergeNote: 'none',
        axiomReport: null,
      };
      return prev.network === 'online' ? syncAllState(updated) : updated;
    });
  }

  function handlePnDelta(peer: 'alice' | 'bob', dir: 'inc' | 'dec') {
    setState((prev) => {
      const op = dir === 'inc' ? incrementPn : decrementPn;
      const updated: LabState = peer === 'alice'
        ? { ...prev, pnAlice: op(prev.pnAlice, 'alice', 1), axiomReport: null }
        : { ...prev, pnBob: op(prev.pnBob, 'bob', 1), axiomReport: null };
      return prev.network === 'online' ? syncAllState(updated) : updated;
    });
  }

  function handleOrAdd(peer: 'alice' | 'bob', tagValue: string) {
    setState((prev) => {
      const seq = prev.orTagSeq;
      const uniqueTag = `${peer[0]}#${seq}`;
      const updated: LabState = peer === 'alice'
        ? { ...prev, orAlice: addOrSet(prev.orAlice, tagValue, uniqueTag), orTagSeq: seq + 1, axiomReport: null }
        : { ...prev, orBob: addOrSet(prev.orBob, tagValue, uniqueTag), orTagSeq: seq + 1, axiomReport: null };
      return prev.network === 'online' ? syncAllState(updated) : updated;
    });
  }

  function handleOrRemove(peer: 'alice' | 'bob', tagValue: string) {
    setState((prev) => {
      const updated: LabState = peer === 'alice'
        ? { ...prev, orAlice: removeOrSet(prev.orAlice, tagValue), axiomReport: null }
        : { ...prev, orBob: removeOrSet(prev.orBob, tagValue), axiomReport: null };
      return prev.network === 'online' ? syncAllState(updated) : updated;
    });
  }

  function handleOrConcurrentScenario() {
    setState((prev) => {
      const seq = prev.orTagSeq;
      // Ensure 'draft' exists on both, partition network, Alice removes 'draft', Bob adds fresh 'draft'
      const seeded = addOrSet(mergeOrSet(prev.orAlice, prev.orBob), 'draft', `s#${seq}`);
      const aliceAfter = removeOrSet(seeded, 'draft');
      const bobAfter = addOrSet(seeded, 'draft', `b#${seq + 1}`);
      return {
        ...prev,
        network: 'offline',
        orAlice: aliceAfter,
        orBob: bobAfter,
        orTagSeq: seq + 2,
        axiomReport: null,
      };
    });
  }

  function handleVerifyAxioms() {
    setState((prev) => {
      if (tab === 'lww') {
        const witness = createLwwRegister('Witness C', createHlc(prev.simTimeMs + 50, 'charlie', 0));
        return {
          ...prev,
          axiomReport: verifySemilatticeAxioms(prev.lwwAlice, prev.lwwBob, witness, mergeLwwRegister, lwwEquals),
        };
      }
      if (tab === 'pn') {
        const witness = incrementPn(createPnCounter(['alice', 'bob', 'charlie']), 'charlie', 3);
        return {
          ...prev,
          axiomReport: verifySemilatticeAxioms(prev.pnAlice, prev.pnBob, witness, mergePnCounter, pnEquals),
        };
      }
      const witness = addOrSet(createOrSet(), 'review', 'c#99');
      return {
        ...prev,
        axiomReport: verifySemilatticeAxioms(prev.orAlice, prev.orBob, witness, mergeOrSet, orSetEquals),
      };
    });
  }

  return (
    <LabFrame
      containerRef={containerRef}
      locale={locale}
      badge={copy.conflict.badge}
      title={copy.conflict.title}
      hint={copy.conflict.hint}
      testId="crdt-lab-conflict"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      headerExtra={(
        <span
          data-testid="crdt-conflict-status"
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium',
            isConverged
              ? 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
          )}
        >
          {state.network === 'online'
            ? <Wifi className="h-3 w-3" aria-hidden="true" />
            : <WifiOff className="h-3 w-3" aria-hidden="true" />}
          {isConverged ? copy.common.converged : copy.common.diverged}
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          <LabTabs
            label="CRDT model"
            options={tabOptions}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setState((prev) => ({ ...prev, axiomReport: null }));
            }}
            testIdPrefix="crdt-conflict-tab"
            idPrefix={baseId}
          />

          {/* LWW-Register Panel */}
          <div
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-lww`}
            hidden={tab !== 'lww'}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(['alice', 'bob'] as const).map((peer) => {
                const isAlice = peer === 'alice';
                const reg = isAlice ? state.lwwAlice : state.lwwBob;
                const draft = isAlice ? state.lwwDraftAlice : state.lwwDraftBob;
                const peerLabel = isAlice ? copy.common.alice : copy.common.bob;
                const inputId = `${baseId}-lww-${peer}`;
                return (
                  <div
                    key={peer}
                    className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">{peerLabel}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatHlc(reg.ts)}
                      </span>
                    </div>
                    <div
                      data-testid={`crdt-lww-value-${peer}`}
                      className="rounded border border-border/80 bg-muted/35 px-2.5 py-2 font-mono text-xs text-foreground"
                    >
                      {reg.value}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor={inputId} className="sr-only">
                        {copy.conflict.lwwInputAria(peerLabel)}
                      </label>
                      <input
                        id={inputId}
                        type="text"
                        value={draft}
                        data-testid={`crdt-lww-input-${peer}`}
                        onChange={(e) => setState((prev) => (
                          isAlice
                            ? { ...prev, lwwDraftAlice: e.target.value }
                            : { ...prev, lwwDraftBob: e.target.value }
                        ))}
                        className="crdt-ctl min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                      />
                      <LabButton
                        testId={`crdt-lww-write-${peer}`}
                        onClick={() => handleLwwWrite(peer)}
                      >
                        {copy.conflict.lwwApply}
                      </LabButton>
                    </div>
                  </div>
                );
              })}
            </div>

            {state.lwwMergeNote !== 'none' && (
              <div
                role="status"
                data-testid="crdt-lww-note"
                className={cn(
                  'mt-2.5 flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs',
                  state.lwwMergeNote === 'lost-update'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300',
                )}
              >
                {state.lwwMergeNote === 'lost-update'
                  ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  : <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>
                  {state.lwwMergeNote === 'lost-update'
                    ? copy.conflict.lwwLostUpdateWarn
                    : copy.conflict.lwwCleanMerge}
                </span>
              </div>
            )}
          </div>

          {/* PN-Counter Panel */}
          <div
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-pn`}
            hidden={tab !== 'pn'}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(['alice', 'bob'] as const).map((peer) => {
                const isAlice = peer === 'alice';
                const counter = isAlice ? state.pnAlice : state.pnBob;
                const peerLabel = isAlice ? copy.common.alice : copy.common.bob;
                const total = valuePn(counter);
                return (
                  <div
                    key={peer}
                    className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">{peerLabel}</span>
                      <span
                        data-testid={`crdt-pn-total-${peer}`}
                        className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                      >
                        {copy.conflict.pnTotal}
                        {': '}
                        {total}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <LabButton
                        testId={`crdt-pn-inc-${peer}`}
                        icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => handlePnDelta(peer, 'inc')}
                      >
                        +1
                      </LabButton>
                      <LabButton
                        testId={`crdt-pn-dec-${peer}`}
                        icon={<Minus className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => handlePnDelta(peer, 'dec')}
                      >
                        -1
                      </LabButton>
                    </div>
                    <div className="crdt-table-wrap rounded border border-border/70">
                      <table className="text-left font-mono text-[11px]">
                        <thead>
                          <tr className="bg-muted/40 text-muted-foreground">
                            <th scope="col">{copy.conflict.pnReplicaCol}</th>
                            <th scope="col">{copy.conflict.pnIncCol}</th>
                            <th scope="col">{copy.conflict.pnDecCol}</th>
                            <th scope="col">{copy.conflict.pnNetCol}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(['alice', 'bob'] as const).map((row) => {
                            const p = counter.p[row] ?? 0;
                            const n = counter.n[row] ?? 0;
                            return (
                              <tr key={row}>
                                <th scope="row" className="font-medium text-foreground">
                                  {row}
                                </th>
                                <td className="tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {p}
                                </td>
                                <td className="tabular-nums text-muted-foreground">{n}</td>
                                <td className="tabular-nums text-foreground">{p - n}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{copy.conflict.pnHint}</p>
          </div>

          {/* OR-Set Panel */}
          <div
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-orset`}
            hidden={tab !== 'orset'}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{copy.conflict.orAddWinsNote}</p>
              <LabButton
                testId="crdt-orset-scenario"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleOrConcurrentScenario}
              >
                {copy.conflict.orScenarioBtn}
              </LabButton>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(['alice', 'bob'] as const).map((peer) => {
                const isAlice = peer === 'alice';
                const set = isAlice ? state.orAlice : state.orBob;
                const peerLabel = isAlice ? copy.common.alice : copy.common.bob;
                const activeEntries = activeEntriesOrSet(set);
                const elements = elementsOrSet(set);

                return (
                  <div
                    key={peer}
                    className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">{peerLabel}</span>
                      <span
                        data-testid={`crdt-orset-elements-${peer}`}
                        className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400"
                      >
                        {`{${elements.join(', ')}}`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {CANDIDATE_TAGS.map((tag) => {
                        const present = elements.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            data-testid={`crdt-orset-${peer}-${tag}`}
                            onClick={() => (present ? handleOrRemove(peer, tag) : handleOrAdd(peer, tag))}
                            className={cn(
                              'crdt-ctl-sm inline-flex items-center gap-1 rounded border px-2 font-mono text-[11px] transition-colors',
                              present
                                ? 'border-emerald-600/45 bg-emerald-600/10 text-foreground hover:bg-emerald-600/20'
                                : 'border-border bg-background text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <span>{present ? '−' : '+'}</span>
                            <span>{tag}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1 border-t border-border/70 pt-2 font-mono text-[11px]">
                      <div className="text-muted-foreground">
                        <span>{copy.conflict.orActiveTags}</span>
                        {': '}
                        <span className="text-foreground">
                          {activeEntries.length > 0
                            ? activeEntries.map((e) => `${e.value}[${e.tag}]`).join(', ')
                            : '∅'}
                        </span>
                      </div>
                      <div className="text-muted-foreground">
                        <span>{copy.conflict.orTombstones}</span>
                        {': '}
                        <span>{set.removed.length > 0 ? set.removed.join(', ') : '∅'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Semilattice Axiom Verification Readout */}
          {state.axiomReport && (
            <div
              role="status"
              data-testid="crdt-axiom-report"
              className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-600/35 bg-emerald-600/10 px-3 py-2 text-xs text-foreground"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span className="font-mono text-[11px]">
                {copy.conflict.axiomComm}
                {': '}
                {state.axiomReport.commutative ? copy.conflict.axiomPass : 'FAIL'}
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="font-mono text-[11px]">
                {copy.conflict.axiomIdem}
                {': '}
                {state.axiomReport.idempotentJoin && state.axiomReport.idempotentSelf ? copy.conflict.axiomPass : 'FAIL'}
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="font-mono text-[11px]">
                {copy.conflict.axiomAssoc}
                {': '}
                {state.axiomReport.associative ? copy.conflict.axiomPass : 'FAIL'}
              </span>
            </div>
          )}
        </div>
      )}
      controls={(
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <LabSegmented
              label={copy.conflict.networkLabel}
              options={networkOptions}
              value={state.network}
              onChange={handleNetworkChange}
              testIdPrefix="crdt-conflict-net"
            />
            {tab === 'lww' && (
              <LabSlider
                id={`${baseId}-skew`}
                label={copy.conflict.skewLabel}
                value={state.bobSkewMs}
                min={-500}
                max={500}
                step={50}
                displayValue={`${state.bobSkewMs >= 0 ? '+' : ''}${state.bobSkewMs}ms`}
                testId="crdt-conflict-skew"
                onChange={(next) => setState((prev) => ({ ...prev, bobSkewMs: next }))}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LabButton
              testId="crdt-conflict-verify"
              icon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={handleVerifyAxioms}
            >
              {copy.conflict.verifyAxioms}
            </LabButton>
            <LabButton
              variant="primary"
              testId="crdt-conflict-sync"
              disabled={isConverged && state.network === 'online'}
              icon={<GitMerge className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setState((prev) => syncAllState(prev))}
            >
              {copy.common.syncNow}
            </LabButton>
          </div>
        </div>
      )}
    />
  );
}
