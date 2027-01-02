import type { EventLoopPresetId, EventLoopState, TaskKind } from './eventLoopModel';
import type { LabLocale, OptionItem } from './types';
import { AlertTriangle, Pause, Play, Plus, StepForward } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  createPresetLoopState,
  enqueueTask,
  hasPendingWork,
  stepEventLoop,
} from './eventLoopModel';
import { useLabVisibility, useReducedMotion } from './hooks';
import { SCHED_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';

interface EventLoopInpLabProps {
  locale: LabLocale;
}

function getKindColorClasses(kind: TaskKind): string {
  switch (kind) {
    case 'click':
      return 'border-emerald-600/50 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/45 dark:bg-emerald-500/15 dark:text-emerald-300';
    case 'long-task':
      return 'border-rose-500/50 bg-rose-500/12 text-rose-800 dark:border-rose-400/45 dark:bg-rose-500/15 dark:text-rose-300';
    case 'microtask':
      return 'border-amber-500/50 bg-amber-500/12 text-amber-800 dark:border-amber-400/45 dark:bg-amber-500/15 dark:text-amber-300';
    case 'raf':
      return 'border-sky-500/50 bg-sky-500/12 text-sky-800 dark:border-sky-400/45 dark:bg-sky-500/15 dark:text-sky-300';
    case 'paint':
      return 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600';
    default:
      return 'border-border bg-muted/70 text-foreground';
  }
}

export function EventLoopInpLab({ locale }: EventLoopInpLabProps) {
  const copy = SCHED_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const visibility = useLabVisibility(containerRef);

  const [preset, setPreset] = useState<EventLoopPresetId>('long-task-delay');
  const [state, setState] = useState<EventLoopState>(() => createPresetLoopState('long-task-delay'));
  const [playing, setPlaying] = useState(false);

  const canStep = hasPendingWork(state);

  const presetOptions = useMemo<readonly OptionItem<EventLoopPresetId>[]>(
    () => [
      { value: 'long-task-delay', label: copy.eventLoop.presets['long-task-delay'] },
      { value: 'microtask-starvation', label: copy.eventLoop.presets['microtask-starvation'] },
      { value: 'balanced-frame', label: copy.eventLoop.presets['balanced-frame'] },
    ],
    [copy.eventLoop.presets],
  );

  // Advance automatically while Play is active and lab is visible
  useEffect(() => {
    if (!playing || !visibility.isActive || !canStep)
      return;

    const intervalMs = reducedMotion ? 750 : 480;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        const next = stepEventLoop(prev);
        if (!hasPendingWork(next))
          setPlaying(false);
        return next;
      });
    }, intervalMs);

    return () => window.clearTimeout(timer);
  }, [playing, visibility.isActive, canStep, state.stepCount, reducedMotion]);

  function handlePresetChange(nextPreset: EventLoopPresetId) {
    setPlaying(false);
    setPreset(nextPreset);
    setState(createPresetLoopState(nextPreset));
  }

  function handleReset() {
    setPlaying(false);
    setState(createPresetLoopState(preset));
  }

  function handleStep() {
    setPlaying(false);
    setState((prev) => stepEventLoop(prev));
  }

  function handleTogglePlay() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (!hasPendingWork(state)) {
      setState(createPresetLoopState(preset));
    }
    setPlaying(true);
  }

  function handleEnqueue(kind: Exclude<TaskKind, 'paint'>) {
    setState((prev) => enqueueTask(prev, kind));
  }

  const inp = state.inp;
  const totalInpForBar = inp && inp.totalMs > 0 ? inp.totalMs : 1;
  const inputPct = inp ? Math.round((inp.inputDelayMs / totalInpForBar) * 100) : 0;
  const procPct = inp ? Math.round((inp.processingDurationMs / totalInpForBar) * 100) : 0;
  const presPct = inp ? Math.max(0, 100 - inputPct - procPct) : 0;

  const isStarving = state.microQueue.length > 0 && state.pendingPaint && state.starvationCount > 0;

  const ratingColor = inp?.rating === 'good'
    ? 'text-emerald-700 dark:text-emerald-400'
    : inp?.rating === 'needs-improvement'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-rose-700 dark:text-rose-400';

  return (
    <LabFrame
      locale={locale}
      badge={copy.eventLoop.badge}
      title={copy.eventLoop.title}
      hint={copy.eventLoop.hint}
      testId="sched-lab-event-loop"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      containerRef={containerRef}
      headerExtra={(
        <span
          data-testid="sched-loop-clock"
          className="rounded border border-border bg-background px-2 py-0.5 font-mono text-xs tabular-nums text-muted-foreground"
        >
          {state.clockMs}
          ms
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          {/* 4 Main Thread Queues */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Call Stack */}
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{copy.eventLoop.callStack}</span>
                <span className="font-mono tabular-nums">
                  #
                  {state.stepCount}
                </span>
              </div>
              <div data-testid="sched-loop-stack" className="min-h-8">
                {state.activeTask
                  ? (
                      <div className={cn('inline-flex max-w-full items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium', getKindColorClasses(state.activeTask.kind))}>
                        <span className="truncate">{state.activeTask.label}</span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {state.activeTask.durationMs}
                          ms
                        </span>
                      </div>
                    )
                  : (
                      <span className="text-xs text-muted-foreground">{copy.eventLoop.idleStack}</span>
                    )}
              </div>
            </div>

            {/* Microtask Queue */}
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{copy.eventLoop.microQueue}</span>
                <span className="font-mono tabular-nums">{state.microQueue.length}</span>
              </div>
              <div data-testid="sched-loop-micro-queue" className="flex min-h-8 flex-wrap items-center gap-1">
                {state.microQueue.length > 0
                  ? state.microQueue.map((task) => (
                      <span
                        key={task.id}
                        className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs', getKindColorClasses(task.kind))}
                      >
                        <span>{task.label}</span>
                        <span className="font-mono tabular-nums">
                          {task.durationMs}
                          ms
                        </span>
                      </span>
                    ))
                  : <span className="text-xs text-muted-foreground">{copy.eventLoop.emptyQueue}</span>}
              </div>
            </div>

            {/* Macrotask Queue */}
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{copy.eventLoop.macroQueue}</span>
                <span className="font-mono tabular-nums">{state.macroQueue.length}</span>
              </div>
              <div data-testid="sched-loop-macro-queue" className="flex min-h-8 flex-wrap items-center gap-1">
                {state.macroQueue.length > 0
                  ? state.macroQueue.map((task) => (
                      <span
                        key={task.id}
                        className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs', getKindColorClasses(task.kind))}
                      >
                        <span>{task.label}</span>
                        <span className="font-mono tabular-nums">
                          {task.durationMs}
                          ms
                        </span>
                      </span>
                    ))
                  : <span className="text-xs text-muted-foreground">{copy.eventLoop.emptyQueue}</span>}
              </div>
            </div>

            {/* rAF & Render */}
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{copy.eventLoop.rafRender}</span>
                <span className={cn('font-mono text-xs', state.pendingPaint ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}>
                  {state.pendingPaint ? copy.eventLoop.paintPending : copy.eventLoop.paintClean}
                </span>
              </div>
              <div data-testid="sched-loop-raf-queue" className="flex min-h-8 flex-wrap items-center gap-1">
                {state.rafQueue.length > 0
                  ? state.rafQueue.map((task) => (
                      <span
                        key={task.id}
                        className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs', getKindColorClasses(task.kind))}
                      >
                        <span>{task.label}</span>
                        <span className="font-mono tabular-nums">
                          {task.durationMs}
                          ms
                        </span>
                      </span>
                    ))
                  : <span className="text-xs text-muted-foreground">{copy.eventLoop.emptyQueue}</span>}
              </div>
            </div>
          </div>

          {isStarving && (
            <div
              data-testid="sched-loop-starvation-alert"
              className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{copy.eventLoop.starvationNotice}</span>
            </div>
          )}

          {/* Executed Timeline Strip */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{copy.eventLoop.timelineLabel}</span>
              <span className="font-mono tabular-nums">
                {`0ms → ${state.clockMs}ms`}
              </span>
            </div>
            <div
              data-testid="sched-loop-timeline"
              className="flex min-h-9 w-full items-stretch gap-1 overflow-x-auto rounded-md border border-border bg-muted/30 p-1"
            >
              {state.timeline.length > 0
                ? state.timeline.map((slice) => (
                    <div
                      key={slice.id}
                      style={{ flexGrow: Math.max(1, slice.durationMs), minWidth: '3.2rem' }}
                      className={cn(
                        'flex flex-col justify-center rounded border px-1.5 py-0.5 text-[11px] leading-tight',
                        getKindColorClasses(slice.kind),
                      )}
                      title={`${slice.label} (${slice.startMs}-${slice.endMs}ms)`}
                    >
                      <span className="truncate font-medium">{slice.label}</span>
                      <span className="font-mono tabular-nums opacity-80">
                        {slice.durationMs}
                        ms
                      </span>
                    </div>
                  ))
                : (
                    <div className="flex w-full items-center justify-center text-xs text-muted-foreground">
                      {copy.eventLoop.idleStack}
                    </div>
                  )}
            </div>
          </div>

          {/* INP 3-Subpart Breakdown Bar */}
          <div
            data-testid="sched-loop-inp"
            className="flex flex-col gap-2 rounded-md border border-border bg-card px-3 py-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">{copy.eventLoop.inpTitle}</span>
              {inp
                ? (
                    <span className={cn('font-mono font-semibold tabular-nums', inp.complete ? ratingColor : 'text-muted-foreground')}>
                      {inp.complete
                        ? `${copy.eventLoop.totalInp}: ${inp.totalMs}ms · ${copy.common.ratingLabels[inp.rating]}`
                        : copy.eventLoop.inpPending}
                    </span>
                  )
                : <span className="text-muted-foreground">{copy.eventLoop.waitingClick}</span>}
            </div>

            {inp && inp.totalMs > 0 && (
              <>
                <div className="flex h-4 w-full overflow-hidden rounded border border-border bg-muted/50">
                  {inp.inputDelayMs > 0 && (
                    <div
                      style={{ width: `${inputPct}%` }}
                      className="h-full bg-rose-500/80 dark:bg-rose-500/75"
                      title={`${copy.eventLoop.inputDelay}: ${inp.inputDelayMs}ms`}
                    />
                  )}
                  {inp.processingDurationMs > 0 && (
                    <div
                      style={{ width: `${procPct}%` }}
                      className="h-full bg-emerald-600/85 dark:bg-emerald-500/80"
                      title={`${copy.eventLoop.processingDuration}: ${inp.processingDurationMs}ms`}
                    />
                  )}
                  {inp.presentationDelayMs > 0 && (
                    <div
                      style={{ width: `${presPct}%` }}
                      className="h-full bg-amber-500/80 dark:bg-amber-400/80"
                      title={`${copy.eventLoop.presentationDelay}: ${inp.presentationDelayMs}ms`}
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-3 sm:gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-rose-500/80" aria-hidden="true" />
                    <span className="truncate text-muted-foreground">{copy.eventLoop.inputDelay}</span>
                    <span data-testid="sched-loop-inp-input" className="ml-auto font-mono font-medium tabular-nums">
                      {inp.inputDelayMs}
                      ms
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-emerald-600/85" aria-hidden="true" />
                    <span className="truncate text-muted-foreground">{copy.eventLoop.processingDuration}</span>
                    <span data-testid="sched-loop-inp-proc" className="ml-auto font-mono font-medium tabular-nums">
                      {inp.processingDurationMs}
                      ms
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-amber-500/80" aria-hidden="true" />
                    <span className="truncate text-muted-foreground">{copy.eventLoop.presentationDelay}</span>
                    <span data-testid="sched-loop-inp-pres" className="ml-auto font-mono font-medium tabular-nums">
                      {inp.presentationDelayMs}
                      ms
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <LabSegmented
              label={copy.eventLoop.presetLabel}
              options={presetOptions}
              value={preset}
              onChange={handlePresetChange}
              testIdPrefix="sched-loop-preset"
            />
            <div className="flex items-center gap-1.5">
              <LabButton
                testId="sched-loop-step"
                onClick={handleStep}
                disabled={!canStep}
                icon={<StepForward className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {copy.eventLoop.step}
              </LabButton>
              <LabButton
                testId="sched-loop-play"
                variant="primary"
                onClick={handleTogglePlay}
                icon={playing
                  ? <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {playing ? copy.eventLoop.pause : copy.eventLoop.play}
              </LabButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{copy.eventLoop.enqueueLabel}</span>
            <LabButton
              testId="sched-loop-add-click"
              onClick={() => handleEnqueue('click')}
              icon={<Plus className="h-3 w-3" aria-hidden="true" />}
            >
              {copy.eventLoop.addClick.replace(/^\+\s*/, '')}
            </LabButton>
            <LabButton
              testId="sched-loop-add-long"
              onClick={() => handleEnqueue('long-task')}
              icon={<Plus className="h-3 w-3" aria-hidden="true" />}
            >
              {copy.eventLoop.addLongTask.replace(/^\+\s*/, '')}
            </LabButton>
            <LabButton
              testId="sched-loop-add-micro"
              onClick={() => handleEnqueue('microtask')}
              icon={<Plus className="h-3 w-3" aria-hidden="true" />}
            >
              {copy.eventLoop.addMicrotask.replace(/^\+\s*/, '')}
            </LabButton>
            <LabButton
              testId="sched-loop-add-timeout"
              onClick={() => handleEnqueue('timeout')}
              icon={<Plus className="h-3 w-3" aria-hidden="true" />}
            >
              {copy.eventLoop.addTimeout.replace(/^\+\s*/, '')}
            </LabButton>
            <LabButton
              testId="sched-loop-add-raf"
              onClick={() => handleEnqueue('raf')}
              icon={<Plus className="h-3 w-3" aria-hidden="true" />}
            >
              {copy.eventLoop.addRaf.replace(/^\+\s*/, '')}
            </LabButton>
          </div>
        </div>
      )}
    />
  );
}
