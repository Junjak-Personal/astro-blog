import { describe, expect, it } from 'vitest';
import {
  addOrSet,
  createLwwRegister,
  createOrSet,
  createPnCounter,
  decrementPn,
  elementsOrSet,
  incrementPn,
  lwwEquals,
  mergeLwwRegister,
  mergeOrSet,
  mergePnCounter,
  orSetEquals,
  pnEquals,
  removeOrSet,
  setLwwRegister,
  valuePn,
  verifySemilatticeAxioms,
} from './crdtPrimitives';
import { createHlc, tickHlc } from './hlc';

describe('crdt primitives & join-semilattice axioms', () => {
  it('verifies LWW-Register commutativity, associativity, and idempotence', () => {
    const a = createLwwRegister('Draft A', createHlc(1000, 'alice', 1));
    const b = createLwwRegister('Draft B', createHlc(1200, 'bob', 0));
    const c = createLwwRegister('Draft C', createHlc(1200, 'charlie', 0));

    const report = verifySemilatticeAxioms(a, b, c, mergeLwwRegister, lwwEquals);
    expect(report.allPassed).toBe(true);
    expect(mergeLwwRegister(a, b).value).toBe('Draft B');
    // Clock skew tie-break: same wallMs/counter resolves deterministically by nodeId
    expect(mergeLwwRegister(b, c).value).toBe('Draft C');

    // Older write does not overwrite newer register state
    const stale = setLwwRegister(b, 'Stale', createHlc(900, 'alice', 0));
    expect(stale.value).toBe('Draft B');
  });

  it('converges PN-Counter to exact net sum under concurrent increments and decrements', () => {
    const base = createPnCounter(['alice', 'bob', 'charlie']);
    const a = decrementPn(incrementPn(base, 'alice', 5), 'alice', 1); // +4
    const b = decrementPn(incrementPn(base, 'bob', 3), 'bob', 2); // +1
    const c = incrementPn(base, 'charlie', 2); // +2

    const report = verifySemilatticeAxioms(a, b, c, mergePnCounter, pnEquals);
    expect(report.allPassed).toBe(true);

    const ab = mergePnCounter(a, b);
    const abc = mergePnCounter(ab, c);
    expect(valuePn(ab)).toBe(5);
    expect(valuePn(abc)).toBe(7);

    // Duplicate merge does not double-count
    expect(valuePn(mergePnCounter(abc, a))).toBe(7);
  });

  it('preserves OR-Set Add-Wins semantics and satisfies all semilattice axioms', () => {
    const init = addOrSet(
      addOrSet(createOrSet(), 'offline', 's#1'),
      'draft',
      's#2',
    );

    // During partition: Alice removes 'draft', while Bob concurrently adds 'draft' with a new tag
    const alice = removeOrSet(init, 'draft');
    const bob = addOrSet(init, 'draft', 'bob#3');
    const charlie = addOrSet(removeOrSet(init, 'offline'), 'sync', 'charlie#1');

    expect(elementsOrSet(alice)).toEqual(['offline']);
    expect(elementsOrSet(bob)).toEqual(['draft', 'offline']);

    const merged = mergeOrSet(alice, bob);
    expect(elementsOrSet(merged)).toEqual(['draft', 'offline']);

    const report = verifySemilatticeAxioms(alice, bob, charlie, mergeOrSet, orSetEquals);
    expect(report.allPassed).toBe(true);
  });

  it('handles skewed clocks cleanly when constructing LWW updates', () => {
    const aliceClock = createHlc(1000, 'alice', 0);
    const bobClock = createHlc(1000, 'bob', 0);
    const tAlice = tickHlc(aliceClock, 1100);
    const tBobAhead = tickHlc(bobClock, 1050 + 300); // +300ms skew puts Bob ahead even though Bob edited earlier in real time
    const regA = createLwwRegister('Alice edit', tAlice);
    const regB = createLwwRegister('Bob skewed edit', tBobAhead);
    expect(mergeLwwRegister(regA, regB).value).toBe('Bob skewed edit');
  });
});
