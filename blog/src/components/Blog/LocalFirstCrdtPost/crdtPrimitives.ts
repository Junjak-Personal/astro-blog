import type { HlcTimestamp } from './hlc';
import { compareHlc, hlcEquals } from './hlc';

/**
 * State-based CRDT (CvRDT) primitives forming join-semilattices:
 *  - LWW-Register (Last-Writer-Wins Register)
 *  - PN-Counter   (Positive-Negative Counter)
 *  - OR-Set       (Observed-Remove Set, Add-Wins)
 */

// ---------------------------------------------------------------------------
// 1. LWW-Register
// ---------------------------------------------------------------------------

export interface LwwRegister<T> {
  readonly value: T;
  readonly ts: HlcTimestamp;
}

export function createLwwRegister<T>(value: T, ts: HlcTimestamp): LwwRegister<T> {
  return { value, ts };
}

export function setLwwRegister<T>(
  current: LwwRegister<T>,
  value: T,
  ts: HlcTimestamp,
): LwwRegister<T> {
  return compareHlc(ts, current.ts) >= 0 ? { value, ts } : current;
}

export function mergeLwwRegister<T>(a: LwwRegister<T>, b: LwwRegister<T>): LwwRegister<T> {
  const cmp = compareHlc(a.ts, b.ts);
  if (cmp > 0)
    return a;
  if (cmp < 0)
    return b;
  // Equal timestamp (same wallMs, counter, nodeId): deterministic fallback
  return a;
}

export function lwwEquals<T>(a: LwwRegister<T>, b: LwwRegister<T>): boolean {
  return a.value === b.value && hlcEquals(a.ts, b.ts);
}

// ---------------------------------------------------------------------------
// 2. PN-Counter
// ---------------------------------------------------------------------------

export interface PnCounter {
  readonly p: Readonly<Record<string, number>>;
  readonly n: Readonly<Record<string, number>>;
}

export function createPnCounter(replicaIds: readonly string[] = []): PnCounter {
  const p: Record<string, number> = {};
  const n: Record<string, number> = {};
  for (const id of replicaIds) {
    p[id] = 0;
    n[id] = 0;
  }
  return { p, n };
}

export function incrementPn(counter: PnCounter, replicaId: string, delta = 1): PnCounter {
  const step = Math.max(0, Math.floor(delta));
  return {
    p: { ...counter.p, [replicaId]: (counter.p[replicaId] ?? 0) + step },
    n: { ...counter.n },
  };
}

export function decrementPn(counter: PnCounter, replicaId: string, delta = 1): PnCounter {
  const step = Math.max(0, Math.floor(delta));
  return {
    p: { ...counter.p },
    n: { ...counter.n, [replicaId]: (counter.n[replicaId] ?? 0) + step },
  };
}

export function valuePn(counter: PnCounter): number {
  let pos = 0;
  let neg = 0;
  for (const v of Object.values(counter.p)) pos += v;
  for (const v of Object.values(counter.n)) neg += v;
  return pos - neg;
}

export function mergePnCounter(a: PnCounter, b: PnCounter): PnCounter {
  const keys = new Set([
    ...Object.keys(a.p),
    ...Object.keys(b.p),
    ...Object.keys(a.n),
    ...Object.keys(b.n),
  ]);
  const sortedKeys = [...keys].sort();
  const p: Record<string, number> = {};
  const n: Record<string, number> = {};
  for (const key of sortedKeys) {
    p[key] = Math.max(a.p[key] ?? 0, b.p[key] ?? 0);
    n[key] = Math.max(a.n[key] ?? 0, b.n[key] ?? 0);
  }
  return { p, n };
}

export function pnEquals(a: PnCounter, b: PnCounter): boolean {
  const keys = new Set([
    ...Object.keys(a.p),
    ...Object.keys(b.p),
    ...Object.keys(a.n),
    ...Object.keys(b.n),
  ]);
  for (const key of keys) {
    if ((a.p[key] ?? 0) !== (b.p[key] ?? 0))
      return false;
    if ((a.n[key] ?? 0) !== (b.n[key] ?? 0))
      return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 3. OR-Set (Observed-Remove Set with Add-Wins semantics)
// ---------------------------------------------------------------------------

export interface OrSetEntry {
  readonly value: string;
  readonly tag: string;
}

export interface OrSet {
  /** Monotonic set of all observed (value, uniqueTag) additions. */
  readonly added: readonly OrSetEntry[];
  /** Monotonic set of all observed removed tags (tombstones). */
  readonly removed: readonly string[];
}

function canonicalizeEntries(entries: readonly OrSetEntry[]): OrSetEntry[] {
  const seen = new Map<string, OrSetEntry>();
  for (const entry of entries) {
    seen.set(`${entry.value}\0${entry.tag}`, entry);
  }
  return [...seen.values()].sort((x, y) =>
    x.value === y.value ? x.tag.localeCompare(y.tag) : x.value.localeCompare(y.value),
  );
}

function canonicalizeTags(tags: readonly string[]): string[] {
  return [...new Set(tags)].sort((x, y) => x.localeCompare(y));
}

export function createOrSet(initial: readonly OrSetEntry[] = []): OrSet {
  return {
    added: canonicalizeEntries(initial),
    removed: [],
  };
}

export function addOrSet(set: OrSet, value: string, tag: string): OrSet {
  return {
    added: canonicalizeEntries([...set.added, { value, tag }]),
    removed: set.removed,
  };
}

export function removeOrSet(set: OrSet, value: string): OrSet {
  const observedTags = set.added
    .filter((entry) => entry.value === value)
    .map((entry) => entry.tag);
  return {
    added: set.added,
    removed: canonicalizeTags([...set.removed, ...observedTags]),
  };
}

export function activeEntriesOrSet(set: OrSet): OrSetEntry[] {
  const removedSet = new Set(set.removed);
  return set.added.filter((entry) => !removedSet.has(entry.tag));
}

export function elementsOrSet(set: OrSet): string[] {
  const values = new Set(activeEntriesOrSet(set).map((entry) => entry.value));
  return [...values].sort((a, b) => a.localeCompare(b));
}

export function mergeOrSet(a: OrSet, b: OrSet): OrSet {
  return {
    added: canonicalizeEntries([...a.added, ...b.added]),
    removed: canonicalizeTags([...a.removed, ...b.removed]),
  };
}

export function orSetEquals(a: OrSet, b: OrSet): boolean {
  if (a.added.length !== b.added.length || a.removed.length !== b.removed.length)
    return false;
  for (let i = 0; i < a.added.length; i++) {
    if (a.added[i].value !== b.added[i].value || a.added[i].tag !== b.added[i].tag)
      return false;
  }
  for (let i = 0; i < a.removed.length; i++) {
    if (a.removed[i] !== b.removed[i])
      return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 4. Join-Semilattice Axiom Verifier
// ---------------------------------------------------------------------------

export interface AxiomReport {
  readonly commutative: boolean;
  readonly idempotentSelf: boolean;
  readonly idempotentJoin: boolean;
  readonly associative: boolean;
  readonly allPassed: boolean;
}

export function verifySemilatticeAxioms<T>(
  a: T,
  b: T,
  c: T,
  merge: (x: T, y: T) => T,
  equals: (x: T, y: T) => boolean,
): AxiomReport {
  const ab = merge(a, b);
  const ba = merge(b, a);
  const commutative = equals(ab, ba);
  const idempotentSelf = equals(merge(a, a), a) && equals(merge(b, b), b);
  const idempotentJoin = equals(merge(ab, b), ab) && equals(merge(ab, a), ab);
  const associative = equals(merge(ab, c), merge(a, merge(b, c)));

  return {
    commutative,
    idempotentSelf,
    idempotentJoin,
    associative,
    allPassed: commutative && idempotentSelf && idempotentJoin && associative,
  };
}
