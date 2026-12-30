import { describe, expect, it } from 'vitest';
import { analyzePath, rmsErrorByCount, rmsErrorSpectral, selectActiveTerms } from './fourier';
import { buildPresetPoints, fitToExtent, getPreset, PRESET_EXTENT, SHAPE_PRESETS } from './presets';
import { flattenSvgPath, joinSubpaths } from './svgPath';

describe('flattenSvgPath', () => {
  it('reads absolute and relative lines, with implicit repeats', () => {
    const [sub] = flattenSvgPath('M0 0 L10 0 20 10 l-5 5 h-5 v-5 Z');
    expect(sub.closed).toBe(true);
    expect(sub.points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 10 },
      { x: 15, y: 15 },
      { x: 10, y: 15 },
      { x: 10, y: 10 },
    ]);
  });

  it('treats extra pairs after a moveto as lines and splits subpaths on every M', () => {
    const subpaths = flattenSvgPath('M0 0 4 0 4 4Z m10 10 l2 0');
    expect(subpaths).toHaveLength(2);
    expect(subpaths[0].points).toHaveLength(3);
    expect(subpaths[1].closed).toBe(false);
    // A relative moveto after Z starts from the first point of the closed subpath.
    expect(subpaths[1].points[0]).toEqual({ x: 10, y: 10 });
  });

  it('tokenises numbers that touch each other', () => {
    const [sub] = flattenSvgPath('M95-369L.5.5L1e1-2');
    expect(sub.points).toEqual([{ x: 95, y: -369 }, { x: 0.5, y: 0.5 }, { x: 10, y: -2 }]);
  });

  it('lands curves on their end points and follows them', () => {
    const [cubic] = flattenSvgPath('M0 0C0 10 10 10 10 0', 20);
    expect(cubic.points).toHaveLength(21);
    expect(cubic.points[20]).toEqual({ x: 10, y: 0 });
    expect(cubic.points[10].x).toBeCloseTo(5, 12);
    expect(cubic.points[10].y).toBeCloseTo(7.5, 12);

    const [quad] = flattenSvgPath('M0 0Q5 10 10 0T20 0', 10);
    expect(quad.points[10]).toEqual({ x: 10, y: 0 });
    expect(quad.points[20]).toEqual({ x: 20, y: 0 });
    // T mirrors the previous control point, so the second arc dips below the axis.
    expect(quad.points[15].y).toBeLessThan(0);
  });

  it('rejects arcs and malformed data', () => {
    expect(() => flattenSvgPath('M0 0A5 5 0 0 1 10 0')).toThrow(SyntaxError);
    expect(() => flattenSvgPath('M0')).toThrow(SyntaxError);
  });
});

describe('joinSubpaths', () => {
  it('returns to the start of each closed contour before bridging to the next', () => {
    const joined = joinSubpaths(flattenSvgPath('M0 0L1 0L1 1Z M5 5L6 5L6 6Z'));
    expect(joined).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 6, y: 6 },
      { x: 5, y: 5 },
    ]);
  });
});

describe('presets', () => {
  it('fits every preset into the same box, centred on the origin', () => {
    for (const preset of SHAPE_PRESETS) {
      const points = buildPresetPoints(preset.id);
      expect(points.length).toBeGreaterThan(8);
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      expect(points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
      expect(Math.max(Math.max(...xs), Math.max(...ys))).toBeLessThanOrEqual(PRESET_EXTENT + 1e-9);
      expect(Math.min(Math.min(...xs), Math.min(...ys))).toBeGreaterThanOrEqual(-PRESET_EXTENT - 1e-9);
      expect(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))).toBeCloseTo(2 * PRESET_EXTENT, 9);
      expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(0, 9);
      expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(0, 9);
    }
  });

  it('keeps the heart upright on a y-down canvas (the lobes are above the tip)', () => {
    const points = buildPresetPoints('heart');
    const top = points.reduce((a, b) => (b.y < a.y ? b : a));
    const bottom = points.reduce((a, b) => (b.y > a.y ? b : a));
    expect(Math.abs(bottom.x)).toBeLessThan(0.02);
    expect(Math.abs(top.x)).toBeGreaterThan(0.2);
  });

  it('is approximated better by more terms and reproduced exactly by all of them', () => {
    for (const preset of SHAPE_PRESETS) {
      const analysis = analyzePath(buildPresetPoints(preset.id), 256);
      const curve = rmsErrorByCount(analysis.terms);
      const relativeAtDefault = curve[preset.defaultK] / analysis.rmsRadius;
      expect(relativeAtDefault, preset.id).toBeLessThan(0.5);
      expect(relativeAtDefault, preset.id).toBeGreaterThan(0.002);
      expect(curve[256]).toBe(0);
      expect(rmsErrorSpectral(analysis.terms, selectActiveTerms(analysis.terms, 256))).toBe(0);
    }
  });

  it('gives the five-fold star only frequencies of the form 5m + 1 (when N is a multiple of 5)', () => {
    const analysis = analyzePath(buildPresetPoints('star'), 240);
    const strong = analysis.terms.filter((t) => t.amp > 1e-6);
    expect(strong.length).toBeGreaterThan(10);
    for (const term of strong)
      expect(((term.freq % 5) + 5) % 5).toBe(1);
  });

  it('looks up a preset by id and rescales arbitrary points', () => {
    expect(getPreset('hangul').id).toBe('hangul');
    const scaled = fitToExtent([{ x: 10, y: 10 }, { x: 30, y: 20 }], 1);
    expect(scaled[0]).toEqual({ x: -1, y: -0.5 });
    expect(scaled[1]).toEqual({ x: 1, y: 0.5 });
  });
});
