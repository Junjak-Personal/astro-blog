import type { RgaOp } from './rgaText';
import { describe, expect, it } from 'vitest';
import {
  applyRgaOp,
  applyRgaOps,
  createRgaDoc,
  diffTextToRgaOps,
  localDeleteRga,
  localInsertRga,
  rgaStats,
  rgaToString,
  seedRgaText,
} from './rgaText';

function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  let state = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

describe('rga sequence text CRDT', () => {
  it('converges identically when Alice and Bob concurrently insert at the same index', () => {
    const { ops: seedOps } = seedRgaText('CRDT');
    let alice = applyRgaOps(createRgaDoc('A'), seedOps);
    let bob = applyRgaOps(createRgaDoc('B'), seedOps);

    // Both insert at index 4 (end of "CRDT") while partitioned
    const a1 = localInsertRga(alice, 4, '!');
    alice = a1.doc;
    const a2 = localInsertRga(alice, 5, 'A');
    alice = a2.doc;

    const b1 = localInsertRga(bob, 4, '?');
    bob = b1.doc;
    const b2 = localInsertRga(bob, 5, 'B');
    bob = b2.doc;

    // Cross-deliver in opposite orders
    alice = applyRgaOps(alice, [b2.op, b1.op]);
    bob = applyRgaOps(bob, [a1.op, a2.op]);

    expect(rgaToString(alice)).toBe(rgaToString(bob));
    expect(rgaToString(alice)).toBe('CRDT?B!A');
    expect(alice.nodes.map((n) => n.idKey)).toEqual(bob.nodes.map((n) => n.idKey));
  });

  it('converges across 50 random packet permutations and duplicate deliveries across 3 replicas', () => {
    const { ops: seedOps } = seedRgaText('local');
    let a = applyRgaOps(createRgaDoc('A'), seedOps);
    let b = applyRgaOps(createRgaDoc('B'), seedOps);
    let c = applyRgaOps(createRgaDoc('C'), seedOps);

    const allOps: RgaOp[] = [...seedOps];

    // Replica A appends "-first"
    const aEdit = diffTextToRgaOps(a, 'local-first');
    a = aEdit.doc;
    allOps.push(...aEdit.ops);

    // Replica B deletes 'o' and inserts 'O' concurrently
    const bDel = localDeleteRga(b, 1);
    b = bDel.doc;
    if (bDel.op)
      allOps.push(bDel.op);
    const bIns = localInsertRga(b, 1, 'O');
    b = bIns.doc;
    allOps.push(bIns.op);

    // Replica C prepends "web:"
    const cEdit = diffTextToRgaOps(c, 'web:local');
    c = cEdit.doc;
    allOps.push(...cEdit.ops);

    // Reference convergence
    const reference = applyRgaOps(createRgaDoc('REF'), allOps);
    const expectedText = rgaToString(reference);
    const expectedIds = reference.nodes.map((n) => `${n.idKey}:${n.deleted ? 'X' : n.char}`);

    for (let trial = 1; trial <= 50; trial++) {
      // Duplicate a subset of ops and shuffle the entire stream (including out-of-order deletes & inserts)
      const withDuplicates = [...allOps, allOps[trial % allOps.length], allOps[(trial * 3) % allOps.length]];
      const permuted = seededShuffle(withDuplicates, trial * 7919);
      const peer = applyRgaOps(createRgaDoc(`P${trial}`), permuted);

      expect(peer.pendingInserts).toHaveLength(0);
      expect(peer.pendingDeletes).toHaveLength(0);
      expect(rgaToString(peer)).toBe(expectedText);
      expect(peer.nodes.map((n) => `${n.idKey}:${n.deleted ? 'X' : n.char}`)).toEqual(expectedIds);
    }
  });

  it('buffers deletes that arrive before their target insert and tracks tombstones', () => {
    const { ops: seedOps } = seedRgaText('ab');
    let a = applyRgaOps(createRgaDoc('A'), seedOps);
    const ins = localInsertRga(a, 2, 'c');
    a = ins.doc;
    const del = localDeleteRga(a, 2);
    a = del.doc;
    expect(del.op).not.toBeNull();

    let b = applyRgaOps(createRgaDoc('B'), seedOps);
    // Deliver delete BEFORE insert
    if (del.op)
      b = applyRgaOp(b, del.op);
    expect(b.pendingDeletes).toContain(ins.op.idKey);
    b = applyRgaOp(b, ins.op);

    expect(b.pendingDeletes).toHaveLength(0);
    expect(rgaToString(b)).toBe('ab');
    expect(rgaStats(b)).toEqual({ visible: 2, tombstones: 1, total: 3 });
  });
});
