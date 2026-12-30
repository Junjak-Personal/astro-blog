import type { EffectLogEntry, GlitchScenario, NameDemo } from './glitchModel';
import type { LabComponentProps } from './types';
import { AlertTriangle, Check, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { createNameDemo, NAME_STEPS } from './glitchModel';
import { useLabVisibility, useReducedMotion } from './hooks';
import { SIGNALS_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';
import { createNaiveCore } from './naiveCore';
import { createReactiveCore } from './reactiveCore';

interface Demos {
  naive: NameDemo;
  pushPull: NameDemo;
}

interface Snapshot {
  naive: readonly EffectLogEntry[];
  pushPull: readonly EffectLogEntry[];
}

const REVEAL_MS = 150;

function createDemos(): Demos {
  return { naive: createNameDemo(createNaiveCore()), pushPull: createNameDemo(createReactiveCore()) };
}

function snapshotOf(demos: Demos): Snapshot {
  return { naive: demos.naive.log().slice(), pushPull: demos.pushPull.log().slice() };
}

interface ColumnProps {
  testId: string;
  title: string;
  sub: string;
  entries: readonly EffectLogEntry[];
  shown: number;
  runsLabel: string;
  glitchLabel: string;
  glitchTag: string;
  updateLabel: string;
  emptyLabel: string;
}

function EngineColumn({ testId, title, sub, entries, shown, runsLabel, glitchLabel, glitchTag, updateLabel, emptyLabel }: ColumnProps) {
  const visible = entries.slice(0, shown);
  const glitches = visible.filter((entry) => !entry.consistent).length;
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list)
      list.scrollTop = list.scrollHeight;
  }, [shown]);

  return (
    <section className="min-w-0 rounded-md border border-border bg-background" data-testid={testId}>
      <header className="flex items-start justify-between gap-2 border-b border-border px-2.5 py-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h4 className="truncate text-[13px] font-semibold text-foreground">{title}</h4>
          <p className="text-[11px] leading-snug text-muted-foreground">{sub}</p>
        </div>
        <dl className="m-0 flex shrink-0 gap-3 font-mono text-[11px] tabular-nums">
          <div className="flex flex-col items-end">
            <dt className="text-muted-foreground">{runsLabel}</dt>
            <dd className="m-0 text-sm font-semibold text-foreground" data-testid={`${testId}-runs`}>{visible.length}</dd>
          </div>
          <div className="flex flex-col items-end">
            <dt className="text-muted-foreground">{glitchLabel}</dt>
            <dd
              className={cn('m-0 text-sm font-semibold', glitches > 0 ? 'text-red-600 dark:text-red-400' : 'text-foreground')}
              data-testid={`${testId}-glitches`}
            >
              {glitches}
            </dd>
          </div>
        </dl>
      </header>
      <ol ref={listRef} className="sg-glitch-list" data-testid={`${testId}-log`} tabIndex={0} aria-label={title}>
        {visible.length === 0 && <li className="px-2.5 py-2 text-xs text-muted-foreground">{emptyLabel}</li>}
        {visible.map((entry) => (
          <li
            key={entry.seq}
            data-glitch={!entry.consistent}
            className={cn(
              'sg-glitch-row flex items-center gap-2 border-b border-border/60 px-2.5 py-1.5 font-mono text-xs last:border-b-0',
              entry.consistent ? 'text-foreground' : 'bg-red-500/10 text-red-700 dark:text-red-300',
            )}
          >
            <span className="w-5 shrink-0 text-muted-foreground tabular-nums">{entry.seq}</span>
            <span className="min-w-0 flex-1 truncate">
              {entry.fullName}
              {' · '}
              {entry.initials}
            </span>
            {entry.update > 0 && (
              <span className="shrink-0 text-[10px] text-muted-foreground" title={updateLabel}>
                u
                {entry.update}
              </span>
            )}
            {entry.consistent
              ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              : (
                  <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {glitchTag}
                  </span>
                )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function GlitchLab({ locale = 'ko' }: LabComponentProps) {
  const copy = SIGNALS_LABS_COPY[locale].glitch;
  const reducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const isActive = useLabVisibility(stageRef);

  const [demos, setDemos] = useState<Demos>(createDemos);
  const [snapshot, setSnapshot] = useState<Snapshot>(() => snapshotOf(demos));
  const [shown, setShown] = useState<{ naive: number; pushPull: number }>(() => ({
    naive: snapshot.naive.length,
    pushPull: snapshot.pushPull.length,
  }));
  const [scenario, setScenario] = useState<GlitchScenario>('batch');
  const [step, setStep] = useState(0);

  const nextName = NAME_STEPS[step % NAME_STEPS.length];

  // Reveal log rows one at a time so the order of runs is visible. Reduced motion shows them at once.
  useEffect(() => {
    if (reducedMotion || !isActive) {
      if (shown.naive !== snapshot.naive.length || shown.pushPull !== snapshot.pushPull.length)
        setShown({ naive: snapshot.naive.length, pushPull: snapshot.pushPull.length });
      return;
    }
    if (shown.naive >= snapshot.naive.length && shown.pushPull >= snapshot.pushPull.length)
      return;
    const timer = window.setTimeout(() => {
      setShown((current) => ({
        naive: Math.min(snapshot.naive.length, current.naive + 1),
        pushPull: Math.min(snapshot.pushPull.length, current.pushPull + 1),
      }));
    }, REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [reducedMotion, isActive, shown, snapshot]);

  const apply = () => {
    demos.naive.apply(scenario, nextName);
    demos.pushPull.apply(scenario, nextName);
    setSnapshot(snapshotOf(demos));
    setStep((current) => current + 1);
  };

  const reset = () => {
    const fresh = createDemos();
    const next = snapshotOf(fresh);
    setDemos(fresh);
    setSnapshot(next);
    setShown({ naive: next.naive.length, pushPull: next.pushPull.length });
    setStep(0);
  };

  const columnLabels = useMemo(() => ({
    runsLabel: copy.runs,
    glitchLabel: copy.glitches,
    glitchTag: copy.glitchTag,
    updateLabel: copy.update,
    emptyLabel: copy.empty,
  }), [copy]);

  const stage = (
    <div ref={stageRef} className="flex flex-col gap-2.5 p-2.5 sm:p-3">
      <div className="flex flex-col gap-1 px-0.5">
        <code className="sg-graph-line w-fit max-w-full rounded bg-muted/60 px-2 py-0.5 font-mono text-xs text-foreground">
          {copy.graphLine}
        </code>
        <p className="text-xs leading-snug text-muted-foreground">{copy.invariant}</p>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <EngineColumn
          testId="glitch-naive"
          title={copy.naive.title}
          sub={copy.naive.sub}
          entries={snapshot.naive}
          shown={shown.naive}
          {...columnLabels}
        />
        <EngineColumn
          testId="glitch-pushpull"
          title={copy.pushPull.title}
          sub={copy.pushPull.sub}
          entries={snapshot.pushPull}
          shown={shown.pushPull}
          {...columnLabels}
        />
      </div>
    </div>
  );

  const controls = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <LabSegmented
        label={copy.scenario}
        value={scenario}
        onChange={setScenario}
        testIdPrefix="glitch-scenario"
        options={(Object.keys(copy.scenarios) as GlitchScenario[]).map((value) => ({ value, label: copy.scenarios[value] }))}
      />
      <LabButton
        variant="primary"
        testId="glitch-run"
        icon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
        onClick={apply}
      >
        {copy.run(nextName.first, nextName.last)}
      </LabButton>
    </div>
  );

  return (
    <LabFrame
      locale={locale}
      badge={copy.badge}
      title={copy.title}
      hint={copy.hint}
      testId="signals-lab-glitch"
      reducedMotion={reducedMotion}
      onReset={reset}
      stage={stage}
      controls={controls}
    />
  );
}
