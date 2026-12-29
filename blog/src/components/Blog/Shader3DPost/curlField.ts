import type { CurlDensityId, CurlPointerMode } from './types';

export const CURL_DENSITY_COUNTS: Record<CurlDensityId, number> = {
  '3k': 3000,
  '8k': 8000,
  '14k': 14000,
};

export interface CurlStepParams {
  dt: number;
  time: number;
  frequency: number;
  turbulence: number;
  pointerMode: CurlPointerMode;
  pointerActive: boolean;
  pointerX: number;
  pointerY: number;
  pointerZ: number;
  reducedMotion: boolean;
}

export interface ParticleBuffers {
  count: number;
  positions: Float32Array;
  velocities: Float32Array;
  speeds: Float32Array;
  seeds: Float32Array;
}

/**
 * Evaluates an exact analytical curl v = curl(Psi) of a multi-octave 3D vector potential.
 * Because div(curl(Psi)) == 0 identically, particles form incompressible fluid eddies
 * without clumping into artificial sinks or exploding from sources.
 */
export function evaluateCurlVelocity(
  x: number,
  y: number,
  z: number,
  time: number,
  frequency: number,
  turbulence: number,
  out: [number, number, number],
): void {
  const f1 = frequency;
  const f2 = frequency * 2.07;
  const t1 = time * 0.42;
  const t2 = time * 0.78;

  // Octave 1 potential Psi_1 = (sin(f1*y + t1) + cos(f1*z - t1), sin(f1*z + t1) + cos(f1*x - t1), sin(f1*x + t1) + cos(f1*y - t1))
  // dPsi1_z/dy - dPsi1_y/dz
  const vx1 = (-f1 * Math.sin(f1 * y - t1)) - (f1 * Math.cos(f1 * z + t1));
  const vy1 = (-f1 * Math.sin(f1 * z - t1)) - (f1 * Math.cos(f1 * x + t1));
  const vz1 = (-f1 * Math.sin(f1 * x - t1)) - (f1 * Math.cos(f1 * y + t1));

  // Rotated Octave 2 potential for rich multi-scale swirl (still exact analytical curl)
  // Using orthogonal rotated coordinates (u, v, w) with det = +1 preserves divergence-free curl
  const rx = 0.8 * x - 0.6 * y;
  const ry = 0.6 * x + 0.8 * y;
  const rz = z;

  const du = (-f2 * Math.sin(f2 * ry + t2)) - (f2 * Math.cos(f2 * rz - t2));
  const dv = (-f2 * Math.sin(f2 * rz + t2)) - (f2 * Math.cos(f2 * rx - t2));
  const dw = (-f2 * Math.sin(f2 * rx + t2)) - (f2 * Math.cos(f2 * ry - t2));

  // Rotate octave 2 curl back to world axes
  const vx2 = 0.8 * du + 0.6 * dv;
  const vy2 = -0.6 * du + 0.8 * dv;
  const vz2 = dw;

  const w2 = 0.42 * turbulence;
  out[0] = (vx1 + vx2 * w2) * 0.65;
  out[1] = (vy1 + vy2 * w2) * 0.65;
  out[2] = (vz1 + vz2 * w2) * 0.65;
}

/**
 * Computes numerical divergence (dvx/dx + dvy/dy + dvz/dz) for verification and tests.
 */
export function computeNumericalDivergence(
  x: number,
  y: number,
  z: number,
  time: number,
  frequency: number,
  turbulence: number,
  eps = 1e-4,
): number {
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [0, 0, 0];

  evaluateCurlVelocity(x + eps, y, z, time, frequency, turbulence, a);
  evaluateCurlVelocity(x - eps, y, z, time, frequency, turbulence, b);
  const dvxDx = (a[0] - b[0]) / (2 * eps);

  evaluateCurlVelocity(x, y + eps, z, time, frequency, turbulence, a);
  evaluateCurlVelocity(x, y - eps, z, time, frequency, turbulence, b);
  const dvyDy = (a[1] - b[1]) / (2 * eps);

  evaluateCurlVelocity(x, y, z + eps, time, frequency, turbulence, a);
  evaluateCurlVelocity(x, y, z - eps, time, frequency, turbulence, b);
  const dvzDz = (a[2] - b[2]) / (2 * eps);

  return dvxDx + dvyDy + dvzDz;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

export function createParticleBuffers(count: number): ParticleBuffers {
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const seeds = new Float32Array(count);

  const buffers: ParticleBuffers = { count, positions, velocities, speeds, seeds };
  resetParticleBurst(buffers, false);
  return buffers;
}

export function resetParticleBurst(buffers: ParticleBuffers, explosive = true): void {
  const { count, positions, velocities, speeds, seeds } = buffers;
  for (let i = 0; i < count; i++) {
    const s1 = seededRandom(i * 1.13 + (explosive ? 91.7 : 3.1));
    const s2 = seededRandom(i * 2.71 + (explosive ? 17.3 : 7.9));
    const s3 = seededRandom(i * 4.19 + (explosive ? 43.2 : 11.4));

    const theta = s1 * Math.PI * 2;
    const phi = Math.acos(2 * s2 - 1);
    const radius = explosive ? 0.25 + s3 * 0.55 : 0.75 + Math.cbrt(s3) * 1.75;

    const sinPhi = Math.sin(phi);
    const nx = sinPhi * Math.cos(theta);
    const ny = Math.cos(phi);
    const nz = sinPhi * Math.sin(theta);

    const i3 = i * 3;
    positions[i3] = nx * radius;
    positions[i3 + 1] = ny * radius;
    positions[i3 + 2] = nz * radius;

    const burstSpeed = explosive ? 2.4 + s1 * 2.2 : 0.25;
    velocities[i3] = nx * burstSpeed;
    velocities[i3 + 1] = ny * burstSpeed;
    velocities[i3 + 2] = nz * burstSpeed;

    speeds[i] = explosive ? 0.9 : 0.35 + s2 * 0.35;
    seeds[i] = s3;
  }
}

export function stepParticles(buffers: ParticleBuffers, params: CurlStepParams): void {
  const { count, positions, velocities, speeds } = buffers;
  const {
    dt,
    time,
    frequency,
    turbulence,
    pointerMode,
    pointerActive,
    pointerX,
    pointerY,
    pointerZ,
    reducedMotion,
  } = params;

  const stepDt = reducedMotion ? dt * 0.12 : dt;
  const curlOut: [number, number, number] = [0, 0, 0];
  const boundaryRadius = 3.1;
  const damping = Math.exp(-stepDt * 3.4);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    let x = positions[i3];
    let y = positions[i3 + 1];
    let z = positions[i3 + 2];

    evaluateCurlVelocity(x, y, z, time, frequency, turbulence, curlOut);

    let vx = velocities[i3] * damping + curlOut[0] * (1 - damping) * 1.35;
    let vy = velocities[i3 + 1] * damping + curlOut[1] * (1 - damping) * 1.35;
    let vz = velocities[i3 + 2] * damping + curlOut[2] * (1 - damping) * 1.35;

    // Gentle centering spring keeps the swarm cohesive in frame
    const distSq = x * x + y * y + z * z;
    if (distSq > 2.2) {
      const pull = (distSq - 2.2) * 0.24 * stepDt;
      vx -= x * pull;
      vy -= y * pull;
      vz -= z * pull;
    }

    if (pointerActive) {
      const dx = pointerX - x;
      const dy = pointerY - y;
      const dz = pointerZ - z;
      const d2 = dx * dx + dy * dy + dz * dz + 0.16;
      const falloff = Math.min(4.5, 2.1 / d2);

      if (pointerMode === 'attract') {
        vx += dx * falloff * stepDt * 3.6;
        vy += dy * falloff * stepDt * 3.6;
        vz += dz * falloff * stepDt * 3.6;
      }
      else if (pointerMode === 'repel') {
        vx -= dx * falloff * stepDt * 4.8;
        vy -= dy * falloff * stepDt * 4.8;
        vz -= dz * falloff * stepDt * 4.8;
      }
      else {
        // Vortex: tangential swirl around Z-axis + gentle inward spiral
        const tx = -dy;
        const ty = dx;
        vx += (tx * 4.4 + dx * 1.35) * falloff * stepDt;
        vy += (ty * 4.4 + dy * 1.35) * falloff * stepDt;
        vz += dz * 1.1 * falloff * stepDt;
      }
    }

    x += vx * stepDt;
    y += vy * stepDt;
    z += vz * stepDt;

    // Softly respawn escaped particles near an inner shell
    const newDistSq = x * x + y * y + z * z;
    if (newDistSq > boundaryRadius * boundaryRadius) {
      const inv = 0.72 / Math.sqrt(newDistSq);
      x *= -inv;
      y *= -inv;
      z *= -inv;
      vx *= 0.35;
      vy *= 0.35;
      vz *= 0.35;
    }

    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    velocities[i3] = vx;
    velocities[i3 + 1] = vy;
    velocities[i3 + 2] = vz;

    const speedMag = Math.sqrt(vx * vx + vy * vy + vz * vz);
    speeds[i] = Math.min(1, speedMag / 2.65);
  }
}

/** Pure helper mirroring Lab 1 Schlick Fresnel formula for unit tests. */
export function computeSchlickFresnel(cosTheta: number, ior: number): number {
  const clamped = Math.max(0, Math.min(1, cosTheta));
  const f0 = ((ior - 1) / (ior + 1)) ** 2;
  return f0 + (1 - f0) * ((1 - clamped) ** 5);
}

/** Pure helper mirroring Lab 2 polynomial smooth-min for unit tests. */
export function computeSmoothMin(a: number, b: number, k: number): number {
  const kk = Math.max(k, 1e-4);
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / kk));
  return b * (1 - h) + a * h - kk * h * (1 - h);
}
