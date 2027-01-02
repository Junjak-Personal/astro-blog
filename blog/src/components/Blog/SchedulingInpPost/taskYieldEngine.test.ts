import { describe, expect, it } from 'vitest';
import {
  buildFrameSamples,
  computeWorkItem,
  createProbeMeasurement,
  detectSchedulerSupport,
  summarizeFrameSamples,
} from './taskYieldEngine';
import { classifyInp } from './types';

describe('taskYieldEngine', () => {
  it('computes deterministic work item hashes', () => {
    const a = computeWorkItem(42);
    const b = computeWorkItem(42);
    const c = computeWorkItem(43);

    expect(a).toEqual(b);
    expect(a.hash).not.toBe(c.hash);
  });

  it('summarizes frame deltas against 16.67ms budget and 50ms long task threshold', () => {
    const deltas = [16.2, 16.6, 24.5, 84.1, 15.9, 52.0];
    const stats = summarizeFrameSamples(deltas);

    expect(stats.maxFrameGapMs).toBe(84.1);
    expect(stats.overBudgetFrames).toBe(3);
    expect(stats.longFrames).toBe(2);
    expect(stats.avgFrameGapMs).toBeCloseTo(34.88, 1);

    const samples = buildFrameSamples(deltas);
    expect(samples[0].overBudget).toBe(false);
    expect(samples[2].overBudget).toBe(true);
    expect(samples[2].isLongFrame).toBe(false);
    expect(samples[3].isLongFrame).toBe(true);
  });

  it('handles empty frame sample list safely', () => {
    expect(summarizeFrameSamples([])).toEqual({
      maxFrameGapMs: 0,
      avgFrameGapMs: 0,
      overBudgetFrames: 0,
      longFrames: 0,
    });
  });

  it('classifies INP probe measurements accurately', () => {
    expect(classifyInp(120)).toBe('good');
    expect(classifyInp(200)).toBe('good');
    expect(classifyInp(201)).toBe('needs-improvement');
    expect(classifyInp(500)).toBe('needs-improvement');
    expect(classifyInp(501)).toBe('poor');

    const goodProbe = createProbeMeasurement(1, 4.2, 16.4, 'yield');
    expect(goodProbe.totalMs).toBe(20.6);
    expect(goodProbe.rating).toBe('good');

    const poorProbe = createProbeMeasurement(2, 480.3, 40.2, 'sync');
    expect(poorProbe.totalMs).toBe(520.5);
    expect(poorProbe.rating).toBe('poor');
  });

  it('reports a valid scheduler fallback backend in non-browser environments', () => {
    const info = detectSchedulerSupport();
    expect(['scheduler.yield', 'message-channel', 'set-timeout']).toContain(info.yieldBackend);
  });
});
