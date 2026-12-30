/** Pure helpers shared by the CSS logic lab and its unit tests. */

export const MIN_ITEMS = 2;
export const MAX_ITEMS = 12;

export function clampItemCount(count: number): number {
  return Math.min(MAX_ITEMS, Math.max(MIN_ITEMS, Math.round(count)));
}

/**
 * Angle of the 1-based `index` among `count` siblings, in degrees.
 * Mirrors `calc(360deg / sibling-count() * (sibling-index() - 1) + start)` from the lab CSS.
 */
export function radialAngle(index: number, count: number, startDeg = -90): number {
  return (360 / count) * (index - 1) + startDeg;
}

/** Offset of an item from the centre of the radial menu, the JS twin of the CSS `translate`. */
export function radialOffset(index: number, count: number, radius: number, startDeg = -90): { x: number; y: number } {
  const radians = (radialAngle(index, count, startDeg) * Math.PI) / 180;
  return { x: Math.cos(radians) * radius, y: Math.sin(radians) * radius };
}

/** Delay of the 1-based `index` in ms, the JS twin of `calc((sibling-index() - 1) * step)`. */
export function staggerDelay(index: number, stepMs: number): number {
  return Math.max(0, (index - 1) * stepMs);
}

/** The inline variables injected when `sibling-index()` is not available. */
export function inlineSiblingVars(index: number, count: number): Record<'--i' | '--n', number> {
  return { '--i': index, '--n': count };
}

export const VARIANT_IDS = ['neutral', 'info', 'success', 'danger'] as const;
