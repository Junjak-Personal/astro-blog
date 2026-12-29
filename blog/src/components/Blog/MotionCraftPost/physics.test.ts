import { describe, expect, it } from 'vitest';
import {
  classifyDampingRegime,
  computeDampingRatio,
  computeFlipTransform,
  computeMagneticOffset,
  computeNaturalFrequency,
  evaluateCubicBezier,
  hardClamp,
  isPointInTriangle,
  isSpringSettled,
  projectDeceleration,
  projectPoint2D,
  rubberBand,
  rubberBandClamp,
  selectNearestSnapPoint,
  selectSheetDetent,
  SPRING_PRESETS,
  stepSpring,
} from './physics';

describe('motionCraftPost physics kernel', () => {
  describe('damped harmonic oscillator', () => {
    it('classifies underdamped, critical, and overdamped regimes from zeta', () => {
      const under = computeDampingRatio(SPRING_PRESETS.underdamped.config);
      const crit = computeDampingRatio(SPRING_PRESETS.critical.config);
      const over = computeDampingRatio(SPRING_PRESETS.overdamped.config);

      expect(under).toBeLessThan(0.94);
      expect(crit).toBeGreaterThanOrEqual(0.94);
      expect(crit).toBeLessThanOrEqual(1.08);
      expect(over).toBeGreaterThan(1.08);

      expect(classifyDampingRegime(under)).toBe('underdamped');
      expect(classifyDampingRegime(crit)).toBe('critical');
      expect(classifyDampingRegime(over)).toBe('overdamped');
      expect(computeNaturalFrequency({ stiffness: 400, damping: 20, mass: 1 })).toBeCloseTo(20, 5);
    });

    it('converges to target and preserves velocity across mid-flight target interruption', () => {
      const cfg = SPRING_PRESETS.underdamped.config;
      let state = { position: 0, velocity: 0 };

      // Move toward 100 for 120ms
      for (let i = 0; i < 12; i += 1) {
        state = stepSpring(state, 100, cfg, 0.01);
      }
      const midVelocity = state.velocity;
      expect(midVelocity).toBeGreaterThan(200);

      // Interrupt: flip target back to 0 — immediate step must preserve forward inertia (not kink to negative instantly)
      const next = stepSpring(state, 0, cfg, 0.008);
      expect(next.velocity).toBeGreaterThan(0);
      expect(next.velocity).toBeLessThan(midVelocity);
      expect(next.position).toBeGreaterThan(state.position);

      // Continue until settled at 0
      let settled = next;
      for (let i = 0; i < 400; i += 1) {
        settled = stepSpring(settled, 0, cfg, 0.01);
      }
      expect(isSpringSettled(settled, 0)).toBe(true);
      expect(settled.position).toBeCloseTo(0, 1);
    });
  });

  describe('cubic-bezier evaluator', () => {
    it('evaluates endpoints and monotonic interior values for ease-out curve', () => {
      expect(evaluateCubicBezier(0, 0.22, 1, 0.36, 1).value).toBe(0);
      expect(evaluateCubicBezier(1, 0.22, 1, 0.36, 1).value).toBe(1);
      const q1 = evaluateCubicBezier(0.25, 0.22, 1, 0.36, 1);
      const mid = evaluateCubicBezier(0.5, 0.22, 1, 0.36, 1);
      expect(q1.value).toBeGreaterThan(0.5);
      expect(mid.value).toBeGreaterThan(q1.value);
      expect(q1.slope).toBeGreaterThan(mid.slope);
    });
  });

  describe('velocity projection and snap selection', () => {
    it('matches Apple Fluid Interfaces deceleration formula', () => {
      // x0 = 100, v0 = 1000 px/s, d = 0.998 -> 100 + 1 * (0.998 / 0.002) = 599
      expect(projectDeceleration(100, 1000, 0.998)).toBeCloseTo(599, 4);
      // Fast deceleration d = 0.99 -> 100 + 1 * (0.99 / 0.01) = 199
      expect(projectDeceleration(100, 1000, 0.99)).toBeCloseTo(199, 4);
      expect(projectDeceleration(50, 0, 0.998)).toBe(50);
    });

    it('selects the destination corner based on projected endpoint rather than raw release point', () => {
      const corners = [
        { id: 'tl', x: 20, y: 20 },
        { id: 'tr', x: 300, y: 20 },
        { id: 'bl', x: 20, y: 200 },
        { id: 'br', x: 300, y: 200 },
      ] as const;

      // Released near top-left (60, 40) but flicked briskly down-right
      const projected = projectPoint2D({ x: 60, y: 40 }, { x: 700, y: 500 }, 0.998);
      const chosen = selectNearestSnapPoint(projected, corners);
      expect(chosen.id).toBe('br');
    });

    it('selects bottom sheet detent from projected vertical offset', () => {
      const detents = [
        { id: 'expanded', offset: 0 },
        { id: 'half', offset: 140 },
        { id: 'collapsed', offset: 250 },
      ] as const;

      // Near half (120) flicked upward (-600 px/s) -> projects past 0 -> expanded
      const projUp = projectDeceleration(120, -600, 0.997);
      expect(selectSheetDetent(projUp, detents).id).toBe('expanded');

      // Near half (150) flicked downward (+600 px/s) -> collapsed
      const projDown = projectDeceleration(150, 600, 0.997);
      expect(selectSheetDetent(projDown, detents).id).toBe('collapsed');
    });
  });

  describe('rubber-banding and clamping', () => {
    it('is monotonic, odd-symmetric, and asymptotically bounded by dimension', () => {
      const dim = 120;
      const r1 = rubberBand(20, dim, 0.55);
      const r2 = rubberBand(100, dim, 0.55);
      const r3 = rubberBand(5000, dim, 0.55);

      expect(r1).toBeGreaterThan(0);
      expect(r1).toBeLessThan(20);
      expect(r2).toBeGreaterThan(r1);
      expect(r3).toBeGreaterThan(r2);
      expect(r3).toBeLessThan(dim);
      expect(rubberBand(-40, dim, 0.55)).toBeCloseTo(-rubberBand(40, dim, 0.55), 8);
    });

    it('passes interior values untouched and resists outside bounds', () => {
      expect(rubberBandClamp(50, 0, 100, 80)).toBe(50);
      expect(rubberBandClamp(140, 0, 100, 80)).toBeGreaterThan(100);
      expect(rubberBandClamp(140, 0, 100, 80)).toBeLessThan(140);
      expect(hardClamp(140, 0, 100)).toBe(100);
      expect(hardClamp(-25, 0, 100)).toBe(0);
    });
  });

  describe('fLIP delta, aiming triangle, and magnetic offset', () => {
    it('computes exact FLIP invert transform mapping last back to first', () => {
      const delta = computeFlipTransform(
        { left: 20, top: 10, width: 100, height: 40 },
        { left: 70, top: 90, width: 200, height: 80 },
      );
      expect(delta.dx).toBe(-50);
      expect(delta.dy).toBe(-80);
      expect(delta.sx).toBeCloseTo(0.5, 6);
      expect(delta.sy).toBeCloseTo(0.5, 6);
    });

    it('detects points inside and outside the safe aiming triangle', () => {
      const cursor = { x: 100, y: 100 };
      const topCorner = { x: 200, y: 20 };
      const bottomCorner = { x: 200, y: 220 };

      expect(isPointInTriangle({ x: 160, y: 110 }, cursor, topCorner, bottomCorner)).toBe(true);
      expect(isPointInTriangle({ x: 150, y: 190 }, cursor, topCorner, bottomCorner)).toBe(false);
      expect(isPointInTriangle({ x: 60, y: 100 }, cursor, topCorner, bottomCorner)).toBe(false);
    });

    it('computes zero pull outside radius and bounded pull inside radius', () => {
      expect(computeMagneticOffset({ x: 200, y: 0 }, { x: 0, y: 0 }, 80, 14)).toEqual({ x: 0, y: 0 });
      const pull = computeMagneticOffset({ x: 30, y: 0 }, { x: 0, y: 0 }, 80, 14);
      expect(pull.x).toBeGreaterThan(0);
      expect(pull.x).toBeLessThanOrEqual(14);
      expect(pull.y).toBeCloseTo(0, 6);
    });
  });
});
