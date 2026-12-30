import { describe, expect, it } from 'vitest';
import {
  cornerShapeValue,
  K_LIMIT,
  KEYWORD_K,
  kForKeyword,
  lameExponent,
  superellipsePath,
  superellipsePoints,
  superellipseShape,
  unitCornerCurve,
} from './superellipse';

describe('unitCornerCurve', () => {
  it('starts at (1, 0) and ends at (0, 1) for every k', () => {
    for (const k of [-5, -2, -1, -0.5, 0, 0.5, 1, 2, 4, 5]) {
      const curve = unitCornerCurve(k);
      expect(curve[0]).toEqual([1, 0]);
      expect(curve[curve.length - 1]).toEqual([0, 1]);
    }
  });

  it('is a circle for k = 1: a^2 + b^2 = 1', () => {
    for (const [a, b] of unitCornerCurve(1, 32))
      expect(a * a + b * b).toBeCloseTo(1, 9);
  });

  it('is the squircle a^4 + b^4 = 1 for k = 2', () => {
    for (const [a, b] of unitCornerCurve(2, 32))
      expect(a ** 4 + b ** 4).toBeCloseTo(1, 9);
  });

  it('is a straight bevel for k = 0 and a square or notch at the limits', () => {
    expect(unitCornerCurve(0)).toEqual([[1, 0], [0, 1]]);
    expect(unitCornerCurve(Number.POSITIVE_INFINITY)).toEqual([[1, 0], [1, 1], [0, 1]]);
    expect(unitCornerCurve(Number.NEGATIVE_INFINITY)).toEqual([[1, 0], [0, 0], [0, 1]]);
  });

  it('mirrors convex curves about the anti-diagonal for negative k (scoop for k = -1)', () => {
    for (const [a, b] of unitCornerCurve(-1, 32))
      expect((1 - a) ** 2 + (1 - b) ** 2).toBeCloseTo(1, 9);
    for (const [a, b] of unitCornerCurve(-2, 32))
      expect((1 - a) ** 4 + (1 - b) ** 4).toBeCloseTo(1, 9);
  });
});

describe('superellipsePoints', () => {
  it('keeps every point inside the box', () => {
    for (const k of [-3, -1, 0, 1, 2, 5]) {
      for (const p of superellipsePoints(240, 150, 48, k)) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(240);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(150);
      }
    }
  });

  it('touches all four edges at the straight segments', () => {
    const points = superellipsePoints(200, 100, 30, 2);
    expect(points.some((p) => p.x === 0 && p.y === 30)).toBe(true);
    expect(points.some((p) => p.x === 30 && p.y === 0)).toBe(true);
    expect(points.some((p) => p.x === 200 && p.y === 30)).toBe(true);
    expect(points.some((p) => p.x === 170 && p.y === 100)).toBe(true);
  });

  it('lies on the Lame curve around the corner centre', () => {
    const r = 40;
    const k = 1.5;
    const n = lameExponent(k);
    const topLeft = superellipsePoints(200, 120, r, k).filter((p) => p.x <= r && p.y <= r);
    for (const p of topLeft) {
      const a = (r - p.x) / r;
      const b = (r - p.y) / r;
      expect(a ** n + b ** n).toBeCloseTo(1, 1);
    }
  });

  it('clamps the radius to half of the shorter side', () => {
    const points = superellipsePoints(100, 40, 999, 1);
    const maxY = Math.max(...points.map((p) => p.y));
    expect(maxY).toBe(40);
    expect(points.some((p) => p.x === 20 && p.y === 0)).toBe(true);
  });

  it('degenerates to a rectangle for radius 0', () => {
    expect(superellipsePoints(10, 6, 0, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 6 },
      { x: 0, y: 6 },
    ]);
  });
});

describe('path and shape serialisation', () => {
  it('produces a closed SVG path', () => {
    const d = superellipsePath(120, 80, 24, 2);
    expect(d.startsWith('M0 24 L')).toBe(true);
    expect(d.endsWith(' Z')).toBe(true);
  });

  it('produces a CSS shape() with px units', () => {
    const shape = superellipseShape(120, 80, 24, 0);
    expect(shape).toBe('shape(from 0px 24px, line to 24px 0px, line to 96px 0px, line to 120px 24px, line to 120px 56px, line to 96px 80px, line to 24px 80px, line to 0px 56px, close)');
  });

  it('serialises corner-shape values', () => {
    expect(cornerShapeValue('squircle', 0)).toBe('squircle');
    expect(cornerShapeValue('superellipse', 1.5)).toBe('superellipse(1.5)');
    expect(cornerShapeValue('superellipse', 3)).toBe('superellipse(3)');
  });

  it('maps keywords to their superellipse parameter', () => {
    expect(kForKeyword('round', 9)).toBe(1);
    expect(kForKeyword('bevel', 9)).toBe(0);
    expect(kForKeyword('notch', 9)).toBe(Number.NEGATIVE_INFINITY);
    expect(kForKeyword('superellipse', 9)).toBe(9);
    expect(KEYWORD_K.squircle).toBe(2);
    expect(K_LIMIT).toBeGreaterThan(4);
  });
});
