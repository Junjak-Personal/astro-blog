/**
 * Replicated Growable Array (RGA) sequence CRDT (Roh et al., 2011).
 *
 * Every character receives a globally unique causal identifier `(clock, replicaId)`
 * and stores an immutable `afterId` pointer to its left predecessor at insertion time.
 * Deletions mark nodes as tombstones so concurrent insertions referencing a deleted
 * predecessor remain well-defined and converge under arbitrary delivery order.
 */

export const RGA_ROOT_ID = 'ROOT';

export interface RgaId {
  readonly clock: number;
  readonly replicaId: string;
}

export interface RgaNode {
  readonly id: RgaId;
  readonly idKey: string;
  readonly afterId: string;
  readonly char: string;
  readonly deleted: boolean;
}

export type RgaInsertOp = {
  readonly type: 'insert';
  readonly opId: string;
  readonly id: RgaId;
  readonly idKey: string;
  readonly afterId: string;
  readonly char: string;
};

export type RgaDeleteOp = {
  readonly type: 'delete';
  readonly opId: string;
  readonly targetId: string;
  readonly replicaId: string;
  readonly clock: number;
};

export type RgaOp = RgaInsertOp | RgaDeleteOp;

export interface RgaDoc {
  readonly replicaId: string;
  readonly clock: number;
  readonly nodes: readonly RgaNode[];
  readonly appliedOpIds: readonly string[];
  readonly pendingInserts: readonly RgaInsertOp[];
  readonly pendingDeletes: readonly string[];
}

export function formatRgaId(id: RgaId): string {
  return `${id.clock}@${id.replicaId}`;
}

export function compareRgaId(a: RgaId, b: RgaId): -1 | 0 | 1 {
  if (a.clock !== b.clock)
    return a.clock < b.clock ? -1 : 1;
  if (a.replicaId !== b.replicaId)
    return a.replicaId < b.replicaId ? -1 : 1;
  return 0;
}

export function createRgaDoc(replicaId: string): RgaDoc {
  return {
    replicaId,
    clock: 0,
    nodes: [],
    appliedOpIds: [],
    pendingInserts: [],
    pendingDeletes: [],
  };
}

/** Seed multiple replicas with identical deterministic initial characters. */
export function seedRgaText(initialText: string, seedReplica = 'S'): { ops: RgaInsertOp[]; baseDoc: RgaDoc } {
  let doc = createRgaDoc(seedReplica);
  const ops: RgaInsertOp[] = [];
  for (let i = 0; i < initialText.length; i++) {
    const res = localInsertRga(doc, i, initialText[i]);
    doc = res.doc;
    ops.push(res.op);
  }
  return { ops, baseDoc: doc };
}

export function rgaToString(doc: RgaDoc): string {
  let out = '';
  for (const node of doc.nodes) {
    if (!node.deleted)
      out += node.char;
  }
  return out;
}

export function visibleNodeIds(doc: RgaDoc): string[] {
  return doc.nodes.filter((n) => !n.deleted).map((n) => n.idKey);
}

/**
 * Find the `afterId` corresponding to inserting at visible character index `visibleIndex`.
 * Index 0 inserts after RGA_ROOT_ID.
 */
export function findAfterIdAtIndex(doc: RgaDoc, visibleIndex: number): string {
  if (visibleIndex <= 0)
    return RGA_ROOT_ID;
  let seen = 0;
  for (const node of doc.nodes) {
    if (!node.deleted) {
      seen++;
      if (seen === visibleIndex)
        return node.idKey;
    }
  }
  // Clamp to last visible node if index exceeds length
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    if (!doc.nodes[i].deleted)
      return doc.nodes[i].idKey;
  }
  return RGA_ROOT_ID;
}

export function findVisibleNodeIdAt(doc: RgaDoc, visibleIndex: number): string | null {
  let seen = 0;
  for (const node of doc.nodes) {
    if (!node.deleted) {
      if (seen === visibleIndex)
        return node.idKey;
      seen++;
    }
  }
  return null;
}

export function localInsertRga(
  doc: RgaDoc,
  visibleIndex: number,
  char: string,
): { doc: RgaDoc; op: RgaInsertOp } {
  const afterId = findAfterIdAtIndex(doc, visibleIndex);
  const nextClock = doc.clock + 1;
  const id: RgaId = { clock: nextClock, replicaId: doc.replicaId };
  const idKey = formatRgaId(id);
  const op: RgaInsertOp = {
    type: 'insert',
    opId: `ins:${idKey}`,
    id,
    idKey,
    afterId,
    char,
  };
  return {
    doc: applyRgaOp(doc, op),
    op,
  };
}

export function localDeleteRga(
  doc: RgaDoc,
  visibleIndex: number,
): { doc: RgaDoc; op: RgaDeleteOp | null } {
  const targetId = findVisibleNodeIdAt(doc, visibleIndex);
  if (!targetId)
    return { doc, op: null };
  const nextClock = doc.clock + 1;
  const op: RgaDeleteOp = {
    type: 'delete',
    opId: `del:${targetId}:${nextClock}@${doc.replicaId}`,
    targetId,
    replicaId: doc.replicaId,
    clock: nextClock,
  };
  return {
    doc: applyRgaOp(doc, op),
    op,
  };
}

function insertNodeIntoArray(
  nodes: readonly RgaNode[],
  op: RgaInsertOp,
  isTombstoned: boolean,
): RgaNode[] | null {
  // Already inserted (idempotence)
  if (nodes.some((n) => n.idKey === op.idKey))
    return [...nodes];

  let startIndex = 0;
  if (op.afterId !== RGA_ROOT_ID) {
    const parentIndex = nodes.findIndex((n) => n.idKey === op.afterId);
    if (parentIndex === -1)
      return null; // Parent not yet delivered; buffer until causal dependency arrives
    startIndex = parentIndex + 1;
  }

  // RGA sibling resolution: scan past existing nodes with strictly higher IDs.
  // Because Lamport clocks ensure every descendant has ID > parent ID,
  // skipping nodes with `id > op.id` preserves entire sibling subtrees without interleaving.
  let cursor = startIndex;
  while (cursor < nodes.length && compareRgaId(nodes[cursor].id, op.id) > 0) {
    cursor++;
  }

  const next = [...nodes];
  next.splice(cursor, 0, {
    id: op.id,
    idKey: op.idKey,
    afterId: op.afterId,
    char: op.char,
    deleted: isTombstoned,
  });
  return next;
}

export function applyRgaOp(doc: RgaDoc, op: RgaOp): RgaDoc {
  if (doc.appliedOpIds.includes(op.opId))
    return doc;

  const appliedOpIds = [...doc.appliedOpIds, op.opId];
  let clock = Math.max(doc.clock, op.type === 'insert' ? op.id.clock : op.clock);
  let nodes = [...doc.nodes];
  let pendingInserts = [...doc.pendingInserts];
  let pendingDeletes = [...doc.pendingDeletes];

  if (op.type === 'insert') {
    const tombstoned = pendingDeletes.includes(op.idKey);
    const updated = insertNodeIntoArray(nodes, op, tombstoned);
    if (updated) {
      nodes = updated;
      if (tombstoned) {
        pendingDeletes = pendingDeletes.filter((id) => id !== op.idKey);
      }
      // Drain any buffered inserts whose parent just arrived
      let progress = true;
      while (progress && pendingInserts.length > 0) {
        progress = false;
        const remaining: RgaInsertOp[] = [];
        for (const buffered of pendingInserts) {
          const isDel = pendingDeletes.includes(buffered.idKey);
          const flushed = insertNodeIntoArray(nodes, buffered, isDel);
          if (flushed) {
            nodes = flushed;
            if (isDel) {
              pendingDeletes = pendingDeletes.filter((id) => id !== buffered.idKey);
            }
            clock = Math.max(clock, buffered.id.clock);
            progress = true;
          }
          else {
            remaining.push(buffered);
          }
        }
        pendingInserts = remaining;
      }
    }
    else {
      pendingInserts.push(op);
    }
  }
  else {
    const idx = nodes.findIndex((n) => n.idKey === op.targetId);
    if (idx !== -1) {
      nodes[idx] = { ...nodes[idx], deleted: true };
    }
    else if (!pendingDeletes.includes(op.targetId)) {
      pendingDeletes.push(op.targetId);
    }
  }

  return {
    replicaId: doc.replicaId,
    clock,
    nodes,
    appliedOpIds,
    pendingInserts,
    pendingDeletes,
  };
}

export function applyRgaOps(doc: RgaDoc, ops: readonly RgaOp[]): RgaDoc {
  let current = doc;
  for (const op of ops) {
    current = applyRgaOp(current, op);
  }
  return current;
}

/**
 * Translate a plain text edit (from an `<input>` or `<textarea>`) into minimal
 * RGA delete + insert operations using common prefix/suffix matching.
 */
export function diffTextToRgaOps(
  doc: RgaDoc,
  nextText: string,
): { doc: RgaDoc; ops: RgaOp[] } {
  const prevText = rgaToString(doc);
  if (prevText === nextText)
    return { doc, ops: [] };

  let prefix = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefix < minLen && prevText[prefix] === nextText[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < prevText.length - prefix
    && suffix < nextText.length - prefix
    && prevText[prevText.length - 1 - suffix] === nextText[nextText.length - 1 - suffix]
  ) {
    suffix++;
  }

  const deleteCount = prevText.length - prefix - suffix;
  const inserted = nextText.slice(prefix, nextText.length - suffix);

  let current = doc;
  const ops: RgaOp[] = [];

  for (let i = 0; i < deleteCount; i++) {
    const res = localDeleteRga(current, prefix);
    current = res.doc;
    if (res.op)
      ops.push(res.op);
  }

  for (let i = 0; i < inserted.length; i++) {
    const res = localInsertRga(current, prefix + i, inserted[i]);
    current = res.doc;
    ops.push(res.op);
  }

  return { doc: current, ops };
}

export function rgaStats(doc: RgaDoc): { visible: number; tombstones: number; total: number } {
  let visible = 0;
  let tombstones = 0;
  for (const node of doc.nodes) {
    if (node.deleted)
      tombstones++;
    else
      visible++;
  }
  return { visible, tombstones, total: doc.nodes.length };
}
