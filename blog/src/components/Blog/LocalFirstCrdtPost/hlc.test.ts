import { describe, expect, it } from 'vitest';
import { compareHlc, createHlc, formatHlc, hlcEquals, maxHlc, receiveHlc, tickHlc } from './hlc';

describe('hybrid logical clock (HLC)', () => {
  it('advances monotonically even when physical clock moves backwards', () => {
    const start = createHlc(1000, 'alice', 0);
    const t1 = tickHlc(start, 950);
    expect(t1.wallMs).toBe(1000);
    expect(t1.counter).toBe(1);
    expect(compareHlc(t1, start)).toBe(1);

    const t2 = tickHlc(t1, 1000);
    expect(t2.wallMs).toBe(1000);
    expect(t2.counter).toBe(2);

    const t3 = tickHlc(t2, 1050);
    expect(t3.wallMs).toBe(1050);
    expect(t3.counter).toBe(0);
    expect(compareHlc(t3, t2)).toBe(1);
  });

  it('merges remote timestamps preserving causality across clock skew', () => {
    const alice = createHlc(1000, 'alice', 2);
    const bobAhead = createHlc(1400, 'bob', 5);

    const merged = receiveHlc(alice, bobAhead, 1020);
    expect(merged.wallMs).toBe(1400);
    expect(merged.counter).toBe(6);
    expect(merged.nodeId).toBe('alice');
    expect(compareHlc(merged, bobAhead)).toBe(1);
    expect(compareHlc(merged, alice)).toBe(1);
  });

  it('handles equal wall times on receive by incrementing max counter', () => {
    const local = createHlc(2000, 'alice', 3);
    const remote = createHlc(2000, 'bob', 7);
    const merged = receiveHlc(local, remote, 1990);
    expect(merged.wallMs).toBe(2000);
    expect(merged.counter).toBe(8);
  });

  it('defines a strict total order using wallMs -> counter -> nodeId', () => {
    const a = createHlc(1000, 'alice', 1);
    const b = createHlc(1000, 'bob', 1);
    expect(compareHlc(a, b)).toBe(-1);
    expect(compareHlc(b, a)).toBe(1);
    expect(compareHlc(a, a)).toBe(0);
    expect(hlcEquals(maxHlc(a, b), b)).toBe(true);
    expect(formatHlc(a)).toBe('1000:01@alice');
  });
});
