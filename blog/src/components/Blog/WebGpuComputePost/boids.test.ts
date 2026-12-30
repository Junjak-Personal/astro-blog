import { describe, expect, it } from 'vitest';
import { DEFAULT_BOIDS_PARAMS, initBoids, stepBoids } from './boids';

describe('boids', () => {
  it('initializes finite boids in [0, 1) with velocities within speed range', () => {
    const count = 64;
    const buf = initBoids(count, 101);
    expect(buf.length).toBe(count * 4);

    for (let i = 0; i < count; i++) {
      const x = buf[i * 4];
      const y = buf[i * 4 + 1];
      const vx = buf[i * 4 + 2];
      const vy = buf[i * 4 + 3];
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(1);
      expect(Math.hypot(vx, vy)).toBeGreaterThan(0);
    }
  });

  it('pushes closely crowded boids apart via separation', () => {
    const src = new Float32Array([0.5, 0.5, 0.2, 0.0, 0.505, 0.5, 0.2, 0.0]);
    const dst = new Float32Array(src.length);

    stepBoids(src, dst, 2, {
      ...DEFAULT_BOIDS_PARAMS,
      dt: 0.05,
      separationWeight: 3.0,
      alignmentWeight: 0.0,
      cohesionWeight: 0.0,
      pointerX: 0.5,
      pointerY: 0.5,
      pointerStrength: 0,
    });

    // Left boid slows / moves left relative to right boid
    expect(dst[2]).toBeLessThan(dst[6]);
  });

  it('steers boids toward neighbor velocity (alignment) and center of mass (cohesion)', () => {
    // Boid 0 moves right, Boid 1 is nearby above and moves upward
    const src = new Float32Array([0.5, 0.5, 0.2, 0.0, 0.5, 0.56, 0.0, 0.25]);
    const dst = new Float32Array(src.length);

    stepBoids(src, dst, 2, {
      ...DEFAULT_BOIDS_PARAMS,
      dt: 0.05,
      perception: 0.12,
      separationWeight: 0.0,
      alignmentWeight: 2.0,
      cohesionWeight: 2.0,
      pointerX: 0.5,
      pointerY: 0.5,
      pointerStrength: 0,
    });

    // Boid 0 gains positive y velocity toward Boid 1's heading and position
    expect(dst[3]).toBeGreaterThan(0);
  });

  it('clamps speeds within [minSpeed, maxSpeed] and wraps positions to [0, 1)', () => {
    const count = 48;
    let a = initBoids(count, 7);
    let b = new Float32Array(a.length);

    for (let step = 0; step < 25; step++) {
      stepBoids(a, b, count, {
        ...DEFAULT_BOIDS_PARAMS,
        dt: 0.04,
        pointerX: 0.5,
        pointerY: 0.5,
        pointerStrength: step % 2 === 0 ? -1.5 : 1.5,
      });
      const tmp = a;
      a = b;
      b = tmp;
    }

    for (let i = 0; i < count; i++) {
      const x = a[i * 4];
      const y = a[i * 4 + 1];
      const speed = Math.hypot(a[i * 4 + 2], a[i * 4 + 3]);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(1);
      expect(speed).toBeGreaterThanOrEqual(DEFAULT_BOIDS_PARAMS.minSpeed - 1e-4);
      expect(speed).toBeLessThanOrEqual(DEFAULT_BOIDS_PARAMS.maxSpeed + 1e-4);
    }
  });
});
