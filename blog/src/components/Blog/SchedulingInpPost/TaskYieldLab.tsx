import type { MouseEvent } from 'react';
import type {
  FrameSample,
  ProbeMeasurement,
  SchedulerSupportInfo,
  YieldRunSummary,
  YieldStrategy,
} from './taskYieldEngine';
import type { LabLocale, OptionItem } from './types';
import { Activity, MousePointerClick, Play, Square } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from './hooks';
import { SCHED_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import {
  buildFrameSamples,
  createProbeMeasurement,
  detectSchedulerSupport,
  runMainThreadWorkload,
  summarizeFrameSamples,
} from './taskYieldEngine';
import { FRAME_BUDGET_MS, LONG_TASK_THRESHOLD_MS } from './types';

let cachedSupport: SchedulerSupportInfo | null = null;
function subscribeNoop() {
  return () => {};
}
function getClientSupport(): SchedulerSupportInfo {
  if (!cachedSupport)
    cachedSupport = detectSchedulerSupport();
  return cachedSupport;
}
function getServerSupport(): SchedulerSupportInfo | null {
  return null;
}
function useSchedulerSupport(): SchedulerSupportInfo | null {
  return useSyncExternalStore(subscribeNoop, getClientSupport, getServerSupport);
}

interface TaskYieldLabProps {
  locale: LabLocale;
}

const MAX_STRIP_BARS = 48;

export function TaskYieldLab({ locale }: TaskYieldLabProps) {
  const copy = SCHED_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const baseId = useId();
  const support = useSchedulerSupport();

  const [strategy, setStrategy] = useState<YieldStrategy>('sync');
  const [itemCount, setItemCount] = useState(120_000);
  const [chunkBudgetMs, setChunkBudgetMs] = useState(16);
  const [competingNoise, setCompetingNoise] = useState(true);

  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [frames, setFrames] = useState<readonly FrameSample[]>([]);
  const [tapCount, setTapCount] = useState(0);
  const [lastProbe, setLastProbe] = useState<ProbeMeasurement | null>(null);
  const [runsByStrategy, setRunsByStrategy] = useState<Partial<Record<YieldStrategy, YieldRunSummary>>>({});
  const [probesByStrategy, setProbesByStrategy] = useState<Partial<Record<YieldStrategy, ProbeMeasurement>>>({});

  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);
  const probeRafRef = useRef<number | null>(null);
  const frameDeltasRef = useRef<number[]>([]);
  const prevFrameTsRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (rafRef.current !== null)
        cancelAnimationFrame(rafRef.current);
      if (probeRafRef.current !== null)
        cancelAnimationFrame(probeRafRef.current);
    };
  }, []);

  const strategyOptions = useMemo<readonly OptionItem<YieldStrategy>[]>(
    () => [
      { value: 'sync', label: copy.taskYield.strategies.sync },
      { value: 'timeout', label: copy.taskYield.strategies.timeout },
      { value: 'yield', label: copy.taskYield.strategies.yield },
    ],
    [copy.taskYield.strategies],
  );

  function stopFrameMonitor() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    prevFrameTsRef.current = null;
  }

  function startFrameMonitor() {
    stopFrameMonitor();
    frameDeltasRef.current = [];
    prevFrameTsRef.current = performance.now();

    const tick = (now: number) => {
      if (prevFrameTsRef.current !== null) {
        const delta = Math.max(0.1, now - prevFrameTsRef.current);
        frameDeltasRef.current.push(delta);
        if (frameDeltasRef.current.length > MAX_STRIP_BARS)
          frameDeltasRef.current.shift();
        setFrames(buildFrameSamples(frameDeltasRef.current));
      }
      prevFrameTsRef.current = now;
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  async function handleRun() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setProgressPct(0);
    setFrames([]);
    startFrameMonitor();

    // Give rAF one frame to settle before starting CPU work so the baseline frame is recorded
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    if (controller.signal.aborted) {
      stopFrameMonitor();
      setRunning(false);
      return;
    }

    try {
      const result = await runMainThreadWorkload({
        strategy,
        itemCount,
        chunkBudgetMs,
        competingNoise,
        signal: controller.signal,
        onProgress: (processed, total) => {
          setProgressPct(Math.round((processed / total) * 100));
        },
      });

      // Wait two animation frames so the post-stall frame delta is captured honestly
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      stopFrameMonitor();

      const recorded = [...frameDeltasRef.current];
      if (strategy === 'sync' && (recorded.length === 0 || Math.max(...recorded) < result.totalWorkMs * 0.7)) {
        recorded.push(result.totalWorkMs);
      }
      const finalSamples = buildFrameSamples(recorded.slice(-MAX_STRIP_BARS));
      const stats = summarizeFrameSamples(recorded);

      setFrames(finalSamples);
      setProgressPct(100);
      setRunsByStrategy((prev) => ({
        ...prev,
        [strategy]: {
          strategy,
          itemCount,
          chunkBudgetMs,
          totalWorkMs: result.totalWorkMs,
          maxFrameGapMs: Math.round(stats.maxFrameGapMs * 10) / 10,
          overBudgetFrames: stats.overBudgetFrames,
          longFrames: stats.longFrames,
          yieldCount: result.yieldCount,
          primeMatches: result.primeMatches,
          checksum: result.checksum,
          usedNativeYield: result.usedNativeYield,
          frames: finalSamples,
        },
      }));
    }
    catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        stopFrameMonitor();
      }
    }
    finally {
      stopFrameMonitor();
      setRunning(false);
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    stopFrameMonitor();
    setRunning(false);
  }

  function handleReset() {
    handleStop();
    setProgressPct(0);
    setFrames([]);
    setTapCount(0);
    setLastProbe(null);
    setRunsByStrategy({});
    setProbesByStrategy({});
  }

  function handleProbeClick(event: MouseEvent<HTMLButtonElement>) {
    const handlerStart = performance.now();
    const rawEventTs = event.nativeEvent.timeStamp;
    // Measure real input delay when browser provides monotonic high-res event.timeStamp
    const rawDelta = handlerStart - rawEventTs;
    const inputDelayMs = rawDelta >= 0 && rawDelta < 60_000 ? rawDelta : 0;

    const nextTap = tapCount + 1;
    setTapCount(nextTap);

    if (probeRafRef.current !== null)
      cancelAnimationFrame(probeRafRef.current);

    probeRafRef.current = requestAnimationFrame(() => {
      probeRafRef.current = requestAnimationFrame(() => {
        const paintDelayMs = Math.max(0, performance.now() - handlerStart);
        const measurement = createProbeMeasurement(nextTap, inputDelayMs, paintDelayMs, strategy);
        setLastProbe(measurement);
        setProbesByStrategy((prev) => ({
          ...prev,
          [strategy]: measurement,
        }));
      });
    });
  }

  const activeSummary = runsByStrategy[strategy] ?? null;
  const maxChartMs = Math.max(
    80,
    ...frames.map((f) => f.deltaMs),
  );

  const strategyList: readonly YieldStrategy[] = ['sync', 'timeout', 'yield'];

  return (
    <LabFrame
      locale={locale}
      badge={copy.taskYield.badge}
      title={copy.taskYield.title}
      hint={copy.taskYield.hint}
      testId="sched-lab-task-yield"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      headerExtra={support && (
        <span
          data-testid="sched-yield-support-badge"
          className={cn(
            'rounded border px-2 py-0.5 font-mono text-[11px]',
            support.hasSchedulerYield
              ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-border bg-background text-muted-foreground',
          )}
        >
          {support.hasSchedulerYield ? copy.taskYield.nativeBadge : copy.taskYield.fallbackBadge}
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          {/* Interactive Input Probe Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <LabButton
                testId="sched-yield-probe-btn"
                onClick={handleProbeClick}
                icon={<MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {copy.taskYield.probeButton}
              </LabButton>
              <span
                data-testid="sched-yield-tap-count"
                className="font-mono text-sm font-semibold tabular-nums text-foreground"
              >
                #
                {tapCount}
              </span>
              <span className="text-xs text-muted-foreground">{copy.taskYield.probeHint}</span>
            </div>

            {lastProbe && (
              <div
                data-testid="sched-yield-probe-readout"
                className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums"
              >
                <span className="text-muted-foreground">
                  {copy.taskYield.probeInputDelay}
                  :
                  {' '}
                  <strong className="text-foreground">
                    {lastProbe.inputDelayMs.toFixed(1)}
                    ms
                  </strong>
                </span>
                <span className="text-muted-foreground">
                  {copy.taskYield.probePaintDelay}
                  :
                  {' '}
                  <strong className="text-foreground">
                    {lastProbe.paintDelayMs.toFixed(1)}
                    ms
                  </strong>
                </span>
                <span
                  className={cn(
                    'font-semibold',
                    lastProbe.rating === 'good'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : lastProbe.rating === 'needs-improvement'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400',
                  )}
                >
                  {lastProbe.totalMs.toFixed(1)}
                  ms
                </span>
              </div>
            )}
          </div>

          {/* Progress & KPI Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="text-[11px] text-muted-foreground">{copy.taskYield.totalTime}</div>
              <div data-testid="sched-yield-total-ms" className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {activeSummary ? `${activeSummary.totalWorkMs.toFixed(1)}ms` : running ? `${progressPct}%` : '—'}
              </div>
            </div>
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="text-[11px] text-muted-foreground">{copy.taskYield.maxFrameGap}</div>
              <div
                data-testid="sched-yield-max-gap"
                className={cn(
                  'mt-0.5 font-mono text-sm font-semibold tabular-nums',
                  activeSummary && activeSummary.maxFrameGapMs >= LONG_TASK_THRESHOLD_MS
                    ? 'text-rose-600 dark:text-rose-400'
                    : activeSummary && activeSummary.maxFrameGapMs > FRAME_BUDGET_MS
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-foreground',
                )}
              >
                {activeSummary ? `${activeSummary.maxFrameGapMs.toFixed(1)}ms` : '—'}
              </div>
            </div>
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="text-[11px] text-muted-foreground">{copy.taskYield.overBudget}</div>
              <div data-testid="sched-yield-over-budget" className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {activeSummary ? `${activeSummary.overBudgetFrames}` : '—'}
              </div>
            </div>
            <div className="rounded-md border border-border bg-card px-2.5 py-2">
              <div className="text-[11px] text-muted-foreground">{copy.taskYield.yieldCount}</div>
              <div data-testid="sched-yield-count" className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {activeSummary ? `${activeSummary.yieldCount}` : '—'}
              </div>
            </div>
          </div>

          {/* Live Frame Timeline Strip SVG */}
          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-card px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {copy.taskYield.frameStripTitle}
              </span>
              <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-xs bg-emerald-500" aria-hidden="true" />
                  &lt;=16.7ms
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-xs bg-amber-500" aria-hidden="true" />
                  16.7–50ms
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-xs bg-rose-500" aria-hidden="true" />
                  &gt;=50ms
                </span>
              </div>
            </div>

            <svg
              data-testid="sched-yield-frame-strip"
              viewBox="0 0 480 96"
              className="sched-svg h-24 rounded border border-border/70 bg-muted/25"
              role="img"
              aria-label={copy.taskYield.frameStripTitle}
            >
              {/* 16.67ms frame budget reference line */}
              {(() => {
                const budgetY = 88 - Math.min(82, (FRAME_BUDGET_MS / maxChartMs) * 80);
                const longY = 88 - Math.min(82, (LONG_TASK_THRESHOLD_MS / maxChartMs) * 80);
                return (
                  <>
                    <line
                      x1="0"
                      x2="480"
                      y1={budgetY}
                      y2={budgetY}
                      stroke="#10b981"
                      strokeOpacity="0.65"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <text x="6" y={Math.max(10, budgetY - 3)} fill="#10b981" fontSize="9" fontFamily="monospace">
                      16.7ms
                    </text>
                    <line
                      x1="0"
                      x2="480"
                      y1={longY}
                      y2={longY}
                      stroke="#f43f5e"
                      strokeOpacity="0.65"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <text x="6" y={Math.max(10, longY - 3)} fill="#f43f5e" fontSize="9" fontFamily="monospace">
                      50ms
                    </text>
                  </>
                );
              })()}

              {/* Frame bars */}
              {frames.map((sample, idx) => {
                const slotCount = Math.max(16, Math.min(MAX_STRIP_BARS, frames.length));
                const barWidth = 468 / slotCount;
                const x = 6 + idx * barWidth;
                const height = Math.max(4, Math.min(82, (sample.deltaMs / maxChartMs) * 80));
                const y = 88 - height;
                const fill = sample.isLongFrame
                  ? '#f43f5e'
                  : sample.overBudget
                    ? '#f59e0b'
                    : '#10b981';
                return (
                  <rect
                    key={sample.index}
                    x={x}
                    y={y}
                    width={Math.max(5, Math.min(22, barWidth - 3))}
                    height={height}
                    rx="2"
                    fill={fill}
                    fillOpacity="0.88"
                  >
                    <title>{`${sample.deltaMs}ms`}</title>
                  </rect>
                );
              })}
            </svg>
          </div>

          {/* Strategy Comparison Table */}
          <div className="sched-table-wrap rounded-md border border-border bg-card">
            <table data-testid="sched-yield-comparison" className="text-left text-xs">
              <thead className="bg-muted/35 text-muted-foreground">
                <tr>
                  <th>{copy.taskYield.colStrategy}</th>
                  <th className="text-right">{copy.taskYield.colTotal}</th>
                  <th className="text-right">{copy.taskYield.colMaxGap}</th>
                  <th className="text-right">{copy.taskYield.colOverBudget}</th>
                  <th className="text-right">{copy.taskYield.colYields}</th>
                  <th className="text-right">{copy.taskYield.colProbe}</th>
                </tr>
              </thead>
              <tbody>
                {strategyList.map((key) => {
                  const row = runsByStrategy[key];
                  const probe = probesByStrategy[key];
                  return (
                    <tr
                      key={key}
                      className={cn(key === strategy && 'bg-emerald-500/5')}
                    >
                      <td className="font-mono font-medium text-foreground">{copy.taskYield.strategies[key]}</td>
                      <td className="text-right font-mono tabular-nums">{row ? `${row.totalWorkMs.toFixed(1)}ms` : '—'}</td>
                      <td
                        className={cn(
                          'text-right font-mono tabular-nums',
                          row && row.maxFrameGapMs >= LONG_TASK_THRESHOLD_MS && 'font-semibold text-rose-600 dark:text-rose-400',
                        )}
                      >
                        {row ? `${row.maxFrameGapMs.toFixed(1)}ms` : '—'}
                      </td>
                      <td className="text-right font-mono tabular-nums">{row ? `${row.overBudgetFrames}` : '—'}</td>
                      <td className="text-right font-mono tabular-nums">{row ? `${row.yieldCount}` : '—'}</td>
                      <td className="text-right font-mono tabular-nums">{probe ? `${probe.totalMs.toFixed(1)}ms` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <LabSegmented
              label={copy.taskYield.strategyLabel}
              options={strategyOptions}
              value={strategy}
              onChange={(next) => {
                if (!running)
                  setStrategy(next);
              }}
              testIdPrefix="sched-yield-strategy"
            />
            <div className="flex items-center gap-1.5">
              {running
                ? (
                    <LabButton
                      testId="sched-yield-stop"
                      onClick={handleStop}
                      icon={<Square className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      {copy.taskYield.cancel}
                    </LabButton>
                  )
                : (
                    <LabButton
                      testId="sched-yield-run"
                      variant="primary"
                      onClick={() => void handleRun()}
                      icon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      {copy.taskYield.run}
                    </LabButton>
                  )}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <LabSlider
              id={`${baseId}-items`}
              label={copy.taskYield.itemsLabel}
              value={itemCount}
              min={60_000}
              max={240_000}
              step={30_000}
              displayValue={itemCount.toLocaleString('en-US')}
              testId="sched-yield-items-slider"
              onChange={setItemCount}
            />
            <LabSlider
              id={`${baseId}-budget`}
              label={copy.taskYield.budgetLabel}
              value={chunkBudgetMs}
              min={8}
              max={50}
              step={2}
              displayValue={`${chunkBudgetMs}ms`}
              testId="sched-yield-budget-slider"
              onChange={setChunkBudgetMs}
            />
            <label className="sched-ctl inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={competingNoise}
                onChange={(event) => setCompetingNoise(event.target.checked)}
                data-testid="sched-yield-noise-toggle"
                className="h-4 w-4 accent-emerald-600"
              />
              <span>{copy.taskYield.noiseLabel}</span>
            </label>
          </div>
        </div>
      )}
    />
  );
}
