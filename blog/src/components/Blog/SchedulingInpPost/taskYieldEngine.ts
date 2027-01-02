import type { InpRating } from './types';
import { classifyInp, FRAME_BUDGET_MS, LONG_TASK_THRESHOLD_MS } from './types';

export type YieldStrategy = 'sync' | 'timeout' | 'yield';

export interface SchedulerSupportInfo {
  readonly hasSchedulerYield: boolean;
  readonly hasMessageChannel: boolean;
  readonly yieldBackend: 'scheduler.yield' | 'message-channel' | 'set-timeout';
}

export interface FrameSample {
  readonly index: number;
  readonly deltaMs: number;
  readonly overBudget: boolean;
  readonly isLongFrame: boolean;
}

export interface YieldRunSummary {
  readonly strategy: YieldStrategy;
  readonly itemCount: number;
  readonly chunkBudgetMs: number;
  readonly totalWorkMs: number;
  readonly maxFrameGapMs: number;
  readonly overBudgetFrames: number;
  readonly longFrames: number;
  readonly yieldCount: number;
  readonly primeMatches: number;
  readonly checksum: number;
  readonly usedNativeYield: boolean;
  readonly frames: readonly FrameSample[];
}

export interface ProbeMeasurement {
  readonly tapIndex: number;
  readonly inputDelayMs: number;
  readonly paintDelayMs: number;
  readonly totalMs: number;
  readonly rating: InpRating;
  readonly strategy: YieldStrategy;
}

export interface FrameStats {
  readonly maxFrameGapMs: number;
  readonly avgFrameGapMs: number;
  readonly overBudgetFrames: number;
  readonly longFrames: number;
}

interface GlobalWithScheduler {
  scheduler?: {
    yield?: () => Promise<void>;
  };
}

export function detectSchedulerSupport(): SchedulerSupportInfo {
  const globalObj = globalThis as unknown as GlobalWithScheduler;
  const hasSchedulerYield = typeof globalObj.scheduler?.yield === 'function';
  const hasMessageChannel = typeof MessageChannel === 'function';

  const yieldBackend: SchedulerSupportInfo['yieldBackend'] = hasSchedulerYield
    ? 'scheduler.yield'
    : hasMessageChannel
      ? 'message-channel'
      : 'set-timeout';

  return {
    hasSchedulerYield,
    hasMessageChannel,
    yieldBackend,
  };
}

/** Pure deterministic CPU unit (256-round hash mix + 6k±1 primality check) so 120k items takes ~180ms synchronously. */
export function computeWorkItem(index: number): { readonly hash: number; readonly matched: boolean } {
  let x = Math.imul(index + 1, 0x9E3779B1) >>> 0;
  for (let round = 0; round < 256; round += 1) {
    x = Math.imul(x ^ (x >>> 15), 0x85EBCA6B) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35) >>> 0;
    x = (((x << 7) | (x >>> 25)) ^ Math.imul(round + 1, 0x27D4EB2D)) >>> 0;
  }
  x = (x ^ (x >>> 16)) >>> 0;
  const candidate = 10_000_019 + ((x & 0x3FFFF) * 6);
  let isPrime = true;
  for (let d = 5; d * d <= candidate; d += 6) {
    if (candidate % d === 0 || candidate % (d + 2) === 0) {
      isPrime = false;
      break;
    }
  }
  return { hash: x, matched: isPrime };
}

/** Pure helper for summarizing frame delta telemetry. */
export function summarizeFrameSamples(deltas: readonly number[]): FrameStats {
  if (deltas.length === 0) {
    return {
      maxFrameGapMs: 0,
      avgFrameGapMs: 0,
      overBudgetFrames: 0,
      longFrames: 0,
    };
  }
  let maxGap = 0;
  let sum = 0;
  let overBudget = 0;
  let longFrames = 0;
  for (const delta of deltas) {
    if (delta > maxGap)
      maxGap = delta;
    sum += delta;
    if (delta > FRAME_BUDGET_MS)
      overBudget += 1;
    if (delta >= LONG_TASK_THRESHOLD_MS)
      longFrames += 1;
  }
  return {
    maxFrameGapMs: maxGap,
    avgFrameGapMs: sum / deltas.length,
    overBudgetFrames: overBudget,
    longFrames,
  };
}

export function buildFrameSamples(deltas: readonly number[]): readonly FrameSample[] {
  return deltas.map((delta, index) => ({
    index,
    deltaMs: Math.round(delta * 10) / 10,
    overBudget: delta > FRAME_BUDGET_MS,
    isLongFrame: delta >= LONG_TASK_THRESHOLD_MS,
  }));
}

export function createProbeMeasurement(
  tapIndex: number,
  inputDelayMs: number,
  paintDelayMs: number,
  strategy: YieldStrategy,
): ProbeMeasurement {
  const safeInput = Math.max(0, Math.round(inputDelayMs * 10) / 10);
  const safePaint = Math.max(0, Math.round(paintDelayMs * 10) / 10);
  const totalMs = Math.round((safeInput + safePaint) * 10) / 10;
  return {
    tapIndex,
    inputDelayMs: safeInput,
    paintDelayMs: safePaint,
    totalMs,
    rating: classifyInp(totalMs),
    strategy,
  };
}

function yieldViaTimeout(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function yieldViaMessageChannel(): Promise<void> {
  if (typeof MessageChannel !== 'function')
    return yieldViaTimeout();

  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.onmessage = null;
      channel.port1.close();
      channel.port2.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}

export async function yieldWithPriority(): Promise<boolean> {
  const globalObj = globalThis as unknown as GlobalWithScheduler;
  if (typeof globalObj.scheduler?.yield === 'function') {
    await globalObj.scheduler.yield();
    return true;
  }
  await yieldViaMessageChannel();
  return false;
}

export interface RunWorkloadOptions {
  readonly strategy: YieldStrategy;
  readonly itemCount: number;
  readonly chunkBudgetMs: number;
  readonly competingNoise: boolean;
  readonly signal: AbortSignal;
  readonly onProgress?: (processed: number, total: number, yields: number) => void;
}

/**
 * Executes a real CPU workload on the browser main thread using one of three strategies:
 * - `sync`: executes all items in a single blocking turn (freezes input and rendering).
 * - `timeout`: splits work by chunk budget and yields via `setTimeout(0)` (re-queues at tail,
 *   subject to competing macrotasks and 4ms nested timer clamping).
 * - `yield`: splits work by chunk budget and yields via `scheduler.yield()` (or `MessageChannel`
 *   fallback on browsers without Scheduler API) to preserve continuation priority after input.
 */
export async function runMainThreadWorkload(
  options: RunWorkloadOptions,
): Promise<{
  readonly totalWorkMs: number;
  readonly yieldCount: number;
  readonly primeMatches: number;
  readonly checksum: number;
  readonly usedNativeYield: boolean;
}> {
  const { strategy, itemCount, chunkBudgetMs, competingNoise, signal, onProgress } = options;
  const start = performance.now();
  let checksum = 0x811C9DC5;
  let primeMatches = 0;
  let yieldCount = 0;
  let usedNativeYield = false;

  // Optional competing background macrotasks to demonstrate queue-tail starvation in setTimeout(0)
  const noiseTimers: number[] = [];
  const scheduleNoiseBurst = () => {
    if (!competingNoise || strategy === 'sync')
      return;
    for (let n = 0; n < 2; n += 1) {
      const id = window.setTimeout(() => {
        if (signal.aborted)
          return;
        const spinEnd = performance.now() + 2.5;
        while (performance.now() < spinEnd) {
          // Simulates competing third-party / analytics macrotask queued behind user work
        }
      }, 0);
      noiseTimers.push(id);
    }
  };

  try {
    let deadline = performance.now() + chunkBudgetMs;
    const CHECK_STRIDE = 256;

    for (let i = 0; i < itemCount; i += 1) {
      const { hash, matched } = computeWorkItem(i);
      checksum = (checksum ^ hash) >>> 0;
      if (matched)
        primeMatches += 1;

      if (strategy !== 'sync' && (i & (CHECK_STRIDE - 1)) === 0 && i > 0) {
        if (signal.aborted)
          throw new DOMException('Workload aborted', 'AbortError');

        if (performance.now() >= deadline) {
          yieldCount += 1;
          onProgress?.(i, itemCount, yieldCount);
          scheduleNoiseBurst();

          if (strategy === 'timeout') {
            await yieldViaTimeout();
          }
          else {
            const nativeUsed = await yieldWithPriority();
            if (nativeUsed)
              usedNativeYield = true;
          }

          if (signal.aborted)
            throw new DOMException('Workload aborted', 'AbortError');
          deadline = performance.now() + chunkBudgetMs;
        }
      }
    }

    onProgress?.(itemCount, itemCount, yieldCount);

    return {
      totalWorkMs: Math.round((performance.now() - start) * 10) / 10,
      yieldCount,
      primeMatches,
      checksum,
      usedNativeYield,
    };
  }
  finally {
    for (const id of noiseTimers)
      window.clearTimeout(id);
  }
}
