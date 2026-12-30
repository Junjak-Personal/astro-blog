import { describe, expect, it } from 'vitest';
import {
  createBoardValues,
  createRng,
  ema,
  formatMs,
  formatRate,
  makeUpdates,
  MAX_VALUE,
  MIN_VALUE,
  nextValue,
  pickDistinct,
} from './heatmapModel';

describe('heatmapModel', () => {
  it('produces the same sequence for the same seed', () => {
    const a = createRng(7);
    const b = createRng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(createBoardValues(576)).toEqual(createBoardValues(576));
  });

  it('keeps board values inside the range', () => {
    const values = createBoardValues(576);
    expect(values).toHaveLength(576);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(MIN_VALUE);
    expect(Math.max(...values)).toBeLessThanOrEqual(MAX_VALUE);
  });

  it('picks distinct indices without bias toward the edges', () => {
    const rng = createRng(3);
    const picked = pickDistinct(rng, 576, 576);
    expect(new Set(picked).size).toBe(576);
    expect(pickDistinct(rng, 10, 99)).toHaveLength(10);
    const counts: number[] = Array.from<number>({ length: 8 }).fill(0);
    for (let round = 0; round < 4000; round++) {
      for (const index of pickDistinct(rng, 8, 2))
        counts[index] += 1;
    }
    for (const count of counts)
      expect(count).toBeGreaterThan(800);
  });

  it('always moves a cell and respects bounds', () => {
    const rng = createRng(11);
    for (let round = 0; round < 500; round++) {
      const start = MIN_VALUE + (round % 5);
      const next = nextValue(start, rng);
      expect(next).not.toBe(start);
      expect(next).toBeGreaterThanOrEqual(MIN_VALUE);
      expect(next).toBeLessThanOrEqual(MAX_VALUE);
    }
    expect(nextValue(MAX_VALUE, () => 0.99)).toBeLessThanOrEqual(MAX_VALUE);
  });

  it('builds updates for k distinct cells', () => {
    const values = createBoardValues(144);
    const updates = makeUpdates(values, 12, createRng(5));
    expect(updates).toHaveLength(12);
    expect(new Set(updates.map((update) => update.index)).size).toBe(12);
  });

  it('smooths samples and formats numbers', () => {
    expect(ema(null, 10)).toBe(10);
    expect(ema(10, 20, 0.5)).toBe(15);
    expect(formatMs(null)).toBe('-');
    expect(formatMs(3.14159)).toBe('3.14');
    expect(formatMs(42.26)).toBe('42.3');
    expect(formatRate(950)).toBe('950');
    expect(formatRate(12_340)).toBe('12.3k');
  });
});
