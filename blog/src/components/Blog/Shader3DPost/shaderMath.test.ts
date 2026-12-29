import { describe, expect, it } from 'vitest';
import {
  computeNumericalDivergence,
  computeSchlickFresnel,
  computeSmoothMin,
  createParticleBuffers,
  CURL_DENSITY_COUNTS,
  resetParticleBurst,
  stepParticles,
} from './curlField';

describe('shader3DPost mathematical invariants', () => {
  it('maintains near-zero divergence for the analytical 3D curl velocity field', () => {
    const samplePoints: [number, number, number][] = [
      [0.2, -0.7, 0.4],
      [-1.1, 0.5, 0.9],
      [0.8, 1.3, -0.6],
      [-0.4, -0.9, -1.2],
    ];

    for (const [x, y, z] of samplePoints) {
      const div = computeNumericalDivergence(x, y, z, 1.35, 0.85, 1.2);
      expect(Math.abs(div)).toBeLessThan(1e-4);
    }
  });

  it('satisfies Schlick Fresnel boundary conditions at normal and grazing angles', () => {
    const ior = 1.5;
    const expectedF0 = ((ior - 1) / (ior + 1)) ** 2; // 0.04 for crown glass
    expect(computeSchlickFresnel(1, ior)).toBeCloseTo(expectedF0, 6);
    expect(computeSchlickFresnel(0, ior)).toBeCloseTo(1, 6);
    expect(computeSchlickFresnel(0.5, ior)).toBeGreaterThan(expectedF0);
    expect(computeSchlickFresnel(0.5, ior)).toBeLessThan(1);
  });

  it('keeps polynomial smooth-min bounded below hard min and continuous at equality', () => {
    const k = 0.6;
    expect(computeSmoothMin(0.4, 0.9, k)).toBeLessThanOrEqual(0.4);
    // At a == b, smin(a, a, k) == a - k / 4
    expect(computeSmoothMin(0.5, 0.5, k)).toBeCloseTo(0.5 - k / 4, 6);
    // Far apart distances collapse back to the hard minimum
    expect(computeSmoothMin(0.2, 2.5, k)).toBeCloseTo(0.2, 6);
  });

  it('advances and bursts curl particles within finite bounded coordinates', () => {
    const buffers = createParticleBuffers(CURL_DENSITY_COUNTS['3k']);
    expect(buffers.positions.length).toBe(3000 * 3);

    resetParticleBurst(buffers, true);
    stepParticles(buffers, {
      dt: 0.016,
      time: 0.5,
      frequency: 0.85,
      turbulence: 1.1,
      pointerMode: 'vortex',
      pointerActive: true,
      pointerX: 0.25,
      pointerY: -0.15,
      pointerZ: 0,
      reducedMotion: false,
    });

    for (let i = 0; i < 300; i++) {
      const i3 = i * 3;
      expect(Number.isFinite(buffers.positions[i3])).toBe(true);
      expect(Number.isFinite(buffers.positions[i3 + 1])).toBe(true);
      expect(Number.isFinite(buffers.positions[i3 + 2])).toBe(true);
      const r = Math.hypot(
        buffers.positions[i3],
        buffers.positions[i3 + 1],
        buffers.positions[i3 + 2],
      );
      expect(r).toBeLessThanOrEqual(3.2);
      expect(buffers.speeds[i]).toBeGreaterThanOrEqual(0);
      expect(buffers.speeds[i]).toBeLessThanOrEqual(1);
    }
  });
});
