/** Pure helpers for the render heatmap lab: a seeded RNG, board setup and rolling statistics. */

export type HeatmapMode = 'state' | 'memo' | 'signals';

export interface CellUpdate {
  index: number;
  value: number;
}

export interface HeatmapStats {
  rendersPerSecond: number;
  writesPerSecond: number;
  updateMs: number | null;
  frameMs: number | null;
}

export const DESKTOP_BOARD = 24;
export const MOBILE_BOARD = 12;
export const MIN_VALUE = 100;
export const MAX_VALUE = 999;

/** Small deterministic generator so the server render and the first client render agree. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createBoardValues(cells: number, seed = 20261230): number[] {
  const rng = createRng(seed);
  return Array.from({ length: cells }, () => MIN_VALUE + Math.floor(rng() * (MAX_VALUE - MIN_VALUE + 1)));
}

/** Picks `count` distinct indices out of `cells` (partial Fisher-Yates over a sparse map). */
export function pickDistinct(rng: () => number, cells: number, count: number): number[] {
  const take = Math.min(count, cells);
  const swapped = new Map<number, number>();
  const picked: number[] = [];
  for (let index = 0; index < take; index++) {
    const target = index + Math.floor(rng() * (cells - index));
    const chosen = swapped.get(target) ?? target;
    swapped.set(target, swapped.get(index) ?? index);
    picked.push(chosen);
  }
  return picked;
}

export function nextValue(previous: number, rng: () => number): number {
  const step = Math.round((rng() - 0.5) * 60);
  const delta = step === 0 ? 1 : step;
  const moved = previous + delta;
  // Bounce off the limits so a cell never stays put.
  const reflected = moved < MIN_VALUE || moved > MAX_VALUE ? previous - delta : moved;
  return Math.min(MAX_VALUE, Math.max(MIN_VALUE, reflected));
}

export function makeUpdates(values: readonly number[], count: number, rng: () => number): CellUpdate[] {
  return pickDistinct(rng, values.length, count).map((index) => ({ index, value: nextValue(values[index], rng) }));
}

export function ema(previous: number | null, sample: number, alpha = 0.2): number {
  return previous === null ? sample : previous + (sample - previous) * alpha;
}

export function formatMs(value: number | null): string {
  if (value === null)
    return '-';
  return value < 10 ? value.toFixed(2) : value.toFixed(1);
}

export function formatRate(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value));
}
