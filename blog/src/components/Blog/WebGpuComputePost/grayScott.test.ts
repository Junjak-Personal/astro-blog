import { describe, expect, it } from 'vitest';
import {
  computeLaplacian9,
  createGrayScottBuffer,
  DEFAULT_GRAY_SCOTT_DIFFUSION,
  GRAY_SCOTT_PRESETS,
  LAPLACIAN_WEIGHTS,
  mapGrayScottColor,
  paintGrayScott,
  renderGrayScottToRgba,
  seedGrayScott,
  stepGrayScott,
} from './grayScott';

describe('grayScott', () => {
  it('has a symmetric 9-point Laplacian stencil whose weights sum to zero', () => {
    const sum = LAPLACIAN_WEIGHTS.center
      + 4 * LAPLACIAN_WEIGHTS.orthogonal
      + 4 * LAPLACIAN_WEIGHTS.diagonal;
    expect(sum).toBeCloseTo(0, 10);

    // Verify rotational symmetry on an impulse placed at (4, 4)
    const w = 9;
    const h = 9;
    const buf = createGrayScottBuffer(w, h);
    buf.fill(0);
    buf[(4 * w + 4) * 2] = 1.0;

    const [lapN] = computeLaplacian9(buf, w, h, 4, 3);
    const [lapS] = computeLaplacian9(buf, w, h, 4, 5);
    const [lapW] = computeLaplacian9(buf, w, h, 3, 4);
    const [lapE] = computeLaplacian9(buf, w, h, 5, 4);
    expect(lapN).toBeCloseTo(LAPLACIAN_WEIGHTS.orthogonal, 6);
    expect(lapS).toBeCloseTo(lapN, 6);
    expect(lapW).toBeCloseTo(lapN, 6);
    expect(lapE).toBeCloseTo(lapN, 6);

    const [lapNW] = computeLaplacian9(buf, w, h, 3, 3);
    const [lapSE] = computeLaplacian9(buf, w, h, 5, 5);
    expect(lapNW).toBeCloseTo(LAPLACIAN_WEIGHTS.diagonal, 6);
    expect(lapSE).toBeCloseTo(lapNW, 6);
  });

  it('preserves the trivial steady-state equilibrium (U=1, V=0)', () => {
    const w = 16;
    const h = 16;
    const a = createGrayScottBuffer(w, h);
    const b = createGrayScottBuffer(w, h);
    const params = { ...DEFAULT_GRAY_SCOTT_DIFFUSION, ...GRAY_SCOTT_PRESETS.coral };

    stepGrayScott(a, b, w, h, params);
    for (let i = 0; i < w * h; i++) {
      expect(b[i * 2]).toBeCloseTo(1.0, 6);
      expect(b[i * 2 + 1]).toBeCloseTo(0.0, 6);
    }
  });

  it('clamps U and V strictly within [0, 1] and grows seeded V regions', () => {
    const w = 32;
    const h = 32;
    let a = createGrayScottBuffer(w, h);
    let b = createGrayScottBuffer(w, h);
    seedGrayScott(a, w, h, 99);
    const params = { ...DEFAULT_GRAY_SCOTT_DIFFUSION, ...GRAY_SCOTT_PRESETS.labyrinth };

    for (let s = 0; s < 40; s++) {
      stepGrayScott(a, b, w, h, params);
      const tmp = a;
      a = b;
      b = tmp;
    }

    let maxV = 0;
    for (let i = 0; i < w * h; i++) {
      const u = a[i * 2];
      const v = a[i * 2 + 1];
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > maxV)
        maxV = v;
    }
    expect(maxV).toBeGreaterThan(0.1);
  });

  it('paints V into target region and produces valid RGBA colormaps', () => {
    const w = 24;
    const h = 24;
    const buf = createGrayScottBuffer(w, h);
    paintGrayScott(buf, w, h, 0.5, 0.5, 3);
    const centerIdx = (12 * w + 12) * 2;
    expect(buf[centerIdx + 1]).toBeGreaterThan(0.2);

    const rgba = new Uint8ClampedArray(w * h * 4);
    for (const cmap of ['ink', 'thermal', 'bio'] as const) {
      const [r, g, b] = mapGrayScottColor(0.35, cmap);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(255);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(255);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(255);

      renderGrayScottToRgba(buf, rgba, cmap);
      expect(rgba[3]).toBe(255);
    }
  });
});
