import type { InpRating } from './types';
import { classifyInp } from './types';

export type TaskKind = 'click' | 'long-task' | 'timeout' | 'microtask' | 'raf' | 'paint';

export type EventLoopPresetId = 'long-task-delay' | 'microtask-starvation' | 'balanced-frame';

export interface QueuedTask {
  readonly id: string;
  readonly kind: TaskKind;
  readonly label: string;
  readonly durationMs: number;
  readonly queuedAtMs: number;
  /** Number of chained follow-up microtasks spawned when this task completes (used for starvation demo). */
  readonly spawnsMicrotasks?: number;
  readonly spawnedMicroDurationMs?: number;
  readonly marksPaintDirty?: boolean;
}

export interface TimelineSlice {
  readonly id: string;
  readonly kind: TaskKind;
  readonly label: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
}

export interface InpMeasurement {
  readonly queuedAtMs: number;
  readonly processingStartMs: number | null;
  readonly processingEndMs: number | null;
  readonly paintEndMs: number | null;
  readonly inputDelayMs: number;
  readonly processingDurationMs: number;
  readonly presentationDelayMs: number;
  readonly totalMs: number;
  readonly rating: InpRating;
  readonly complete: boolean;
}

export interface EventLoopState {
  readonly stepCount: number;
  readonly clockMs: number;
  readonly activeTask: TimelineSlice | null;
  readonly macroQueue: readonly QueuedTask[];
  readonly microQueue: readonly QueuedTask[];
  readonly rafQueue: readonly QueuedTask[];
  readonly pendingPaint: boolean;
  readonly paintDurationMs: number;
  readonly timeline: readonly TimelineSlice[];
  readonly inp: InpMeasurement | null;
  readonly starvationCount: number;
  readonly lastEvent: 'idle' | 'macrotask' | 'microtask' | 'microtask-chain' | 'raf' | 'paint';
  readonly nextSeq: number;
}

const DEFAULT_PAINT_MS = 10;

function recomputeInp(
  prev: InpMeasurement | null,
  patch: Partial<Pick<InpMeasurement, 'processingStartMs' | 'processingEndMs' | 'paintEndMs'>>,
): InpMeasurement | null {
  if (!prev)
    return null;

  const processingStartMs = patch.processingStartMs !== undefined ? patch.processingStartMs : prev.processingStartMs;
  const processingEndMs = patch.processingEndMs !== undefined ? patch.processingEndMs : prev.processingEndMs;
  const paintEndMs = patch.paintEndMs !== undefined ? patch.paintEndMs : prev.paintEndMs;

  const inputDelayMs = processingStartMs !== null ? Math.max(0, processingStartMs - prev.queuedAtMs) : 0;
  const processingDurationMs
    = processingStartMs !== null && processingEndMs !== null
      ? Math.max(0, processingEndMs - processingStartMs)
      : 0;
  const presentationDelayMs
    = processingEndMs !== null && paintEndMs !== null
      ? Math.max(0, paintEndMs - processingEndMs)
      : 0;
  const totalMs = inputDelayMs + processingDurationMs + presentationDelayMs;

  return {
    queuedAtMs: prev.queuedAtMs,
    processingStartMs,
    processingEndMs,
    paintEndMs,
    inputDelayMs,
    processingDurationMs,
    presentationDelayMs,
    totalMs,
    rating: classifyInp(totalMs),
    complete: paintEndMs !== null,
  };
}

export function createEmptyLoopState(): EventLoopState {
  return {
    stepCount: 0,
    clockMs: 0,
    activeTask: null,
    macroQueue: [],
    microQueue: [],
    rafQueue: [],
    pendingPaint: false,
    paintDurationMs: DEFAULT_PAINT_MS,
    timeline: [],
    inp: null,
    starvationCount: 0,
    lastEvent: 'idle',
    nextSeq: 1,
  };
}

export function enqueueTask(
  state: EventLoopState,
  kind: Exclude<TaskKind, 'paint'>,
  options?: {
    durationMs?: number;
    label?: string;
    spawnsMicrotasks?: number;
    spawnedMicroDurationMs?: number;
    marksPaintDirty?: boolean;
  },
): EventLoopState {
  const seq = state.nextSeq;
  const id = `${kind}-${seq}`;

  if (kind === 'microtask') {
    const task: QueuedTask = {
      id,
      kind,
      label: options?.label ?? `Promise.then #${seq}`,
      durationMs: options?.durationMs ?? 18,
      queuedAtMs: state.clockMs,
      spawnsMicrotasks: options?.spawnsMicrotasks,
      spawnedMicroDurationMs: options?.spawnedMicroDurationMs,
    };
    return {
      ...state,
      microQueue: [...state.microQueue, task],
      nextSeq: seq + 1,
    };
  }

  if (kind === 'raf') {
    const task: QueuedTask = {
      id,
      kind,
      label: options?.label ?? `rAF #${seq}`,
      durationMs: options?.durationMs ?? 8,
      queuedAtMs: state.clockMs,
      marksPaintDirty: true,
    };
    return {
      ...state,
      rafQueue: [...state.rafQueue, task],
      pendingPaint: true,
      nextSeq: seq + 1,
    };
  }

  const defaultDurations: Record<'click' | 'long-task' | 'timeout', number> = {
    'click': 24,
    'long-task': 80,
    'timeout': 16,
  };
  const defaultLabels: Record<'click' | 'long-task' | 'timeout', string> = {
    'click': `click (INP) #${seq}`,
    'long-task': `Long Task #${seq}`,
    'timeout': `setTimeout #${seq}`,
  };

  const task: QueuedTask = {
    id,
    kind,
    label: options?.label ?? defaultLabels[kind],
    durationMs: options?.durationMs ?? defaultDurations[kind],
    queuedAtMs: state.clockMs,
    spawnsMicrotasks: options?.spawnsMicrotasks,
    spawnedMicroDurationMs: options?.spawnedMicroDurationMs,
    marksPaintDirty: options?.marksPaintDirty ?? (kind === 'click'),
  };

  const shouldStartInp = kind === 'click' && (!state.inp || state.inp.complete);
  const nextInp: InpMeasurement | null = shouldStartInp
    ? {
        queuedAtMs: state.clockMs,
        processingStartMs: null,
        processingEndMs: null,
        paintEndMs: null,
        inputDelayMs: 0,
        processingDurationMs: 0,
        presentationDelayMs: 0,
        totalMs: 0,
        rating: 'good',
        complete: false,
      }
    : state.inp;

  return {
    ...state,
    macroQueue: [...state.macroQueue, task],
    inp: nextInp,
    nextSeq: seq + 1,
  };
}

export function createPresetLoopState(preset: EventLoopPresetId): EventLoopState {
  let state = createEmptyLoopState();

  if (preset === 'long-task-delay') {
    state = enqueueTask(state, 'long-task', { label: 'Long Task (80ms)', durationMs: 80 });
    state = enqueueTask(state, 'click', {
      label: 'click handler',
      durationMs: 28,
      spawnsMicrotasks: 1,
      spawnedMicroDurationMs: 12,
      marksPaintDirty: true,
    });
    state = enqueueTask(state, 'timeout', { label: 'setTimeout(0)', durationMs: 16 });
    state = enqueueTask(state, 'raf', { label: 'rAF layout', durationMs: 10 });
    return { ...state, paintDurationMs: 12 };
  }

  if (preset === 'microtask-starvation') {
    state = enqueueTask(state, 'click', {
      label: 'click (spawns Promise chain)',
      durationMs: 18,
      spawnsMicrotasks: 1,
      spawnedMicroDurationMs: 36,
      marksPaintDirty: true,
    });
    // Replace the click task so its first spawned microtask recursively chains 5 more microtasks.
    const [clickTask] = state.macroQueue;
    const recursiveClick: QueuedTask = {
      ...clickTask,
      spawnsMicrotasks: 6,
      spawnedMicroDurationMs: 36,
    };
    state = {
      ...state,
      macroQueue: [recursiveClick],
    };
    state = enqueueTask(state, 'timeout', { label: 'setTimeout (blocked)', durationMs: 14 });
    state = enqueueTask(state, 'raf', { label: 'rAF (waits for drain)', durationMs: 8 });
    return { ...state, paintDurationMs: 12 };
  }

  // balanced-frame
  state = enqueueTask(state, 'click', {
    label: 'click handler',
    durationMs: 12,
    marksPaintDirty: true,
  });
  state = enqueueTask(state, 'raf', { label: 'rAF update', durationMs: 4 });
  return { ...state, paintDurationMs: 6 };
}

export function hasPendingWork(state: EventLoopState): boolean {
  return (
    state.microQueue.length > 0
    || state.macroQueue.length > 0
    || state.rafQueue.length > 0
    || state.pendingPaint
  );
}

/**
 * Advances the browser main thread by one discrete event-loop turn:
 * 1. Drain microtask queue completely before any rAF, paint, or next macrotask.
 *    If a microtask carries remaining chain depth (`spawnsMicrotasks > 1`), it enqueues
 *    the next chained microtask immediately, modeling microtask starvation.
 * 2. If a click/DOM mutation marked paint dirty and microtasks are empty,
 *    run queued rAF callbacks first, then commit Style/Layout/Paint to finish the frame.
 * 3. Otherwise pop the next macrotask from the macrotask queue.
 */
export function stepEventLoop(state: EventLoopState): EventLoopState {
  if (!hasPendingWork(state)) {
    return {
      ...state,
      activeTask: null,
      lastEvent: 'idle',
    };
  }

  // 1. Always drain microtask queue before rendering or the next macrotask
  if (state.microQueue.length > 0) {
    const [task, ...restMicro] = state.microQueue;
    const startMs = state.clockMs;
    const endMs = startMs + task.durationMs;
    const slice: TimelineSlice = {
      id: task.id,
      kind: 'microtask',
      label: task.label,
      startMs,
      endMs,
      durationMs: task.durationMs,
    };

    const nextMicro = [...restMicro];
    let nextSeq = state.nextSeq;
    let starvationCount = state.starvationCount;
    let lastEvent: EventLoopState['lastEvent'] = 'microtask';

    if (task.spawnsMicrotasks && task.spawnsMicrotasks > 1) {
      const remaining = task.spawnsMicrotasks - 1;
      const chainIndex = nextSeq;
      nextMicro.push({
        id: `microtask-chain-${chainIndex}`,
        kind: 'microtask',
        label: `Promise.then chain (${remaining} left)`,
        durationMs: task.spawnedMicroDurationMs ?? task.durationMs,
        queuedAtMs: endMs,
        spawnsMicrotasks: remaining,
        spawnedMicroDurationMs: task.spawnedMicroDurationMs ?? task.durationMs,
      });
      nextSeq += 1;
      starvationCount += 1;
      lastEvent = 'microtask-chain';
    }

    return {
      ...state,
      stepCount: state.stepCount + 1,
      clockMs: endMs,
      activeTask: slice,
      microQueue: nextMicro,
      timeline: [...state.timeline, slice],
      starvationCount,
      lastEvent,
      nextSeq,
    };
  }

  // 2. If click handler already ran (pendingPaint) and microtasks are drained, run rAF -> Paint before next macrotask
  const readyToRender = state.pendingPaint && (!state.inp || state.inp.processingEndMs !== null);

  if (readyToRender && state.rafQueue.length > 0) {
    const [task, ...restRaf] = state.rafQueue;
    const startMs = state.clockMs;
    const endMs = startMs + task.durationMs;
    const slice: TimelineSlice = {
      id: task.id,
      kind: 'raf',
      label: task.label,
      startMs,
      endMs,
      durationMs: task.durationMs,
    };
    return {
      ...state,
      stepCount: state.stepCount + 1,
      clockMs: endMs,
      activeTask: slice,
      rafQueue: restRaf,
      timeline: [...state.timeline, slice],
      lastEvent: 'raf',
    };
  }

  if (readyToRender && state.rafQueue.length === 0) {
    const startMs = state.clockMs;
    const endMs = startMs + state.paintDurationMs;
    const slice: TimelineSlice = {
      id: `paint-${state.nextSeq}`,
      kind: 'paint',
      label: 'Style · Layout · Paint',
      startMs,
      endMs,
      durationMs: state.paintDurationMs,
    };
    const nextInp = state.inp && !state.inp.complete && state.inp.processingEndMs !== null
      ? recomputeInp(state.inp, { paintEndMs: endMs })
      : state.inp;

    return {
      ...state,
      stepCount: state.stepCount + 1,
      clockMs: endMs,
      activeTask: slice,
      pendingPaint: false,
      timeline: [...state.timeline, slice],
      inp: nextInp,
      lastEvent: 'paint',
      nextSeq: state.nextSeq + 1,
    };
  }

  // 3. Pop next macrotask
  if (state.macroQueue.length > 0) {
    const [task, ...restMacro] = state.macroQueue;
    const startMs = state.clockMs;
    const endMs = startMs + task.durationMs;
    const slice: TimelineSlice = {
      id: task.id,
      kind: task.kind,
      label: task.label,
      startMs,
      endMs,
      durationMs: task.durationMs,
    };

    let nextMicro = state.microQueue;
    let nextSeq = state.nextSeq;
    let starvationCount = state.starvationCount;

    if (task.spawnsMicrotasks && task.spawnsMicrotasks > 0) {
      const chainCount = task.spawnsMicrotasks;
      const microTask: QueuedTask = {
        id: `microtask-${nextSeq}`,
        kind: 'microtask',
        label: chainCount > 1 ? `Promise.then chain (${chainCount} left)` : `Promise.then #${nextSeq}`,
        durationMs: task.spawnedMicroDurationMs ?? 18,
        queuedAtMs: endMs,
        spawnsMicrotasks: chainCount > 1 ? chainCount : undefined,
        spawnedMicroDurationMs: task.spawnedMicroDurationMs ?? 18,
      };
      nextMicro = [...state.microQueue, microTask];
      nextSeq += 1;
      if (chainCount > 1)
        starvationCount += 1;
    }

    const nextInp = task.kind === 'click' && state.inp && state.inp.processingStartMs === null
      ? recomputeInp(state.inp, {
          processingStartMs: startMs,
          processingEndMs: endMs,
        })
      : state.inp;

    return {
      ...state,
      stepCount: state.stepCount + 1,
      clockMs: endMs,
      activeTask: slice,
      macroQueue: restMacro,
      microQueue: nextMicro,
      pendingPaint: state.pendingPaint || Boolean(task.marksPaintDirty),
      timeline: [...state.timeline, slice],
      inp: nextInp,
      starvationCount,
      lastEvent: 'macrotask',
      nextSeq,
    };
  }

  // Fallback: flush any remaining rAF/paint when macrotask queue is empty
  if (state.rafQueue.length > 0) {
    const [task, ...restRaf] = state.rafQueue;
    const startMs = state.clockMs;
    const endMs = startMs + task.durationMs;
    const slice: TimelineSlice = {
      id: task.id,
      kind: 'raf',
      label: task.label,
      startMs,
      endMs,
      durationMs: task.durationMs,
    };
    return {
      ...state,
      stepCount: state.stepCount + 1,
      clockMs: endMs,
      activeTask: slice,
      rafQueue: restRaf,
      timeline: [...state.timeline, slice],
      lastEvent: 'raf',
    };
  }

  return {
    ...state,
    pendingPaint: false,
    activeTask: null,
    lastEvent: 'idle',
  };
}
