import type {
  Complex,
  FourierTerm,
  Harmonic,
  OvershootReport,
  PathAnalysis,
  Point,
  WaveKind,
} from './types';

export const TAU = Math.PI * 2;

/* -------------------------------------------------------------------------------------------------
 * Path utilities
 * ---------------------------------------------------------------------------------------------- */

export function pathLength(points: readonly Point[], closed = true): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1)
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  if (closed && points.length > 1) {
    const last = points[points.length - 1];
    total += Math.hypot(points[0].x - last.x, points[0].y - last.y);
  }
  return total;
}

/**
 * Resamples a polyline into `count` points spaced evenly along its arc length. A closed path puts
 * the first sample on the first vertex and spaces samples by `length / count`, so the segment that
 * closes the loop is treated like any other. An open path spans both end points.
 */
export function resamplePath(points: readonly Point[], count: number, closed = true): Point[] {
  if (count <= 0 || points.length === 0)
    return [];

  const loop = closed && points.length > 1 ? [...points, points[0]] : points;
  const cumulative = new Float64Array(loop.length);
  for (let i = 1; i < loop.length; i += 1)
    cumulative[i] = cumulative[i - 1] + Math.hypot(loop[i].x - loop[i - 1].x, loop[i].y - loop[i - 1].y);

  const total = cumulative[loop.length - 1];
  if (total === 0)
    return Array.from({ length: count }, () => ({ x: points[0].x, y: points[0].y }));

  const step = closed ? total / count : count > 1 ? total / (count - 1) : 0;
  const out: Point[] = [];
  let segment = 0;
  for (let i = 0; i < count; i += 1) {
    const target = Math.min(i * step, total);
    while (segment < loop.length - 2 && cumulative[segment + 1] < target)
      segment += 1;
    const span = cumulative[segment + 1] - cumulative[segment];
    const u = span > 0 ? (target - cumulative[segment]) / span : 0;
    out.push({
      x: loop[segment].x + (loop[segment + 1].x - loop[segment].x) * u,
      y: loop[segment].y + (loop[segment + 1].y - loop[segment].y) * u,
    });
  }
  return out;
}

export function centroid(points: readonly Point[]): Point {
  if (points.length === 0)
    return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

export function pointsToSignal(points: readonly Point[]): Complex[] {
  return points.map((p) => ({ re: p.x, im: p.y }));
}

/* -------------------------------------------------------------------------------------------------
 * Transforms. Both use the 1/N convention, X_k = (1/N) Σ x_n e^{−2πi·kn/N}, so that X_k is directly
 * the radius and phase of the k-th circle and x_n = Σ X_k e^{+2πi·kn/N}.
 * ---------------------------------------------------------------------------------------------- */

export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function dft(signal: readonly Complex[]): Complex[] {
  const n = signal.length;
  if (n === 0)
    return [];
  const cos = new Float64Array(n);
  const sin = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    cos[i] = Math.cos((TAU * i) / n);
    sin[i] = Math.sin((TAU * i) / n);
  }

  const out: Complex[] = [];
  for (let k = 0; k < n; k += 1) {
    let re = 0;
    let im = 0;
    for (let j = 0; j < n; j += 1) {
      const idx = (k * j) % n;
      // x · e^{−iθ} = (xr + i·xi)(cos θ − i·sin θ)
      re += signal[j].re * cos[idx] + signal[j].im * sin[idx];
      im += signal[j].im * cos[idx] - signal[j].re * sin[idx];
    }
    out.push({ re: re / n, im: im / n });
  }
  return out;
}

export function fft(signal: readonly Complex[]): Complex[] {
  const n = signal.length;
  if (n === 0)
    return [];
  if (!isPowerOfTwo(n))
    throw new RangeError(`fft needs a power-of-two length, received ${n}`);

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i += 1) {
    let rev = 0;
    for (let b = 0; b < bits; b += 1)
      rev |= ((i >> b) & 1) << (bits - 1 - b);
    re[rev] = signal[i].re;
    im[rev] = signal[i].im;
  }

  const twiddleCos = new Float64Array(n / 2);
  const twiddleSin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) {
    twiddleCos[i] = Math.cos((TAU * i) / n);
    twiddleSin[i] = -Math.sin((TAU * i) / n);
  }

  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const stride = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = twiddleCos[k * stride];
        const wi = twiddleSin[k * stride];
        const a = start + k;
        const b = a + half;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }

  const out: Complex[] = [];
  for (let i = 0; i < n; i += 1)
    out.push({ re: re[i] / n, im: im[i] / n });
  return out;
}

/* -------------------------------------------------------------------------------------------------
 * Terms
 * ---------------------------------------------------------------------------------------------- */

export function makeTerm(freq: number, re: number, im: number): FourierTerm {
  return { freq, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) };
}

/** Maps DFT bin k to a signed frequency: the upper half of the bins are the negative frequencies. */
export function binToFrequency(k: number, n: number): number {
  return k < Math.ceil(n / 2) ? k : k - n;
}

export function spectrumToTerms(spectrum: readonly Complex[]): FourierTerm[] {
  const n = spectrum.length;
  return spectrum.map((c, k) => makeTerm(binToFrequency(k, n), c.re, c.im));
}

/**
 * Strongest first. Equal amplitudes (a symmetric shape produces many) fall back to the lower |f|, then
 * the positive frequency, so the order never depends on floating point noise.
 */
export function sortByAmplitude(terms: readonly FourierTerm[]): FourierTerm[] {
  const key = (t: FourierTerm) => Math.round(t.amp * 1e9);
  return [...terms].sort((a, b) => {
    const diff = key(b) - key(a);
    if (diff !== 0)
      return diff;
    const byOrder = Math.abs(a.freq) - Math.abs(b.freq);
    if (byOrder !== 0)
      return byOrder;
    return b.freq - a.freq;
  });
}

export function analyzePath(points: readonly Point[], count: number): PathAnalysis {
  const resampled = resamplePath(points, count, true);
  const center = centroid(resampled);
  const samples = resampled.map((p) => ({ x: p.x - center.x, y: p.y - center.y }));
  const signal = pointsToSignal(samples);
  const spectrum = isPowerOfTwo(count) ? fft(signal) : dft(signal);
  const raw = spectrumToTerms(spectrum);
  // Floating point noise (a zero DC term comes out near 1e-16, and differs between JS engines) is
  // snapped to exact zero so the result, and anything rendered from it, is reproducible.
  const strongest = raw.reduce((max, t) => Math.max(max, t.amp), 0);
  const floor = strongest * 1e-12;
  const terms = sortByAmplitude(raw.map((t) => (t.amp < floor ? makeTerm(t.freq, 0, 0) : t)));
  let power = 0;
  for (const t of terms)
    power += t.amp * t.amp;
  return { count, center, samples, terms, rmsRadius: Math.sqrt(power) };
}

/**
 * The terms that are drawn: the strongest `k`, with per-frequency overrides on top. An override of
 * `true` forces a term on even when it ranks below `k`, `false` forces a strong one off.
 */
export function selectActiveTerms(
  terms: readonly FourierTerm[],
  k: number,
  overrides?: ReadonlyMap<number, boolean>,
): FourierTerm[] {
  const out: FourierTerm[] = [];
  for (let rank = 0; rank < terms.length; rank += 1) {
    const forced = overrides?.get(terms[rank].freq);
    if (forced ?? rank < k)
      out.push(terms[rank]);
  }
  return out;
}

/* -------------------------------------------------------------------------------------------------
 * Evaluation
 * ---------------------------------------------------------------------------------------------- */

/** Σ c_f · e^{2πi·f·t} over the given terms, for t in cycles. */
export function evaluateTerms(terms: readonly FourierTerm[], t: number): Point {
  let x = 0;
  let y = 0;
  for (const term of terms) {
    const angle = TAU * term.freq * t;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    x += term.re * c - term.im * s;
    y += term.re * s + term.im * c;
  }
  return { x, y };
}

export function reconstructPath(terms: readonly FourierTerm[], count: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < count; i += 1)
    out.push(evaluateTerms(terms, i / count));
  return out;
}

/**
 * Evaluates the curve at `count` times t0, t0+dt, … into an interleaved x,y buffer. Each term is
 * advanced by a fixed rotation instead of calling sin and cos per sample.
 */
export function sampleCurve(
  terms: readonly FourierTerm[],
  t0: number,
  dt: number,
  count: number,
  out?: Float64Array,
): Float64Array {
  const buffer = out && out.length >= count * 2 ? out : new Float64Array(count * 2);
  buffer.fill(0, 0, count * 2);
  for (const term of terms) {
    const start = TAU * term.freq * t0;
    const step = TAU * term.freq * dt;
    const cos0 = Math.cos(start);
    const sin0 = Math.sin(start);
    let cr = term.re * cos0 - term.im * sin0;
    let ci = term.re * sin0 + term.im * cos0;
    const rr = Math.cos(step);
    const ri = Math.sin(step);
    for (let s = 0; s < count; s += 1) {
      buffer[2 * s] += cr;
      buffer[2 * s + 1] += ci;
      const nr = cr * rr - ci * ri;
      ci = cr * ri + ci * rr;
      cr = nr;
    }
  }
  return buffer;
}

/** Centres of the chained circles: entry j is where circle j is attached, the last entry is the pen. */
export function chainPositions(terms: readonly FourierTerm[], t: number, out?: Float64Array): Float64Array {
  const size = (terms.length + 1) * 2;
  const buffer = out && out.length >= size ? out : new Float64Array(size);
  let x = 0;
  let y = 0;
  buffer[0] = 0;
  buffer[1] = 0;
  for (let j = 0; j < terms.length; j += 1) {
    const term = terms[j];
    const angle = TAU * term.freq * t;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    x += term.re * c - term.im * s;
    y += term.re * s + term.im * c;
    buffer[2 * j + 2] = x;
    buffer[2 * j + 3] = y;
  }
  return buffer;
}

/** Interpolates two sets of terms frequency by frequency; a missing frequency counts as zero. */
export function blendTerms(from: readonly FourierTerm[], to: readonly FourierTerm[], u: number): FourierTerm[] {
  if (u <= 0)
    return [...from];
  if (u >= 1)
    return [...to];

  const fromByFreq = new Map<number, FourierTerm>();
  for (const term of from)
    fromByFreq.set(term.freq, term);

  const out: FourierTerm[] = [];
  const seen = new Set<number>();
  for (const term of to) {
    const before = fromByFreq.get(term.freq);
    out.push(makeTerm(
      term.freq,
      (before ? before.re : 0) * (1 - u) + term.re * u,
      (before ? before.im : 0) * (1 - u) + term.im * u,
    ));
    seen.add(term.freq);
  }
  for (const term of from) {
    if (!seen.has(term.freq))
      out.push(makeTerm(term.freq, term.re * (1 - u), term.im * (1 - u)));
  }
  out.sort((a, b) => b.amp - a.amp);
  return out;
}

/* -------------------------------------------------------------------------------------------------
 * Error
 * ---------------------------------------------------------------------------------------------- */

/**
 * RMS distance between the original samples and the curve rebuilt from `active`, measured at the
 * sample instants. Slow (O(N·K)) but independent of the spectrum, so it checks `rmsErrorSpectral`.
 */
export function rmsErrorDirect(samples: readonly Point[], active: readonly FourierTerm[]): number {
  const n = samples.length;
  if (n === 0)
    return 0;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const p = evaluateTerms(active, i / n);
    sum += (p.x - samples[i].x) ** 2 + (p.y - samples[i].y) ** 2;
  }
  return Math.sqrt(sum / n);
}

/**
 * The same error from Parseval's theorem: the mean squared error is the power of the discarded
 * terms. Summing only those terms avoids the cancellation of "total minus kept".
 */
export function rmsErrorSpectral(terms: readonly FourierTerm[], active: readonly FourierTerm[]): number {
  const kept = new Set<number>();
  for (const term of active)
    kept.add(term.freq);
  let dropped = 0;
  for (const term of terms) {
    if (!kept.has(term.freq))
      dropped += term.amp * term.amp;
  }
  return Math.sqrt(dropped);
}

/** Error after keeping the strongest 0, 1, 2 … N terms, from one reverse pass. */
export function rmsErrorByCount(terms: readonly FourierTerm[]): number[] {
  const out = Array.from<number>({ length: terms.length + 1 });
  let tail = 0;
  out[terms.length] = 0;
  for (let k = terms.length - 1; k >= 0; k -= 1) {
    tail += terms[k].amp * terms[k].amp;
    out[k] = Math.sqrt(tail);
  }
  return out;
}

export function toSvgPath(points: readonly Point[], decimals = 1): string {
  if (points.length === 0)
    return '';
  const fmt = (v: number) => {
    const text = v.toFixed(decimals);
    return text === '-0.0' || text === '-0' ? text.slice(1) : text;
  };
  const parts = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p.x)} ${fmt(p.y)}`);
  return `${parts.join(' ')} Z`;
}

/* -------------------------------------------------------------------------------------------------
 * One-dimensional waves. Each is a sine series f(t) = Σ amp · sin(n·t) with period 2π and range ±1.
 * ---------------------------------------------------------------------------------------------- */

/** The first `count` terms of the series, in the order they are stacked. */
export function waveHarmonics(kind: WaveKind, count: number): Harmonic[] {
  const out: Harmonic[] = [];
  for (let i = 0; i < count; i += 1) {
    if (kind === 'square') {
      const n = 2 * i + 1;
      out.push({ n, amp: 4 / (Math.PI * n) });
    }
    else if (kind === 'sawtooth') {
      const n = i + 1;
      out.push({ n, amp: ((n % 2 === 1 ? 1 : -1) * 2) / (Math.PI * n) });
    }
    else {
      const n = 2 * i + 1;
      out.push({ n, amp: ((i % 2 === 0 ? 1 : -1) * 8) / (Math.PI * Math.PI * n * n) });
    }
  }
  return out;
}

/** Value of the series truncated after `count` terms. */
export function partialSum(kind: WaveKind, count: number, t: number): number {
  let sum = 0;
  for (const h of waveHarmonics(kind, count))
    sum += h.amp * Math.sin(h.n * t);
  return sum;
}

/** The function the series converges to. */
export function idealWave(kind: WaveKind, t: number): number {
  const wrapped = ((t % TAU) + TAU) % TAU;
  if (kind === 'square') {
    if (wrapped === 0 || wrapped === Math.PI)
      return 0;
    return wrapped < Math.PI ? 1 : -1;
  }
  if (kind === 'sawtooth') {
    const centered = wrapped > Math.PI ? wrapped - TAU : wrapped;
    return centered / Math.PI;
  }
  return (2 / Math.PI) * Math.asin(Math.sin(t));
}

/** Highest harmonic order n in the first `count` terms. */
export function highestHarmonic(kind: WaveKind, count: number): number {
  if (count <= 0)
    return 0;
  return kind === 'sawtooth' ? count : 2 * count - 1;
}

/** Si(x) = ∫₀ˣ sin(u)/u du, by Simpson's rule (the integrand is smooth, so this is far more than enough). */
export function sineIntegral(x: number): number {
  const steps = 4000;
  const h = x / steps;
  const f = (u: number) => (u === 0 ? 1 : Math.sin(u) / u);
  let sum = f(0) + f(x);
  for (let i = 1; i < steps; i += 1)
    sum += f(i * h) * (i % 2 === 1 ? 4 : 2);
  return (sum * h) / 3;
}

/** Limit of the overshoot as a fraction of the jump: Si(π)/π − 1/2 ≈ 0.08949. */
export function gibbsLimit(): number {
  return sineIntegral(Math.PI) / Math.PI - 0.5;
}

/**
 * The highest point of the partial sum next to a jump. For the square wave the derivative of the
 * partial sum is (4/π)·sin(2Kt)/(2·sin t), which first vanishes at t = π/(2K). For the sawtooth,
 * with s = π − t, it vanishes at s = π/(K+1). Both are evaluated exactly, not scanned for.
 * The triangle wave is continuous, so there is nothing to overshoot.
 */
export function measureOvershoot(kind: WaveKind, count: number): OvershootReport {
  const k = Math.max(1, Math.floor(count));
  if (kind === 'triangle') {
    const peak = partialSum('triangle', k, Math.PI / 2);
    return { location: Math.PI / 2, peak, overshoot: Math.max(0, peak - 1) / 2 };
  }
  const location = kind === 'square' ? Math.PI / (2 * k) : Math.PI - Math.PI / (k + 1);
  const peak = partialSum(kind, k, location);
  return { location, peak, overshoot: (peak - 1) / 2 };
}
