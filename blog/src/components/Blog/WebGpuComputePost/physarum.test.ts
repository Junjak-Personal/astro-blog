import { describe, expect, it } from 'vitest';
import {
  dropFoodSpot,
  initPhysarumAgents,
  PHYSARUM_PRESETS,
  stepPhysarumAgents,
  stepPhysarumDiffuse,
} from './physarum';

describe('physarum', () => {
  it('steers an agent left when left sensor smells stronger pheromone', () => {
    const w = 40;
    const h = 40;
    const trail = new Float32Array(w * h);
    const deposit = new Float32Array(w * h);
    // Single agent at (20, 20) facing angle = 0 (+x)
    const agents = new Float32Array([20, 20, 0, 0]);
    const params = { ...PHYSARUM_PRESETS.veins, sensorAngleDeg: 45, sensorDist: 6, turnAngleDeg: 30 };

    // Left sensor is at angle -45 deg => (20 + 6*cos(-45), 20 + 6*sin(-45)) ≈ (24, 15)
    const lx = Math.floor(20 + Math.cos(-Math.PI / 4) * 6);
    const ly = Math.floor(20 + Math.sin(-Math.PI / 4) * 6);
    trail[ly * w + lx] = 1.0;

    stepPhysarumAgents(agents, trail, deposit, w, h, params, 1);
    expect(agents[2]).toBeLessThan(0);

    // Confirm pheromone was deposited at the new cell
    let depositSum = 0;
    for (let i = 0; i < deposit.length; i++) depositSum += deposit[i];
    expect(depositSum).toBeCloseTo(params.depositAmount, 5);
  });

  it('steers an agent right when right sensor smells stronger pheromone', () => {
    const w = 40;
    const h = 40;
    const trail = new Float32Array(w * h);
    const deposit = new Float32Array(w * h);
    const agents = new Float32Array([20, 20, 0, 0]);
    const params = { ...PHYSARUM_PRESETS.veins, sensorAngleDeg: 45, sensorDist: 6, turnAngleDeg: 30 };

    const rx = Math.floor(20 + Math.cos(Math.PI / 4) * 6);
    const ry = Math.floor(20 + Math.sin(Math.PI / 4) * 6);
    trail[ry * w + rx] = 1.0;

    stepPhysarumAgents(agents, trail, deposit, w, h, params, 1);
    expect(agents[2]).toBeGreaterThan(0);
  });

  it('diffuses a single-cell spike across 3x3 neighbors and decays total mass', () => {
    const w = 16;
    const h = 16;
    const trailIn = new Float32Array(w * h);
    const deposit = new Float32Array(w * h);
    const trailOut = new Float32Array(w * h);
    trailIn[8 * w + 8] = 0.9;

    const decay = 0.9;
    stepPhysarumDiffuse(trailIn, deposit, trailOut, w, h, decay);

    // Center keeps 0.45 + 0.55/9 weight; each neighbor gets 0.55/9 weight, all scaled by decay
    expect(trailOut[8 * w + 8]).toBeCloseTo(0.9 * (0.45 + 0.55 / 9) * decay, 5);
    expect(trailOut[7 * w + 7]).toBeCloseTo(0.9 * (0.55 / 9) * decay, 5);
    expect(trailOut[9 * w + 9]).toBeCloseTo(0.9 * (0.55 / 9) * decay, 5);

    let totalOut = 0;
    for (let i = 0; i < trailOut.length; i++) totalOut += trailOut[i];
    expect(totalOut).toBeCloseTo(0.9 * decay, 5);
  });

  it('drops food spots and keeps initialized agents within bounds', () => {
    const w = 64;
    const h = 48;
    const agents = initPhysarumAgents(256, w, h, 7);
    for (let i = 0; i < 256; i++) {
      expect(agents[i * 4]).toBeGreaterThanOrEqual(0);
      expect(agents[i * 4]).toBeLessThan(w);
      expect(agents[i * 4 + 1]).toBeGreaterThanOrEqual(0);
      expect(agents[i * 4 + 1]).toBeLessThan(h);
    }

    const trail = new Float32Array(w * h);
    dropFoodSpot(trail, w, h, 0.5, 0.5, 5);
    expect(trail[24 * w + 32]).toBeGreaterThan(0.8);
  });
});
