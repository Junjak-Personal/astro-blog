import type { TryTactic } from './types';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export type AppliedTactic = 'none' | TryTactic;

export interface Placement {
  /** Top-left corner of the panel in the same coordinate space as the inputs. */
  x: number;
  y: number;
  /** `end` = below the anchor, `start` = above it. */
  block: 'start' | 'end';
  /** `end` = panel starts at the anchor's inline-start and grows to the right (`span-inline-end`). */
  inline: 'start' | 'end';
  applied: AppliedTactic;
  /** False when no candidate fits and the base placement is kept (same as the native behavior). */
  fits: boolean;
}

export const ALL_TACTICS: readonly TryTactic[] = ['flip-block', 'flip-inline', 'flip-block flip-inline'];

function candidate(anchor: Box, panel: Size, block: 'start' | 'end', inline: 'start' | 'end', gap: number) {
  const y = block === 'end' ? anchor.y + anchor.height + gap : anchor.y - gap - panel.height;
  const x = inline === 'end' ? anchor.x : anchor.x + anchor.width - panel.width;
  return { x, y };
}

export function fitsInside(box: Box, boundary: Box): boolean {
  return (
    box.x >= boundary.x
    && box.y >= boundary.y
    && box.x + box.width <= boundary.x + boundary.width
    && box.y + box.height <= boundary.y + boundary.height
  );
}

function flipsOf(tactic: AppliedTactic) {
  return {
    block: tactic === 'flip-block' || tactic === 'flip-block flip-inline',
    inline: tactic === 'flip-inline' || tactic === 'flip-block flip-inline',
  };
}

/**
 * JS counterpart of `position-area: block-end span-inline-end` plus `position-try-fallbacks`.
 * The base placement is tried first, then every tactic in `order`. The first candidate that is
 * fully inside `boundary` wins. When nothing fits the base placement stays, mirroring the spec
 * ("if none of the other fallbacks work ... return current styles").
 */
export function computeFlipPlacement(
  anchor: Box,
  panel: Size,
  boundary: Box,
  order: readonly TryTactic[] = [],
  gap = 0,
): Placement {
  const tries: AppliedTactic[] = ['none', ...order];
  for (const tactic of tries) {
    const flips = flipsOf(tactic);
    const block = flips.block ? 'start' : 'end';
    const inline = flips.inline ? 'start' : 'end';
    const { x, y } = candidate(anchor, panel, block, inline, gap);
    if (fitsInside({ x, y, width: panel.width, height: panel.height }, boundary))
      return { x, y, block, inline, applied: tactic, fits: true };
  }
  const base = candidate(anchor, panel, 'end', 'end', gap);
  return { ...base, block: 'end', inline: 'end', applied: 'none', fits: false };
}

/**
 * Reads the tactic the browser actually applied by comparing the rects of anchor and panel.
 * Used to label the native result and to cross-check it against `computeFlipPlacement`.
 */
export function detectAppliedTactic(anchor: Box, panel: Box, tolerance = 1.5): { block: 'start' | 'end'; inline: 'start' | 'end'; applied: AppliedTactic } {
  const block = panel.y + panel.height <= anchor.y + tolerance ? 'start' : 'end';
  const startAligned = Math.abs(panel.x - anchor.x) <= tolerance;
  const endAligned = Math.abs(panel.x + panel.width - (anchor.x + anchor.width)) <= tolerance;
  const inline = startAligned || !endAligned ? 'end' : 'start';
  const applied: AppliedTactic = block === 'start'
    ? (inline === 'start' ? 'flip-block flip-inline' : 'flip-block')
    : (inline === 'start' ? 'flip-inline' : 'none');
  return { block, inline, applied };
}

export function clampToBox(point: { x: number; y: number }, size: Size, boundary: Box) {
  return {
    x: Math.min(Math.max(point.x, boundary.x), boundary.x + Math.max(0, boundary.width - size.width)),
    y: Math.min(Math.max(point.y, boundary.y), boundary.y + Math.max(0, boundary.height - size.height)),
  };
}
