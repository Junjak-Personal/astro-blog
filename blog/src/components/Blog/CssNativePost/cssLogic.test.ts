import { describe, expect, it } from 'vitest';
import { clampItemCount, inlineSiblingVars, MAX_ITEMS, MIN_ITEMS, radialAngle, radialOffset, staggerDelay } from './cssLogic';

describe('radial layout math', () => {
  it('places the first item at the start angle', () => {
    expect(radialAngle(1, 6)).toBe(-90);
    const { x, y } = radialOffset(1, 6, 100);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(-100, 9);
  });

  it('spreads items evenly over the full circle', () => {
    const count = 5;
    const angles = Array.from({ length: count }, (_, i) => radialAngle(i + 1, count));
    for (let i = 1; i < count; i++)
      expect(angles[i] - angles[i - 1]).toBeCloseTo(72, 9);
  });

  it('keeps every item on the circle of the given radius', () => {
    for (let count = MIN_ITEMS; count <= MAX_ITEMS; count++) {
      for (let index = 1; index <= count; index++) {
        const { x, y } = radialOffset(index, count, 88);
        expect(Math.hypot(x, y)).toBeCloseTo(88, 9);
      }
    }
  });

  it('puts opposite items of an even count on opposite sides', () => {
    const a = radialOffset(1, 6, 50);
    const b = radialOffset(4, 6, 50);
    expect(a.x + b.x).toBeCloseTo(0, 9);
    expect(a.y + b.y).toBeCloseTo(0, 9);
  });
});

describe('stagger and inline fallback variables', () => {
  it('delays by (index - 1) steps', () => {
    expect(staggerDelay(1, 40)).toBe(0);
    expect(staggerDelay(4, 40)).toBe(120);
    expect(staggerDelay(0, 40)).toBe(0);
  });

  it('exposes the 1-based index and the count as plain numbers', () => {
    expect(inlineSiblingVars(3, 7)).toEqual({ '--i': 3, '--n': 7 });
  });

  it('clamps the item count', () => {
    expect(clampItemCount(0)).toBe(MIN_ITEMS);
    expect(clampItemCount(99)).toBe(MAX_ITEMS);
    expect(clampItemCount(5.4)).toBe(5);
  });
});
