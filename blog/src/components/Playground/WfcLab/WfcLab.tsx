import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { OverlayState, TraceState } from './mapRenderer';
import type { PickerState } from './Panels';
import type { EngineStatus, GridPreset, LabLocale, TilesetId } from './types';
import {
  Dices,
  Download,
  FastForward,
  Pause,
  PinOff,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useDarkMode, useDevicePixelRatio, useElementWidth, useHydrated, useIsMobile, useLabVisibility, useReducedMotion } from './hooks';
import { fill, LAB_COPY } from './i18n';
import { MapRenderer } from './mapRenderer';
import { CandidateList, TilePicker } from './Panels';
import { islandAnchors, TILESET_ORDER, TILESETS } from './tilesets';
import { compileTileset, hashSeed, WfcEngine } from './wfcEngine';
import './wfc-lab.css';

type Props = {
  locale?: LabLocale;
};

const GRID_PRESETS: Record<GridPreset, { cols: number; rows: number }> = {
  s: { cols: 16, rows: 10 },
  m: { cols: 24, rows: 15 },
  l: { cols: 32, rows: 20 },
  xl: { cols: 48, rows: 30 },
};
const GRID_ORDER: readonly GridPreset[] = ['s', 'm', 'l', 'xl'];

/** Outward edge every border cell shows when the frame is on. */
const FRAME_SOCKET: Record<TilesetId, string> = { island: '00', circuit: '0', roads: 'g' };

const DEFAULT_SEED = 'moss';
const MAX_CELL_CSS = 56;
const FADE_MS = 720;

type StatsView = {
  resolved: number;
  total: number;
  steps: number;
  contradictions: number;
  backtracks: number;
  restarts: number;
  elapsedMs: number;
  status: EngineStatus;
  pins: number;
  hash: number;
};

type TraceRecord = {
  cell: number;
  propagated: number[];
  contradiction: boolean;
  startedAt: number;
};

type EngineBundle = {
  engine: WfcEngine;
  tilesetId: TilesetId;
  cols: number;
  rows: number;
  initialStats: StatsView;
  initialNotice: string;
};

function multiplierFor(value: number): number {
  return 4 ** (value / 100);
}

function stepsPerSecond(speed: number): number {
  return 2 * (700 / 2) ** ((speed - 1) / 99);
}

function formatMs(value: number): string {
  if (value < 10)
    return `${value.toFixed(2)} ms`;
  if (value < 100)
    return `${value.toFixed(1)} ms`;
  return `${Math.round(value)} ms`;
}

function layoutHash(engine: WfcEngine): number {
  let hash = 2166136261;
  for (let cell = 0; cell < engine.cellCount; cell += 1)
    hash = Math.imul(hash ^ (engine.tileAt(cell) + 2), 16777619);
  return hash >>> 0;
}

function readStats(engine: WfcEngine): StatsView {
  return {
    resolved: engine.resolvedCount,
    total: engine.cellCount,
    steps: engine.stats.steps,
    contradictions: engine.stats.contradictions,
    backtracks: engine.stats.backtracks,
    restarts: engine.stats.restarts,
    elapsedMs: engine.stats.elapsedMs,
    status: engine.status,
    pins: engine.pins.size,
    hash: layoutHash(engine),
  };
}

export function WfcLab({ locale = 'ko' }: Props) {
  const copy = LAB_COPY[locale];
  const controlId = useId();
  const dark = useDarkMode();
  const reducedMotion = useReducedMotion();
  const hydrated = useHydrated();
  const dpr = useDevicePixelRatio();
  const isMobile = useIsMobile();

  const rootRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const bundleRef = useRef<EngineBundle | null>(null);
  const prevBundleRef = useRef<EngineBundle | null>(null);
  const traceRef = useRef<TraceRecord | null>(null);
  const loopRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const accumulatorRef = useRef(0);
  const statsStampRef = useRef(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const visible = useLabVisibility(rootRef);
  const stageWidth = useElementWidth(stageRef);

  const [tilesetId, setTilesetId] = useState<TilesetId>('island');
  const [seedText, setSeedText] = useState(DEFAULT_SEED);
  const [presetOverride, setPresetOverride] = useState<GridPreset | null>(null);
  const preset: GridPreset = presetOverride ?? (isMobile ? 's' : 'l');
  const [sliders, setSliders] = useState<Record<TilesetId, number[]>>({
    island: [0, 0, 0],
    circuit: [0, 0, 0],
    roads: [0, 0, 0],
  });
  const [useFrame, setUseFrame] = useState(true);
  const [heatmap, setHeatmap] = useState(false);
  const [showTrace, setShowTrace] = useState(true);
  const [speed, setSpeed] = useState(62);
  const [hover, setHover] = useState(-1);
  const [lastCell, setLastCell] = useState(-1);
  const [focusCell, setFocusCell] = useState(0);
  const [focusVisible, setFocusVisible] = useState(false);

  const def = TILESETS[tilesetId];
  const sliderValues = sliders[tilesetId];
  const sliderKey = sliderValues.join(',');
  const compiled = useMemo(() => {
    const multipliers: Record<string, number> = {};
    TILESETS[tilesetId].groups.forEach((group, index) => {
      multipliers[group.id] = multiplierFor(sliderKey.split(',').map(Number)[index] ?? 0);
    });
    return compileTileset(TILESETS[tilesetId], multipliers);
  }, [tilesetId, sliderKey]);

  const grid = GRID_PRESETS[preset];

  // A new engine whenever the tileset, seed, weights, grid or frame change. It is run to the end
  // right away, so the first thing on screen is a finished map.
  const initialBundle = useMemo<EngineBundle | null>(() => {
    if (!hydrated)
      return null;
    const { cols, rows } = GRID_PRESETS[preset];
    const seed = hashSeed(seedText);
    const engine = new WfcEngine(compiled, {
      cols,
      rows,
      seed,
      frame: useFrame ? FRAME_SOCKET[tilesetId] : null,
      anchors: tilesetId === 'island'
        ? islandAnchors(cols, rows, seed, (specId) => compiled.tiles.findIndex((tile) => tile.specId === specId))
        : undefined,
    });
    engine.runToEnd();
    return {
      engine,
      tilesetId,
      cols,
      rows,
      initialStats: readStats(engine),
      initialNotice: engine.status === 'failed' ? copy.statusFailed : '',
    };
  }, [hydrated, compiled, preset, seedText, useFrame, tilesetId, copy.statusFailed]);

  const [playingState, setPlayingState] = useState<{ bundle: EngineBundle | null; value: boolean }>({ bundle: null, value: false });
  const playing = playingState.bundle === initialBundle ? playingState.value : false;
  const setPlaying = useCallback((value: boolean) => {
    setPlayingState({ bundle: bundleRef.current, value });
  }, []);

  const [statsState, setStatsState] = useState<{ bundle: EngineBundle | null; value: StatsView } | null>(null);
  const stats = statsState && statsState.bundle === initialBundle ? statsState.value : (initialBundle?.initialStats ?? null);

  const [pickerState, setPickerState] = useState<{ bundle: EngineBundle | null; value: PickerState | null }>({ bundle: null, value: null });
  const picker = pickerState.bundle === initialBundle ? pickerState.value : null;
  const setPicker = useCallback((value: PickerState | null) => {
    setPickerState({ bundle: bundleRef.current, value });
  }, []);

  const [noticeState, setNoticeState] = useState<{ bundle: EngineBundle | null; value: string } | null>(null);
  const notice = noticeState && noticeState.bundle === initialBundle ? noticeState.value : (initialBundle?.initialNotice ?? '');
  const setNotice = useCallback((value: string) => {
    setNoticeState({ bundle: bundleRef.current, value });
  }, []);

  // Everything the animation loop reads lives in refs, so it never closes over stale state.
  const uiRef = useRef({
    playing,
    speed,
    visible,
    heatmap,
    showTrace,
    hover,
    focusCell,
    focusVisible,
    reducedMotion,
    pickerCell: picker ? picker.cell : -1,
  });
  uiRef.current = {
    playing,
    speed,
    visible,
    heatmap,
    showTrace,
    hover,
    focusCell,
    focusVisible,
    reducedMotion,
    pickerCell: picker ? picker.cell : -1,
  };

  /* ------------------------------- rendering ------------------------------- */

  const traceState = useCallback((): TraceState | null => {
    const trace = traceRef.current;
    if (!trace || !uiRef.current.showTrace)
      return null;
    const age = performance.now() - trace.startedAt;
    const strength = uiRef.current.reducedMotion ? 1 : Math.max(0, 1 - age / FADE_MS);
    return { cell: trace.cell, propagated: trace.propagated, contradiction: trace.contradiction, strength };
  }, []);

  const redrawOverlay = useCallback(() => {
    const bundle = bundleRef.current;
    const renderer = rendererRef.current;
    if (!bundle || !renderer)
      return;
    const ui = uiRef.current;
    const state: OverlayState = {
      heatmap: ui.heatmap,
      trace: traceState(),
      hover: ui.hover,
      focus: ui.focusVisible ? ui.focusCell : -1,
      selected: ui.pickerCell,
    };
    renderer.drawOverlay(bundle.engine, state);
  }, [traceState]);

  const publishStats = useCallback((force = false) => {
    const bundle = bundleRef.current;
    if (!bundle)
      return;
    const now = performance.now();
    if (!force && now - statsStampRef.current < 90)
      return;
    statsStampRef.current = now;
    setStatsState({ bundle, value: readStats(bundle.engine) });
  }, []);

  const flushDirty = useCallback(() => {
    const bundle = bundleRef.current;
    const renderer = rendererRef.current;
    if (!bundle || !renderer)
      return;
    for (const cell of bundle.engine.drainDirty())
      renderer.drawCell(bundle.engine, cell);
  }, []);

  const recordTrace = useCallback((cell: number, propagated: number[], contradiction: boolean) => {
    traceRef.current = { cell, propagated, contradiction, startedAt: performance.now() };
  }, []);

  const frame = useCallback((time: number) => {
    loopRef.current = null;
    const bundle = bundleRef.current;
    const ui = uiRef.current;
    if (!bundle || !ui.visible)
      return;
    const { engine } = bundle;
    let again = false;

    if (ui.playing && engine.status === 'running') {
      const delta = lastFrameRef.current === 0 ? 16 : Math.min(100, time - lastFrameRef.current);
      accumulatorRef.current += (delta / 1000) * stepsPerSecond(ui.speed);
      const count = Math.floor(accumulatorRef.current);
      accumulatorRef.current -= count;
      const touched = new Set<number>();
      let focusCell = -1;
      let contradiction = false;
      for (let i = 0; i < count && engine.status === 'running'; i += 1) {
        const event = engine.step();
        if (event.kind === 'done')
          break;
        focusCell = event.cell;
        contradiction = contradiction || event.contradiction;
        for (const cell of event.propagated)
          touched.add(cell);
      }
      if (focusCell >= 0 || count > 0) {
        flushDirty();
        if (focusCell >= 0)
          recordTrace(focusCell, [...touched], contradiction);
      }
      if (engine.status !== 'running') {
        setPlaying(false);
        publishStats(true);
      }
      else {
        publishStats();
        again = true;
      }
    }
    lastFrameRef.current = time;

    const trace = traceRef.current;
    if (trace && ui.showTrace && !ui.reducedMotion && performance.now() - trace.startedAt < FADE_MS)
      again = true;

    redrawOverlay();
    if (again)
      loopRef.current = requestAnimationFrame(frame);
  }, [flushDirty, publishStats, recordTrace, redrawOverlay, setPlaying]);

  const kick = useCallback(() => {
    if (loopRef.current === null) {
      lastFrameRef.current = 0;
      loopRef.current = requestAnimationFrame(frame);
    }
  }, [frame]);

  /* ------------------------------- lifecycle ------------------------------- */

  useEffect(() => {
    return () => {
      if (loopRef.current !== null)
        cancelAnimationFrame(loopRef.current);
    };
  }, []);

  const cellDev = initialBundle && stageWidth > 0
    ? Math.max(6, Math.floor((Math.min(stageWidth, MAX_CELL_CSS * initialBundle.cols) * dpr) / initialBundle.cols))
    : 0;
  const canvasCssWidth = initialBundle && cellDev > 0 ? (initialBundle.cols * cellDev) / dpr : undefined;

  useEffect(() => {
    bundleRef.current = initialBundle;
    if (prevBundleRef.current !== initialBundle) {
      prevBundleRef.current = initialBundle;
      traceRef.current = null;
      accumulatorRef.current = 0;
    }
    const base = baseRef.current;
    const overlay = overlayRef.current;
    if (!initialBundle || !base || !overlay || cellDev <= 0)
      return;
    if (!rendererRef.current)
      rendererRef.current = new MapRenderer(base, overlay);
    const { engine } = initialBundle;
    rendererRef.current.configure(
      initialBundle.tilesetId,
      engine.tileset,
      { cols: engine.cols, rows: engine.rows, cell: cellDev, dpr, dark },
      engine.seed,
    );
    rendererRef.current.drawAll(engine);
    engine.drainDirty();
    redrawOverlay();
  }, [initialBundle, cellDev, dpr, dark, redrawOverlay]);

  useEffect(() => {
    redrawOverlay();
  }, [heatmap, showTrace, hover, focusCell, focusVisible, picker, redrawOverlay]);

  useEffect(() => {
    if (playing && visible)
      kick();
  }, [playing, visible, kick]);

  /* -------------------------------- actions -------------------------------- */

  const showStep = useCallback((event: { cell: number; propagated: number[]; contradiction: boolean }) => {
    flushDirty();
    recordTrace(event.cell, event.propagated, event.contradiction);
    publishStats(true);
    kick();
  }, [flushDirty, kick, publishStats, recordTrace]);

  function handleStep() {
    const bundle = bundleRef.current;
    if (!bundle || bundle.engine.status !== 'running')
      return;
    setPlaying(false);
    setNotice('');
    const event = bundle.engine.step();
    if (event.kind === 'collapse' || event.kind === 'restart')
      showStep(event);
    else
      publishStats(true);
  }

  function handleComplete() {
    const bundle = bundleRef.current;
    const renderer = rendererRef.current;
    if (!bundle || !renderer)
      return;
    setPlaying(false);
    if (bundle.engine.status === 'running')
      bundle.engine.runToEnd();
    traceRef.current = null;
    renderer.drawAll(bundle.engine);
    bundle.engine.drainDirty();
    setNotice(bundle.engine.status === 'failed' ? copy.statusFailed : '');
    publishStats(true);
    redrawOverlay();
  }

  const restart = useCallback(() => {
    const bundle = bundleRef.current;
    const renderer = rendererRef.current;
    if (!bundle || !renderer)
      return;
    bundle.engine.reset();
    traceRef.current = null;
    renderer.drawAll(bundle.engine);
    bundle.engine.drainDirty();
    accumulatorRef.current = 0;
    setNotice('');
    setPicker(null);
    publishStats(true);
    redrawOverlay();
  }, [publishStats, redrawOverlay, setNotice, setPicker]);

  function handleRestart() {
    setPlaying(false);
    restart();
  }

  function handlePlay() {
    const bundle = bundleRef.current;
    if (!bundle)
      return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (bundle.engine.status !== 'running')
      restart();
    setNotice('');
    setPlaying(true);
  }

  function handleRandomSeed() {
    setSeedText(Math.random().toString(36).slice(2, 8));
  }

  function setSlider(index: number, value: number) {
    setSliders((previous) => ({
      ...previous,
      [tilesetId]: previous[tilesetId].map((current, position) => (position === index ? value : current)),
    }));
  }

  function handleExport() {
    const base = baseRef.current;
    if (!base)
      return;
    const safeSeed = seedText.replace(/[^\w-]+/g, '') || 'seed';
    const filename = `wfc-${tilesetId}-${safeSeed}-${base.width / (rendererRef.current?.cellSize ?? 1)}x${base.height / (rendererRef.current?.cellSize ?? 1)}.png`;
    const download = (href: string, revoke?: () => void) => {
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      revoke?.();
    };
    base.toBlob((blob) => {
      if (!blob) {
        download(base.toDataURL('image/png'));
        return;
      }
      const url = URL.createObjectURL(blob);
      download(url, () => window.setTimeout(() => URL.revokeObjectURL(url), 1000));
    }, 'image/png');
  }

  /* ----------------------------- cell interaction ----------------------------- */

  function cellFromPointer(event: { clientX: number; clientY: number }): number {
    const overlay = overlayRef.current;
    const bundle = bundleRef.current;
    if (!overlay || !bundle)
      return -1;
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return -1;
    const { cols, rows } = bundle.engine;
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * cols);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * rows);
    if (x < 0 || y < 0 || x >= cols || y >= rows)
      return -1;
    return y * cols + x;
  }

  const closePicker = useCallback(() => setPicker(null), [setPicker]);

  const returnFocus = useCallback(() => {
    overlayRef.current?.focus({ preventScroll: true });
  }, []);

  function openPicker(cell: number) {
    const bundle = bundleRef.current;
    const stage = stageRef.current;
    const overlay = overlayRef.current;
    if (!bundle || !stage || !overlay)
      return;
    const { engine } = bundle;
    const stageRect = stage.getBoundingClientRect();
    const rect = overlay.getBoundingClientRect();
    const cellWidth = rect.width / engine.cols;
    const cellHeight = rect.height / engine.rows;
    const col = cell % engine.cols;
    const row = Math.floor(cell / engine.cols);
    const top = rect.top - stageRect.top + row * cellHeight;
    const x = rect.left - stageRect.left + (col + 0.5) * cellWidth;
    setPicker({
      cell,
      x,
      top,
      bottom: top + cellHeight,
      above: top + cellHeight / 2 > stageRect.height / 2,
      candidates: new Set(engine.candidates(cell)),
      current: engine.tileAt(cell),
      pinned: engine.pins.get(cell) ?? -1,
    });
    setLastCell(cell);
    setFocusCell(cell);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === 'touch')
      return;
    const cell = cellFromPointer(event);
    setHover((previous) => (previous === cell ? previous : cell));
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    setFocusVisible(false);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8)
      return;
    if (event.pointerType === 'mouse' && event.button !== 0)
      return;
    const cell = cellFromPointer(event);
    if (cell < 0)
      return;
    if (picker && picker.cell === cell)
      setPicker(null);
    else
      openPicker(cell);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLCanvasElement>) {
    const bundle = bundleRef.current;
    if (!bundle)
      return;
    const { cols, rows } = bundle.engine;
    const col = focusCell % cols;
    const row = Math.floor(focusCell / cols);
    let next = -1;
    switch (event.key) {
      case 'ArrowLeft':
        next = row * cols + Math.max(0, col - 1);
        break;
      case 'ArrowRight':
        next = row * cols + Math.min(cols - 1, col + 1);
        break;
      case 'ArrowUp':
        next = Math.max(0, row - 1) * cols + col;
        break;
      case 'ArrowDown':
        next = Math.min(rows - 1, row + 1) * cols + col;
        break;
      case 'Home':
        next = row * cols;
        break;
      case 'End':
        next = row * cols + cols - 1;
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        setFocusVisible(true);
        openPicker(focusCell);
        return;
      case 'Backspace':
      case 'Delete':
        if (bundle.engine.isPinned(focusCell)) {
          event.preventDefault();
          handleUnpin(focusCell);
        }
        return;
      case 'Escape':
        if (picker) {
          event.preventDefault();
          setPicker(null);
        }
        return;
      default:
        return;
    }
    event.preventDefault();
    setFocusVisible(true);
    setFocusCell(next);
    setLastCell(next);
  }

  function applyRepair(cell: number, ok: boolean, changed: number[]) {
    if (!ok) {
      setNotice(copy.pinConflict);
      return;
    }
    const around = changed.filter((other) => other !== cell);
    setNotice(around.length > 0 ? fill(copy.pinRepaired, { n: around.length }) : '');
    showStep({ cell, propagated: around, contradiction: false });
  }

  function handlePick(tile: number) {
    const bundle = bundleRef.current;
    if (!bundle || !picker)
      return;
    const { cell } = picker;
    const result = bundle.engine.pin(cell, tile);
    applyRepair(cell, result.ok, result.changed);
    setPicker(null);
    returnFocus();
  }

  function handleUnpin(cell: number) {
    const bundle = bundleRef.current;
    if (!bundle)
      return;
    const result = bundle.engine.unpin(cell);
    applyRepair(cell, result.ok, result.changed);
    setPicker(null);
  }

  function handleClearPins() {
    const bundle = bundleRef.current;
    if (!bundle)
      return;
    const result = bundle.engine.clearPins();
    applyRepair(-1, result.ok, result.changed);
    setPicker(null);
  }

  /* --------------------------------- derived --------------------------------- */

  const engine = initialBundle?.engine ?? null;
  const inspectCell = hover >= 0 ? hover : picker ? picker.cell : lastCell;
  const inspected = useMemo(() => {
    if (!engine || inspectCell < 0 || inspectCell >= engine.cellCount || !stats)
      return null;
    const cands = engine.candidates(inspectCell)
      .map((tile) => ({ tile, probability: engine.candidateProbability(inspectCell, tile) }))
      .sort((a, b) => b.probability - a.probability);
    return { cell: inspectCell, col: inspectCell % engine.cols, row: Math.floor(inspectCell / engine.cols), candidates: cands, pinned: engine.isPinned(inspectCell) };
    // `stats` changes whenever the engine state does, which is what keeps this list current.
  }, [engine, inspectCell, stats]);

  const progress = stats ? Math.round((stats.resolved / stats.total) * 100) : 0;
  const status = stats?.status ?? 'running';
  const statusText = status === 'done' ? copy.statusDone : status === 'failed' ? copy.statusFailed : copy.statusRunning;
  const stageHeight = stageRef.current?.getBoundingClientRect().height ?? 0;
  const liveText = focusVisible && engine && focusCell < engine.cellCount
    ? `${copy.cell} (${(focusCell % engine.cols) + 1}, ${Math.floor(focusCell / engine.cols) + 1}) ${engine.candidateCount(focusCell)} ${copy.candidates}`
    : '';

  const segment = (active: boolean) => cn(
    'wfc-btn inline-flex min-h-[38px] items-center justify-center rounded-md border px-2.5 text-[0.8125rem] font-medium sm:h-8 sm:min-h-0',
    active
      ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
      : 'border-border bg-background text-foreground hover:bg-muted',
  );
  const action = cn('wfc-btn inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[0.8125rem] font-medium text-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-45 sm:h-8 sm:min-h-0');
  const primary = cn('wfc-btn inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-emerald-600 bg-emerald-600 px-3 text-[0.8125rem] font-medium text-white hover:bg-emerald-700 disabled:pointer-events-none disabled:opacity-45 dark:border-emerald-500 dark:bg-emerald-600 sm:h-8 sm:min-h-0');

  const statItems = [
    { id: 'progress', label: copy.progress, value: `${progress}%` },
    { id: 'steps', label: copy.steps, value: stats ? String(stats.steps) : '–' },
    { id: 'contradictions', label: copy.contradictions, value: stats ? String(stats.contradictions) : '–' },
    { id: 'backtracks', label: copy.backtracks, value: stats ? String(stats.backtracks) : '–' },
    { id: 'restarts', label: copy.restarts, value: stats ? String(stats.restarts) : '–' },
    { id: 'time', label: copy.time, value: stats ? formatMs(stats.elapsedMs) : '–' },
  ];

  return (
    <section
      ref={rootRef}
      className="wfc-lab my-4 overflow-hidden rounded-lg border border-border bg-card text-foreground"
      aria-label={copy.title}
      data-testid="wfc-lab"
      data-status={status}
      data-pins={stats?.pins ?? 0}
      data-hash={stats?.hash ?? 0}
      data-tileset={tilesetId}
      data-seed={seedText}
      data-cols={initialBundle?.cols ?? grid.cols}
      data-rows={initialBundle?.rows ?? grid.rows}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-muted/30 px-3 py-2">
        <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={copy.tileset}>
          {TILESET_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              data-testid={`wfc-tileset-${id}`}
              aria-pressed={tilesetId === id}
              onClick={() => setTilesetId(id)}
              className={segment(tilesetId === id)}
            >
              {TILESETS[id].name[locale]}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1.5">
          <label htmlFor={`${controlId}-seed`} className="text-[0.75rem] text-muted-foreground">{copy.seed}</label>
          <input
            id={`${controlId}-seed`}
            data-testid="wfc-seed"
            type="text"
            value={seedText}
            maxLength={24}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setSeedText(event.target.value)}
            className="wfc-input h-9 w-28 rounded-md border border-border bg-background px-2 text-base text-foreground sm:h-8 sm:w-32 sm:text-[0.8125rem]"
          />
          <button
            type="button"
            data-testid="wfc-seed-random"
            onClick={handleRandomSeed}
            aria-label={copy.randomSeed}
            title={copy.randomSeed}
            className={cn(action, 'w-9 px-0 sm:w-8')}
          >
            <Dices className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={copy.grid}>
          {GRID_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              data-testid={`wfc-grid-${id}`}
              aria-pressed={preset === id}
              aria-label={`${copy.grid} ${GRID_PRESETS[id].cols}×${GRID_PRESETS[id].rows}`}
              title={`${GRID_PRESETS[id].cols}×${GRID_PRESETS[id].rows}`}
              onClick={() => setPresetOverride(id)}
              className={cn(segment(preset === id), 'min-w-9 uppercase')}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_15.5rem]">
        {/* Map column */}
        <div className="min-w-0 p-3">
          <div
            ref={stageRef}
            className="wfc-stage relative w-full rounded-md bg-muted/40"
            data-testid="wfc-stage"
          >
            <div
              className="wfc-canvas-box relative mx-auto"
              style={{
                width: canvasCssWidth ?? '100%',
                aspectRatio: `${initialBundle?.cols ?? grid.cols} / ${initialBundle?.rows ?? grid.rows}`,
              }}
            >
              <canvas
                ref={baseRef}
                data-testid="wfc-canvas"
                aria-hidden="true"
                className="wfc-canvas absolute inset-0 size-full"
              />
              <canvas
                ref={overlayRef}
                data-testid="wfc-overlay"
                data-wfc-map=""
                tabIndex={0}
                role="application"
                aria-label={`${copy.mapLabel}. ${copy.keyboardHint}`}
                className="wfc-canvas wfc-overlay absolute inset-0 size-full"
                onPointerMove={handlePointerMove}
                onPointerLeave={() => setHover(-1)}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  pointerStartRef.current = null;
                }}
                onKeyDown={handleKeyDown}
                onBlur={() => setFocusVisible(false)}
              />
            </div>

            {picker && initialBundle && (
              <TilePicker
                copy={copy}
                locale={locale}
                tilesetId={initialBundle.tilesetId}
                tileset={engine?.tileset ?? compiled}
                state={picker}
                col={picker.cell % initialBundle.cols}
                row={Math.floor(picker.cell / initialBundle.cols)}
                stageWidth={stageWidth}
                stageHeight={stageHeight}
                returnFocus={returnFocus}
                onPick={handlePick}
                onUnpin={() => handleUnpin(picker.cell)}
                onClose={closePicker}
              />
            )}
          </div>
          <div className="sr-only" aria-live="polite">{liveText}</div>

          {/* Playback */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="wfc-step"
              onClick={handleStep}
              disabled={status !== 'running'}
              className={action}
            >
              <StepForward className="size-4" aria-hidden="true" />
              <span>{copy.step}</span>
            </button>
            <button
              type="button"
              data-testid="wfc-play"
              aria-pressed={playing}
              onClick={handlePlay}
              className={primary}
            >
              {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              <span>{playing ? copy.pause : copy.play}</span>
            </button>
            <button
              type="button"
              data-testid="wfc-complete"
              onClick={handleComplete}
              disabled={status !== 'running'}
              className={action}
            >
              <FastForward className="size-4" aria-hidden="true" />
              <span>{copy.complete}</span>
            </button>
            <button type="button" data-testid="wfc-restart" onClick={handleRestart} className={action}>
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>{copy.restart}</span>
            </button>

            <label className="inline-flex items-center gap-2 text-[0.75rem] text-muted-foreground" htmlFor={`${controlId}-speed`}>
              <span>{copy.speed}</span>
              <input
                id={`${controlId}-speed`}
                data-testid="wfc-speed"
                type="range"
                min={1}
                max={100}
                step={1}
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
                className="wfc-range w-24 sm:w-28"
              />
            </label>

            <button type="button" data-testid="wfc-export" onClick={handleExport} className={cn(action, 'sm:ml-auto')}>
              <Download className="size-4" aria-hidden="true" />
              <span>{copy.savePng}</span>
            </button>
          </div>

          {/* Stats */}
          <dl className="wfc-stats mt-3 grid grid-cols-3 overflow-hidden rounded-md border border-border bg-border sm:grid-cols-6" style={{ gap: '1px' }}>
            {statItems.map((item) => (
              <div key={item.id} className="bg-card px-2.5 py-1.5">
                <dt className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">{item.label}</dt>
                <dd className="text-[0.9375rem] font-semibold tabular-nums" data-testid={`wfc-stat-${item.id}`}>{item.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-2 min-h-5 text-[0.8125rem] text-muted-foreground" role="status" data-testid="wfc-status">
            <span className={cn(status === 'failed' && 'text-destructive')}>{statusText}</span>
            {notice && status !== 'failed' ? ` · ${notice}` : ''}
          </div>

          {/* Inspector */}
          <div className="mt-2 min-h-[4.75rem] rounded-md border border-border bg-background px-2.5 py-2" data-testid="wfc-inspector" aria-label={copy.inspector}>
            {inspected
              ? (
                  <CandidateList
                    copy={copy}
                    locale={locale}
                    tilesetId={initialBundle?.tilesetId ?? tilesetId}
                    tileset={engine?.tileset ?? compiled}
                    col={inspected.col}
                    row={inspected.row}
                    candidates={inspected.candidates}
                    total={compiled.tiles.length}
                    pinned={inspected.pinned}
                  />
                )
              : <div className="text-[0.8125rem] text-muted-foreground">{copy.inspectorEmpty}</div>}
          </div>
        </div>

        {/* Side panel */}
        <aside className="min-w-0 space-y-4 border-t border-border p-3 lg:border-l lg:border-t-0">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[0.8125rem] font-semibold">{copy.weights}</span>
              <button
                type="button"
                data-testid="wfc-weights-reset"
                onClick={() => setSliders((previous) => ({ ...previous, [tilesetId]: [0, 0, 0] }))}
                disabled={sliderValues.every((value) => value === 0)}
                className="wfc-btn rounded-md px-1.5 py-0.5 text-[0.75rem] text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                {copy.resetWeights}
              </button>
            </div>
            <div className="space-y-2">
              {def.groups.map((group, index) => (
                <div key={group.id}>
                  <div className="flex items-center justify-between text-[0.75rem]">
                    <label htmlFor={`${controlId}-w${index}`} className="text-muted-foreground">{group.name[locale]}</label>
                    <span className="tabular-nums text-muted-foreground" data-testid={`wfc-weight-value-${index}`}>{`×${multiplierFor(sliderValues[index]).toFixed(1)}`}</span>
                  </div>
                  <input
                    id={`${controlId}-w${index}`}
                    data-testid={`wfc-weight-${index}`}
                    type="range"
                    min={-100}
                    max={100}
                    step={5}
                    value={sliderValues[index]}
                    onChange={(event) => setSlider(index, Number(event.target.value))}
                    className="wfc-range w-full"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[0.8125rem] font-semibold">{copy.overlays}</div>
            <div className="space-y-1">
              {[
                { id: 'heatmap', label: copy.heatmap, checked: heatmap, set: setHeatmap },
                { id: 'trace', label: copy.trace, checked: showTrace, set: setShowTrace },
                { id: 'frame', label: copy.frame, checked: useFrame, set: setUseFrame },
              ].map((toggle) => (
                <label
                  key={toggle.id}
                  htmlFor={`${controlId}-${toggle.id}`}
                  className="wfc-toggle flex min-h-8 cursor-pointer items-center gap-2 text-[0.8125rem]"
                >
                  <input
                    id={`${controlId}-${toggle.id}`}
                    data-testid={`wfc-${toggle.id}`}
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(event) => toggle.set(event.target.checked)}
                    className="wfc-check"
                  />
                  <span>{toggle.label}</span>
                </label>
              ))}
            </div>
            {heatmap && (
              <div className="mt-1.5" aria-hidden="true">
                <div className="wfc-heat-bar h-2 rounded-full" />
                <div className="mt-0.5 flex justify-between text-[0.6875rem] text-muted-foreground">
                  <span>{copy.entropyLow}</span>
                  <span>{copy.entropyHigh}</span>
                </div>
              </div>
            )}
          </div>

          {stats && stats.pins > 0 && (
            <button type="button" data-testid="wfc-clear-pins" onClick={handleClearPins} className={cn(action, 'w-full')}>
              <PinOff className="size-4" aria-hidden="true" />
              <span>{fill(copy.clearPins, { n: stats.pins })}</span>
            </button>
          )}
        </aside>
      </div>
    </section>
  );
}

export default WfcLab;
