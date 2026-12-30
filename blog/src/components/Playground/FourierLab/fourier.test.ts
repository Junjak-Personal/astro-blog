import type { Complex, Point, WaveKind } from './types';
import { describe, expect, it } from 'vitest';
import {
  analyzePath,
  blendTerms,
  centroid,
  chainPositions,
  dft,
  evaluateTerms,
  fft,
  gibbsLimit,
  idealWave,
  isPowerOfTwo,
  makeTerm,
  measureOvershoot,
  partialSum,
  pathLength,
  pointsToSignal,
  reconstructPath,
  resamplePath,
  rmsErrorByCount,
  rmsErrorDirect,
  rmsErrorSpectral,
  sampleCurve,
  selectActiveTerms,
  sineIntegral,
  sortByAmplitude,
  spectrumToTerms,
  TAU,
  toSvgPath,
  waveHarmonics,
} from './fourier';

/** Deterministic pseudo random numbers so a failure can be reproduced. */
function lcg(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function randomSignal(n: number, seed = 7): Complex[] {
  const rand = lcg(seed);
  return Array.from({ length: n }, () => ({ re: rand() * 2 - 1, im: rand() * 2 - 1 }));
}

function randomClosedPath(vertices: number, seed = 3): Point[] {
  const rand = lcg(seed);
  return Array.from({ length: vertices }, (_, i) => {
    const angle = (i / vertices) * TAU;
    const radius = 0.5 + rand();
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
  });
}

function circle(n: number, radius: number, clockwise = false): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const angle = ((clockwise ? -1 : 1) * TAU * i) / n;
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
  });
}

function maxAbsDiff(a: readonly Complex[], b: readonly Complex[]): number {
  let worst = 0;
  for (let i = 0; i < a.length; i += 1)
    worst = Math.max(worst, Math.abs(a[i].re - b[i].re), Math.abs(a[i].im - b[i].im));
  return worst;
}

/** Position of `p` along a closed polyline, measured as arc length from the first vertex. */
function arcPosition(polyline: readonly Point[], p: Point): number {
  const loop = [...polyline, polyline[0]];
  let travelled = 0;
  let best = { distance: Infinity, position: 0 };
  for (let i = 1; i < loop.length; i += 1) {
    const a = loop[i - 1];
    const b = loop[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const u = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)));
    const distance = Math.hypot(a.x + (b.x - a.x) * u - p.x, a.y + (b.y - a.y) * u - p.y);
    if (distance < best.distance)
      best = { distance, position: travelled + len * u };
    travelled += len;
  }
  expect(best.distance).toBeLessThan(1e-9);
  return best.position;
}

describe('resamplePath', () => {
  it('returns the requested number of points and starts on the first vertex', () => {
    const out = resamplePath(randomClosedPath(9), 64);
    expect(out).toHaveLength(64);
    expect(out[0]).toEqual(randomClosedPath(9)[0]);
  });

  it('spaces the points evenly along a square when the spacing divides the side', () => {
    const square: Point[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
    const out = resamplePath(square, 16);
    for (let i = 0; i < out.length; i += 1) {
      const next = out[(i + 1) % out.length];
      expect(Math.hypot(next.x - out[i].x, next.y - out[i].y)).toBeCloseTo(1, 12);
    }
  });

  it('spaces the points evenly in arc length on an irregular polygon', () => {
    const polygon = randomClosedPath(11, 5);
    const count = 37;
    const total = pathLength(polygon, true);
    const positions = resamplePath(polygon, count).map((p) => arcPosition(polygon, p));
    for (let i = 1; i < count; i += 1)
      expect(positions[i] - positions[i - 1]).toBeCloseTo(total / count, 9);
    // The loop closes with the same spacing.
    expect(total - positions[count - 1]).toBeCloseTo(total / count, 9);
  });

  it('spans both end points of an open path', () => {
    const out = resamplePath([{ x: 0, y: 0 }, { x: 10, y: 0 }], 11, false);
    expect(out[0]).toEqual({ x: 0, y: 0 });
    expect(out[10].x).toBeCloseTo(10, 12);
    expect(out[3].x).toBeCloseTo(3, 12);
  });

  it('survives duplicate vertices and a degenerate path', () => {
    const out = resamplePath([{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 1 }], 8);
    expect(out.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    const dot = resamplePath([{ x: 2, y: 5 }], 4);
    expect(dot).toEqual(Array.from({ length: 4 }, () => ({ x: 2, y: 5 })));
  });
});

describe('dft and fft', () => {
  it('agree for power-of-two lengths', () => {
    for (const n of [1, 2, 8, 64, 256]) {
      const signal = randomSignal(n, n + 1);
      expect(maxAbsDiff(fft(signal), dft(signal))).toBeLessThan(1e-12);
    }
  });

  it('rejects lengths that are not a power of two', () => {
    expect(() => fft(randomSignal(12))).toThrow(RangeError);
    expect(isPowerOfTwo(64)).toBe(true);
    expect(isPowerOfTwo(48)).toBe(false);
    expect(isPowerOfTwo(0)).toBe(false);
  });

  it('puts a pure rotation in a single bin', () => {
    const n = 32;
    const signal = Array.from({ length: n }, (_, j) => ({
      re: 3 * Math.cos((TAU * 5 * j) / n),
      im: 3 * Math.sin((TAU * 5 * j) / n),
    }));
    const spectrum = fft(signal);
    expect(spectrum[5].re).toBeCloseTo(3, 12);
    spectrum.forEach((c, k) => {
      if (k !== 5)
        expect(Math.hypot(c.re, c.im)).toBeLessThan(1e-12);
    });
  });
});

describe('analyzePath', () => {
  it('reconstructs the original exactly when every term is used', () => {
    for (const count of [128, 100]) {
      const analysis = analyzePath(randomClosedPath(13, count), count);
      const rebuilt = reconstructPath(analysis.terms, count);
      let worst = 0;
      rebuilt.forEach((p, i) => {
        worst = Math.max(worst, Math.hypot(p.x - analysis.samples[i].x, p.y - analysis.samples[i].y));
      });
      expect(worst).toBeLessThan(1e-9);
    }
  });

  it('removes the centroid, leaving a zero DC term', () => {
    const shifted = circle(64, 1).map((p) => ({ x: p.x + 5, y: p.y - 2 }));
    const analysis = analyzePath(shifted, 64);
    expect(analysis.center.x).toBeCloseTo(5, 12);
    expect(analysis.center.y).toBeCloseTo(-2, 12);
    expect(analysis.terms.find((t) => t.freq === 0)?.amp).toBeLessThan(1e-12);
  });

  it('keeps exactly one non-zero coefficient for a circle', () => {
    const analysis = analyzePath(circle(256, 0.75), 256);
    expect(analysis.terms[0].freq).toBe(1);
    expect(analysis.terms[0].amp).toBeCloseTo(0.75, 9);
    for (const term of analysis.terms.slice(1))
      expect(term.amp).toBeLessThan(1e-9);
    expect(analysis.terms.filter((t) => t.amp > 1e-9)).toHaveLength(1);
  });

  it('turns a clockwise circle into the negative frequency', () => {
    const analysis = analyzePath(circle(128, 1, true), 128);
    expect(analysis.terms[0].freq).toBe(-1);
    expect(analysis.terms[0].amp).toBeCloseTo(1, 9);
  });

  it('satisfies Parseval: mean square of the signal equals the sum of squared amplitudes', () => {
    const analysis = analyzePath(randomClosedPath(17, 21), 256);
    let timePower = 0;
    for (const p of analysis.samples)
      timePower += p.x * p.x + p.y * p.y;
    timePower /= analysis.samples.length;
    let spectralPower = 0;
    for (const t of analysis.terms)
      spectralPower += t.amp * t.amp;
    expect(spectralPower).toBeCloseTo(timePower, 12);
    expect(analysis.rmsRadius ** 2).toBeCloseTo(timePower, 12);
  });

  it('works for a length with no FFT, falling back to the DFT', () => {
    const analysis = analyzePath(randomClosedPath(10, 4), 90);
    expect(analysis.terms).toHaveLength(90);
    expect(rmsErrorDirect(analysis.samples, analysis.terms)).toBeLessThan(1e-9);
  });
});

describe('sortByAmplitude', () => {
  it('orders strongest first and breaks ties by lower then positive frequency', () => {
    const sorted = sortByAmplitude([
      makeTerm(-2, 0, 1),
      makeTerm(2, 1, 0),
      makeTerm(1, 0.2, 0),
      makeTerm(-1, 0.2, 0),
      makeTerm(5, 3, 0),
    ]);
    expect(sorted.map((t) => t.freq)).toEqual([5, 2, -2, 1, -1]);
  });

  it('maps the upper half of the bins to negative frequencies', () => {
    const terms = spectrumToTerms(Array.from({ length: 8 }, () => ({ re: 1, im: 0 })));
    expect(terms.map((t) => t.freq)).toEqual([0, 1, 2, 3, -4, -3, -2, -1]);
  });
});

describe('error', () => {
  const analysis = analyzePath(randomClosedPath(21, 8), 128);

  it('decreases monotonically as terms are added in amplitude order', () => {
    const curve = rmsErrorByCount(analysis.terms);
    expect(curve[0]).toBeCloseTo(analysis.rmsRadius, 12);
    expect(curve[analysis.terms.length]).toBe(0);
    for (let k = 1; k < curve.length; k += 1)
      expect(curve[k]).toBeLessThanOrEqual(curve[k - 1] + 1e-15);

    let previous = Infinity;
    for (let k = 1; k <= 128; k += 1) {
      const error = rmsErrorSpectral(analysis.terms, selectActiveTerms(analysis.terms, k));
      expect(error).toBeLessThanOrEqual(previous + 1e-15);
      previous = error;
    }
  });

  it('is exactly zero (to 1e-9) with every term and matches the direct measurement', () => {
    for (const k of [1, 2, 5, 17, 64, 128]) {
      const active = selectActiveTerms(analysis.terms, k);
      const direct = rmsErrorDirect(analysis.samples, active);
      const spectral = rmsErrorSpectral(analysis.terms, active);
      expect(direct).toBeCloseTo(spectral, 10);
      expect(spectral).toBeCloseTo(rmsErrorByCount(analysis.terms)[k], 12);
    }
    expect(rmsErrorDirect(analysis.samples, analysis.terms)).toBeLessThan(1e-9);
  });

  it('accounts for terms that are forced on or off', () => {
    const k = 6;
    const off = analysis.terms[0].freq;
    const on = analysis.terms[40].freq;
    const overrides = new Map([[off, false], [on, true]]);
    const active = selectActiveTerms(analysis.terms, k, overrides);
    expect(active.some((t) => t.freq === off)).toBe(false);
    expect(active.some((t) => t.freq === on)).toBe(true);
    expect(active).toHaveLength(k);
    expect(rmsErrorDirect(analysis.samples, active)).toBeCloseTo(rmsErrorSpectral(analysis.terms, active), 10);
  });
});

describe('curve evaluation', () => {
  const analysis = analyzePath(randomClosedPath(15, 12), 64);
  const active = selectActiveTerms(analysis.terms, 20);

  it('sampleCurve matches evaluateTerms', () => {
    const t0 = 0.137;
    const dt = 0.004;
    const out = sampleCurve(active, t0, dt, 200);
    for (const s of [0, 1, 57, 199]) {
      const p = evaluateTerms(active, t0 + s * dt);
      expect(out[2 * s]).toBeCloseTo(p.x, 10);
      expect(out[2 * s + 1]).toBeCloseTo(p.y, 10);
    }
  });

  it('chainPositions ends at the pen position', () => {
    const t = 0.61;
    const chain = chainPositions(active, t);
    const pen = evaluateTerms(active, t);
    expect(chain[2 * active.length]).toBeCloseTo(pen.x, 12);
    expect(chain[2 * active.length + 1]).toBeCloseTo(pen.y, 12);
    expect(chain[0]).toBe(0);
  });

  it('blendTerms interpolates frequency by frequency', () => {
    const from = [makeTerm(1, 2, 0), makeTerm(2, 0, 4)];
    const to = [makeTerm(1, 0, 2), makeTerm(3, 6, 0)];
    expect(blendTerms(from, to, 0)).toEqual(from);
    expect(blendTerms(from, to, 1)).toEqual(to);
    const half = blendTerms(from, to, 0.5);
    const byFreq = new Map(half.map((t) => [t.freq, t]));
    expect(byFreq.get(1)).toMatchObject({ re: 1, im: 1 });
    expect(byFreq.get(2)).toMatchObject({ re: 0, im: 2 });
    expect(byFreq.get(3)).toMatchObject({ re: 3, im: 0 });
  });

  it('formats a path for SVG', () => {
    expect(toSvgPath([{ x: 0, y: -0.04 }, { x: 10.26, y: 3 }], 1)).toBe('M0.0 0.0 L10.3 3.0 Z');
    expect(toSvgPath([])).toBe('');
  });

  it('computes the centroid', () => {
    expect(centroid([{ x: 0, y: 0 }, { x: 2, y: 4 }])).toEqual({ x: 1, y: 2 });
    expect(pointsToSignal([{ x: 1, y: 2 }])).toEqual([{ re: 1, im: 2 }]);
  });
});

describe('one-dimensional series', () => {
  const kinds: WaveKind[] = ['square', 'sawtooth', 'triangle'];

  it('builds the textbook coefficients', () => {
    expect(waveHarmonics('square', 3).map((h) => h.n)).toEqual([1, 3, 5]);
    expect(waveHarmonics('square', 2)[1].amp).toBeCloseTo(4 / (3 * Math.PI), 14);
    expect(waveHarmonics('sawtooth', 3).map((h) => h.amp)).toEqual([2 / Math.PI, -1 / Math.PI, 2 / (3 * Math.PI)]);
    expect(waveHarmonics('triangle', 3).map((h) => Math.sign(h.amp))).toEqual([1, -1, 1]);
  });

  it('converges to the ideal wave away from the jumps', () => {
    const probes: Record<WaveKind, number[]> = {
      square: [0.6, 1.5, 2.4, 3.9, 5.2],
      sawtooth: [-2.6, -1.3, 0.4, 1.9, 2.6],
      triangle: [-3, -1.2, 0, 0.9, 2.2],
    };
    for (const kind of kinds) {
      for (const t of probes[kind])
        expect(partialSum(kind, 4000, t)).toBeCloseTo(idealWave(kind, t), kind === 'triangle' ? 6 : 2);
    }
  });

  it('keeps the ideal waves in range with the right shape', () => {
    expect(idealWave('square', 1)).toBe(1);
    expect(idealWave('square', -1)).toBe(-1);
    expect(idealWave('sawtooth', Math.PI / 2)).toBeCloseTo(0.5, 12);
    expect(idealWave('triangle', Math.PI / 2)).toBeCloseTo(1, 12);
    expect(idealWave('triangle', -Math.PI / 2)).toBeCloseTo(-1, 12);
  });

  it('computes Si(π) and the Gibbs constant', () => {
    expect(sineIntegral(Math.PI)).toBeCloseTo(1.851937051982466, 11);
    expect(gibbsLimit()).toBeCloseTo(0.0894898722, 8);
    expect(2 * (1 + gibbsLimit()) - 1).toBeCloseTo(1.17897974, 7);
  });

  it('shows the square wave overshoot converging to about 1.09 of the 0..1 level', () => {
    const limit = gibbsLimit();
    let previousGap = Infinity;
    for (const k of [1, 2, 5, 10, 25, 100, 400, 1600]) {
      const report = measureOvershoot('square', k);
      // A square wave jumping between 0 and 1 would peak at 1 + overshoot.
      const level01 = 1 + report.overshoot;
      expect(level01).toBeGreaterThan(1);
      const gap = Math.abs(report.overshoot - limit);
      expect(gap).toBeLessThanOrEqual(previousGap + 1e-12);
      previousGap = gap;
      if (k >= 100)
        expect(level01).toBeCloseTo(1.0895, 3);
    }
    expect(1 + measureOvershoot('square', 1600).overshoot).toBeCloseTo(1.0895, 4);
  });

  it('finds the peak next to the jump exactly where the derivative vanishes', () => {
    for (const kind of ['square', 'sawtooth'] as const) {
      for (const k of [3, 8, 20]) {
        const report = measureOvershoot(kind, k);
        const jump = kind === 'square' ? 0 : Math.PI;
        const span = (3 * Math.PI) / k;
        let scanned = -Infinity;
        for (let i = 0; i <= 20000; i += 1) {
          const t = kind === 'square' ? jump + (span * i) / 20000 : jump - (span * i) / 20000;
          scanned = Math.max(scanned, partialSum(kind, k, t));
        }
        expect(report.peak).toBeGreaterThanOrEqual(scanned - 1e-9);
        expect(report.peak).toBeCloseTo(scanned, 6);
      }
    }
  });

  it('has the same limit for the sawtooth and none for the triangle', () => {
    expect(measureOvershoot('sawtooth', 2000).overshoot).toBeCloseTo(gibbsLimit(), 3);
    expect(measureOvershoot('triangle', 50).overshoot).toBe(0);
    expect(measureOvershoot('triangle', 50).peak).toBeLessThanOrEqual(1);
  });
});
