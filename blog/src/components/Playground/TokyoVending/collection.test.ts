import { describe, expect, it } from 'vitest';
import { CANS, DISPLAY_ORDER, SECRET_CAN } from './cans';
import { countCollected, parseCollection } from './collection';

describe('parseCollection', () => {
  it('restores what was saved', () => {
    expect(parseCollection(JSON.stringify({ 0: 2, 14: 1 }))).toEqual({ 0: 2, 14: 1 });
  });

  it.each([null, '', 'null', '5', '"x"', '[]', '{broken'])('starts empty for %j', (raw) => {
    expect(parseCollection(raw)).toEqual({});
  });

  it('drops unknown cans and invalid counts', () => {
    const raw = JSON.stringify({ 1: 3, 2: -1, 3: 'many', 4: 1.5, 99: 1 });
    expect(parseCollection(raw)).toEqual({ 1: 3 });
  });
});

describe('cans', () => {
  it('has 15 cans: 12 on display and 3 secret ones', () => {
    expect(CANS).toHaveLength(15);
    const reachable = [...DISPLAY_ORDER, ...Object.values(SECRET_CAN)].sort((a, b) => a - b);
    expect(reachable).toEqual(CANS.map((can) => can.id));
    expect(countCollected(Object.fromEntries(reachable.map((id) => [id, 1])))).toBe(15);
  });

  it('draws icons on an 11 dot wide grid', () => {
    for (const can of CANS)
      expect(can.icon.every((row) => row.length === 11)).toBe(true);
  });
});
