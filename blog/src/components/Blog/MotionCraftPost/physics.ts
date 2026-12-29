export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface SpringState {
  position: number;
  velocity: number;
}

export type DampingRegime = 'underdamped' | 'critical' | 'overdamped';

export interface Point2D {
  x: number;
  y: number;
}

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FlipInvertDelta {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
}

export interface SnapTarget<T extends string = string> {
  id: T;
  x: number;
  y: number;
}

export interface SheetDetent<T extends string = string> {
  id: T;
  offset: number;
}

export const SPRING_PRESETS: Record<DampingRegime, { label: string; config: SpringConfig }> = {
  underdamped: {
    label: 'Underdamped',
    config: { stiffness: 320, damping: 16, mass: 1 },
  },
  critical: {
    label: 'Critical',
    config: { stiffness: 280, damping: 33.5, mass: 1 },
  },
  overdamped: {
    label: 'Overdamped',
    config: { stiffness: 180, damping: 42, mass: 1 },
  },
};

/**
 * Damping ratio zeta = c / (2 * sqrt(k * m))
 */
export function computeDampingRatio(config: SpringConfig): number {
  const denom = 2 * Math.sqrt(Math.max(1e-6, config.stiffness * config.mass));
  return config.damping / denom;
}

/**
 * Undamped angular frequency omega_n = sqrt(k / m) in rad/s
 */
export function computeNaturalFrequency(config: SpringConfig): number {
  return Math.sqrt(Math.max(1e-6, config.stiffness) / Math.max(1e-6, config.mass));
}

export function classifyDampingRegime(zeta: number): DampingRegime {
  if (zeta < 0.94)
    return 'underdamped';
  if (zeta > 1.08)
    return 'overdamped';
  return 'critical';
}

/**
 * RK4 integration of the damped harmonic oscillator:
 *   m * x'' + c * x' + k * (x - target) = 0
 * Preserves instantaneous velocity across mid-flight target changes.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  config: SpringConfig,
  dtSeconds: number,
): SpringState {
  const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
  if (dt === 0)
    return state;

  const { stiffness: k, damping: c, mass } = config;
  const invMass = 1 / Math.max(0.05, mass);

  const accel = (pos: number, vel: number): number => (-k * (pos - target) - c * vel) * invMass;

  const k1x = state.velocity;
  const k1v = accel(state.position, state.velocity);

  const k2x = state.velocity + 0.5 * dt * k1v;
  const k2v = accel(state.position + 0.5 * dt * k1x, k2x);

  const k3x = state.velocity + 0.5 * dt * k2v;
  const k3v = accel(state.position + 0.5 * dt * k2x, k3x);

  const k4x = state.velocity + dt * k3v;
  const k4v = accel(state.position + dt * k3x, k4x);

  const position = state.position + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  const velocity = state.velocity + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);

  return { position, velocity };
}

export function isSpringSettled(
  state: SpringState,
  target: number,
  posEpsilon = 0.05,
  velEpsilon = 0.25,
): boolean {
  return Math.abs(state.position - target) <= posEpsilon && Math.abs(state.velocity) <= velEpsilon;
}

/**
 * Evaluates a CSS cubic-bezier(x1, y1, x2, y2) timing function at normalized time t in [0, 1].
 * Returns both progress y(t) and instantaneous derivative dy/dt.
 */
export function evaluateCubicBezier(
  t: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { value: number; slope: number } {
  const clamped = Math.min(Math.max(t, 0), 1);
  if (clamped === 0)
    return { value: 0, slope: x1 > 1e-4 ? y1 / x1 : 0 };
  if (clamped === 1)
    return { value: 1, slope: 1 - x2 > 1e-4 ? (1 - y2) / (1 - x2) : 0 };

  const sampleX = (u: number): number => ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleY = (u: number): number => ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;
  const sampleDX = (u: number): number => (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
  const sampleDY = (u: number): number => (3 * (1 - 3 * y2 + 3 * y1) * u + 2 * (3 * y2 - 6 * y1)) * u + 3 * y1;

  // Newton-Raphson with bisection fallback
  let u = clamped;
  for (let i = 0; i < 6; i += 1) {
    const err = sampleX(u) - clamped;
    const dx = sampleDX(u);
    if (Math.abs(err) < 1e-6)
      break;
    if (Math.abs(dx) < 1e-6)
      break;
    u = Math.min(Math.max(u - err / dx, 0), 1);
  }

  let lo = 0;
  let hi = 1;
  if (Math.abs(sampleX(u) - clamped) > 1e-5) {
    for (let i = 0; i < 16; i += 1) {
      u = (lo + hi) * 0.5;
      const x = sampleX(u);
      if (x < clamped)
        lo = u;
      else
        hi = u;
    }
  }

  const dx = Math.max(sampleDX(u), 1e-5);
  return {
    value: sampleY(u),
    slope: sampleDY(u) / dx,
  };
}

/**
 * Apple Fluid Interfaces (WWDC 2018) projected deceleration endpoint:
 *   x_proj = x_0 + (v_0 / 1000) * (d / (1 - d))
 * where v_0 is velocity in px/s and d is per-millisecond deceleration rate (0.998 normal, 0.99 fast).
 */
export function projectDeceleration(
  initialPosition: number,
  velocityPxPerSec: number,
  decelerationRate = 0.998,
): number {
  const d = Math.min(Math.max(decelerationRate, 0.5), 0.9995);
  return initialPosition + (velocityPxPerSec / 1000) * (d / (1 - d));
}

export function projectPoint2D(
  position: Point2D,
  velocity: Point2D,
  decelerationRate = 0.998,
): Point2D {
  return {
    x: projectDeceleration(position.x, velocity.x, decelerationRate),
    y: projectDeceleration(position.y, velocity.y, decelerationRate),
  };
}

export function selectNearestSnapPoint<T extends string>(
  projected: Point2D,
  targets: readonly SnapTarget<T>[],
): SnapTarget<T> {
  if (targets.length === 0)
    throw new Error('targets must be non-empty');

  let best = targets[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const target of targets) {
    const dx = projected.x - target.x;
    const dy = projected.y - target.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = target;
    }
  }
  return best;
}

export function selectSheetDetent<T extends string>(
  projectedOffset: number,
  detents: readonly SheetDetent<T>[],
): SheetDetent<T> {
  if (detents.length === 0)
    throw new Error('detents must be non-empty');

  let best = detents[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const detent of detents) {
    const dist = Math.abs(projectedOffset - detent.offset);
    if (dist < bestDist) {
      bestDist = dist;
      best = detent;
    }
  }
  return best;
}

/**
 * iOS UIScrollView rubber-band resistance:
 *   f(x, d, c) = (x * d * c) / (d + c * x)
 * Monotonic, smooth C^inf, strictly bounded by `dimension` as x -> inf.
 */
export function rubberBand(overshoot: number, dimension: number, constant = 0.55): number {
  const dim = Math.max(1, dimension);
  const c = Math.max(0.01, constant);
  const abs = Math.abs(overshoot);
  const resisted = (abs * dim * c) / (dim + c * abs);
  return overshoot < 0 ? -resisted : resisted;
}

export function rubberBandClamp(
  value: number,
  min: number,
  max: number,
  dimension: number,
  constant = 0.55,
): number {
  if (value < min)
    return min + rubberBand(value - min, dimension, constant);
  if (value > max)
    return max + rubberBand(value - max, dimension, constant);
  return value;
}

export function hardClamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Computes FLIP Invert transform deltas mapping `last` rect visually back onto `first` rect
 * (with transform-origin: top left).
 */
export function computeFlipTransform(first: RectBox, last: RectBox): FlipInvertDelta {
  const safeW = Math.max(1, last.width);
  const safeH = Math.max(1, last.height);
  return {
    dx: first.left - last.left,
    dy: first.top - last.top,
    sx: first.width / safeW,
    sy: first.height / safeH,
  };
}

/**
 * 2D cross-product point-in-triangle test (inclusive of edges) for submenu safe aiming triangle.
 */
export function isPointInTriangle(p: Point2D, a: Point2D, b: Point2D, c: Point2D): boolean {
  const sign = (p1: Point2D, p2: Point2D, p3: Point2D): number =>
    (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);

  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);

  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;

  return !(hasNeg && hasPos);
}

/**
 * Computes magnetic pull offset toward pointer within `radius`, bounded by `maxPull`.
 */
export function computeMagneticOffset(
  pointer: Point2D,
  center: Point2D,
  radius: number,
  maxPull: number,
): Point2D {
  const dx = pointer.x - center.x;
  const dy = pointer.y - center.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || dist >= radius)
    return { x: 0, y: 0 };

  const strength = 1 - dist / radius;
  const eased = strength * (2 - strength);
  const factor = (eased * maxPull) / dist;
  return {
    x: dx * factor,
    y: dy * factor,
  };
}
