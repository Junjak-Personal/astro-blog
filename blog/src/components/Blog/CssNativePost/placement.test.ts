import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, clampToBox, computeFlipPlacement, detectAppliedTactic } from './placement';

const boundary = { x: 0, y: 0, width: 400, height: 300 };
const panel = { width: 120, height: 80 };

describe('computeFlipPlacement', () => {
  it('keeps the base placement (below, grows to the right) when it fits', () => {
    const anchor = { x: 40, y: 40, width: 60, height: 24 };
    const placement = computeFlipPlacement(anchor, panel, boundary, ALL_TACTICS, 8);
    expect(placement).toMatchObject({ x: 40, y: 72, block: 'end', inline: 'end', applied: 'none', fits: true });
  });

  it('flips to the block start when the panel would overflow the bottom edge', () => {
    const anchor = { x: 40, y: 250, width: 60, height: 24 };
    const placement = computeFlipPlacement(anchor, panel, boundary, ALL_TACTICS, 8);
    expect(placement.applied).toBe('flip-block');
    expect(placement.y).toBe(250 - 8 - 80);
    expect(placement.x).toBe(40);
  });

  it('flips inline when the panel would overflow the right edge', () => {
    const anchor = { x: 360, y: 40, width: 30, height: 24 };
    const placement = computeFlipPlacement(anchor, panel, boundary, ALL_TACTICS, 0);
    expect(placement.applied).toBe('flip-inline');
    expect(placement.x).toBe(360 + 30 - 120);
  });

  it('flips on both axes in the bottom right corner', () => {
    const anchor = { x: 360, y: 270, width: 30, height: 24 };
    const placement = computeFlipPlacement(anchor, panel, boundary, ALL_TACTICS, 0);
    expect(placement.applied).toBe('flip-block flip-inline');
    expect(placement.block).toBe('start');
    expect(placement.inline).toBe('start');
  });

  it('respects the tactic order and skips tactics that are not listed', () => {
    const anchor = { x: 40, y: 250, width: 60, height: 24 };
    const placement = computeFlipPlacement(anchor, panel, boundary, ['flip-inline'], 0);
    expect(placement.fits).toBe(false);
    expect(placement.applied).toBe('none');
    expect(placement.y).toBe(250 + 24);
  });

  it('keeps the base placement when nothing fits', () => {
    const tiny = { x: 0, y: 0, width: 100, height: 60 };
    const anchor = { x: 40, y: 20, width: 20, height: 20 };
    const placement = computeFlipPlacement(anchor, { width: 200, height: 200 }, tiny, ALL_TACTICS, 4);
    expect(placement).toMatchObject({ fits: false, applied: 'none', block: 'end', inline: 'end' });
  });
});

describe('detectAppliedTactic', () => {
  const anchor = { x: 100, y: 100, width: 60, height: 24 };

  it('classifies the four placements from the measured rects', () => {
    expect(detectAppliedTactic(anchor, { x: 100, y: 132, width: 120, height: 80 }).applied).toBe('none');
    expect(detectAppliedTactic(anchor, { x: 100, y: 12, width: 120, height: 80 }).applied).toBe('flip-block');
    expect(detectAppliedTactic(anchor, { x: 40, y: 132, width: 120, height: 80 }).applied).toBe('flip-inline');
    expect(detectAppliedTactic(anchor, { x: 40, y: 12, width: 120, height: 80 }).applied).toBe('flip-block flip-inline');
  });

  it('treats a panel as wide as the anchor as the base inline placement', () => {
    expect(detectAppliedTactic(anchor, { x: 100, y: 132, width: 60, height: 80 }).applied).toBe('none');
  });

  it('agrees with computeFlipPlacement', () => {
    const edge = { x: 360, y: 270, width: 30, height: 24 };
    const placement = computeFlipPlacement(edge, panel, boundary, ALL_TACTICS, 0);
    const detected = detectAppliedTactic(edge, { x: placement.x, y: placement.y, ...panel });
    expect(detected.applied).toBe(placement.applied);
  });
});

describe('clampToBox', () => {
  it('keeps a box inside the boundary', () => {
    expect(clampToBox({ x: -20, y: 400 }, { width: 60, height: 24 }, boundary)).toEqual({ x: 0, y: 276 });
    expect(clampToBox({ x: 500, y: -5 }, { width: 60, height: 24 }, boundary)).toEqual({ x: 340, y: 0 });
  });
});
