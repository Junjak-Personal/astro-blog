import type { BoardHandle, Counters } from './HeatmapBoards';
import type { HeatmapMode, HeatmapStats } from './heatmapModel';
import type { LabComponentProps } from './types';
import { Pause, Play } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { MemoBoard, SignalsBoard, StateBoard } from './HeatmapBoards';
import {
  createBoardValues,
  createRng,
  DESKTOP_BOARD,
  ema,
  formatMs,
  formatRate,
  makeUpdates,
  MOBILE_BOARD,
} from './heatmapModel';
import { useLabVisibility, useMediaQuery, useReducedMotion } from './hooks';
import { SIGNALS_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabRange, LabSegmented } from './LabFrame';

const EMPTY_STATS: HeatmapStats = { rendersPerSecond: 0, writesPerSecond: 0, updateMs: null, frameMs: null };
const SAMPLE_MS = 500;
const MAX_TICKS_PER_FRAME = 3;

type StatsListener = (stats: HeatmapStats) => void;

interface StatsBarProps {
  labels: { renders: string; writes: string; update: string; frame: string };
  register: (listener: StatsListener | null) => void;
}

/** Lives in its own component so a stats refresh never re-renders the board being measured. */
const StatsBar = memo(({ labels, register }: StatsBarProps) => {
  const [stats, setStats] = useState<HeatmapStats>(EMPTY_STATS);

  useEffect(() => {
    register(setStats);
    return () => register(null);
  }, [register]);

  const items: { key: string; label: string; value: string }[] = [
    { key: 'renders', label: labels.renders, value: formatRate(stats.rendersPerSecond) },
    { key: 'writes', label: labels.writes, value: formatRate(stats.writesPerSecond) },
    { key: 'update', label: labels.update, value: formatMs(stats.updateMs) },
    { key: 'frame', label: labels.frame, value: formatMs(stats.frameMs) },
  ];

  return (
    <dl className="m-0 grid grid-cols-2 gap-1.5 sm:grid-cols-4" data-testid="heatmap-stats">
      {items.map((item) => (
        <div key={item.key} className="rounded-md border border-border bg-background px-2.5 py-1.5">
          <dt className="truncate text-[11px] text-muted-foreground">{item.label}</dt>
          <dd className="m-0 font-mono text-base font-semibold tabular-nums text-foreground" data-testid={`heatmap-stat-${item.key}`}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
});
StatsBar.displayName = 'StatsBar';

export function RenderHeatmapLab({ locale = 'ko' }: LabComponentProps) {
  const copy = SIGNALS_LABS_COPY[locale].heatmap;
  const common = SIGNALS_LABS_COPY[locale].common;
  const reducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const isActive = useLabVisibility(stageRef);
  const compact = useMediaQuery('(max-width: 640px)', false);
  const size = compact ? MOBILE_BOARD : DESKTOP_BOARD;

  const [mode, setMode] = useState<HeatmapMode>('state');
  const [rate, setRate] = useState(6);
  const [cellsPerTick, setCellsPerTick] = useState(8);
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const paused = userPaused ?? reducedMotion;
  const running = !paused && isActive;

  const initial = useMemo(() => createBoardValues(size * size), [size]);
  const [counters] = useState<Counters>(() => ({ renders: 0, writes: 0 }));
  const boardKey = `${mode}-${size}-${resetToken}`;
  const boardRef = useRef<BoardHandle>(null);
  const valuesRef = useRef<number[]>(initial.slice());
  const rngRef = useRef(createRng(7));
  const rateRef = useRef(rate);
  const cellsRef = useRef(cellsPerTick);
  const statsListenerRef = useRef<StatsListener | null>(null);
  rateRef.current = rate;
  cellsRef.current = cellsPerTick;

  const register = useMemo(() => (listener: StatsListener | null) => {
    statsListenerRef.current = listener;
  }, []);

  // A new board (mode, size or reset) starts from the same values with clean counters.
  useEffect(() => {
    valuesRef.current = initial.slice();
    rngRef.current = createRng(7);
    counters.renders = 0;
    counters.writes = 0;
    statsListenerRef.current?.(EMPTY_STATS);
  }, [initial, counters, boardKey]);

  useEffect(() => {
    if (!running)
      return;
    let raf = 0;
    let last = performance.now();
    let sampleStart = last;
    let baseRenders = counters.renders;
    let baseWrites = counters.writes;
    let accumulator = 0;
    let updateAverage: number | null = null;
    let frameAverage: number | null = null;

    const frame = (now: number) => {
      const delta = now - last;
      last = now;
      frameAverage = ema(frameAverage, Math.min(delta, 250));
      accumulator += delta;
      const period = 1000 / rateRef.current;
      let ticks = 0;
      while (accumulator >= period && ticks < MAX_TICKS_PER_FRAME) {
        accumulator -= period;
        ticks += 1;
        const board = boardRef.current;
        if (!board)
          break;
        const updates = makeUpdates(valuesRef.current, cellsRef.current, rngRef.current);
        for (const update of updates)
          valuesRef.current[update.index] = update.value;
        const started = performance.now();
        board.apply(updates);
        updateAverage = ema(updateAverage, performance.now() - started);
      }
      if (accumulator > period * MAX_TICKS_PER_FRAME)
        accumulator = 0;

      const elapsed = now - sampleStart;
      if (elapsed >= SAMPLE_MS) {
        const seconds = elapsed / 1000;
        statsListenerRef.current?.({
          rendersPerSecond: (counters.renders - baseRenders) / seconds,
          writesPerSecond: (counters.writes - baseWrites) / seconds,
          updateMs: updateAverage,
          frameMs: frameAverage,
        });
        baseRenders = counters.renders;
        baseWrites = counters.writes;
        sampleStart = now;
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, counters, boardKey]);

  const boardProps = { size, initial, counters, ref: boardRef };

  const stage = (
    <div ref={stageRef} className="flex flex-col gap-2.5 p-2.5 sm:p-3">
      <StatsBar labels={copy.stats} register={register} />
      <div
        role="img"
        aria-label={copy.boardLabel}
        className="mx-auto w-full max-w-[34rem]"
      >
        {mode === 'state' && <StateBoard key={boardKey} {...boardProps} />}
        {mode === 'memo' && <MemoBoard key={boardKey} {...boardProps} />}
        {mode === 'signals' && <SignalsBoard key={boardKey} {...boardProps} />}
      </div>
      <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
        {copy.note}
        {compact ? ` ${copy.mobileBoard}.` : ''}
      </p>
    </div>
  );

  const controls = (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <LabSegmented
          label={copy.mode}
          value={mode}
          onChange={setMode}
          testIdPrefix="heatmap-mode"
          options={(Object.keys(copy.modes) as HeatmapMode[]).map((value) => ({ value, label: copy.modes[value] }))}
        />
        <LabButton
          variant="primary"
          testId="heatmap-toggle"
          ariaLabel={paused ? common.play : common.pause}
          icon={paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => setUserPaused(!paused)}
        >
          {paused ? common.play : common.pause}
        </LabButton>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <LabRange
          id="heatmap-rate"
          testId="heatmap-rate"
          label={copy.rate}
          value={rate}
          min={1}
          max={20}
          display={`${rate} Hz`}
          onChange={setRate}
        />
        <LabRange
          id="heatmap-cells"
          testId="heatmap-cells"
          label={copy.cells}
          value={cellsPerTick}
          min={1}
          max={48}
          display={String(cellsPerTick)}
          onChange={setCellsPerTick}
        />
      </div>
    </div>
  );

  return (
    <LabFrame
      locale={locale}
      badge={copy.badge}
      title={copy.title}
      hint={copy.hint}
      testId="signals-lab-heatmap"
      reducedMotion={reducedMotion}
      onReset={() => {
        setResetToken((token) => token + 1);
        setMode('state');
        setRate(6);
        setCellsPerTick(8);
        setUserPaused(null);
      }}
      stage={stage}
      controls={controls}
    />
  );
}
