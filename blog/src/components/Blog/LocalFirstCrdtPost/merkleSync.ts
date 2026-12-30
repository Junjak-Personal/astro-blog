import type { HlcTimestamp } from './hlc';
import { compareHlc, createHlc, tickHlc } from './hlc';

/**
 * 4-Node Distributed Topology + Merkle Bucket Hash Tree & State Vector Delta Sync.
 *
 * Keys are partitioned into 4 semantic buckets (`config`, `doc`, `task`, `user`).
 * Each peer computes deterministic FNV-1a 32-bit hashes per bucket and a combined root hash,
 * allowing peers to detect divergence in O(1) root comparison and transfer only the
 * entries inside differing buckets that are newer than the remote peer's state vector.
 */

export type PeerId = 'A' | 'B' | 'C' | 'D';
export type BucketId = 'config' | 'doc' | 'task' | 'user';
export type SyncProtocol = 'full-state' | 'merkle-delta';

export const PEER_IDS: readonly PeerId[] = ['A', 'B', 'C', 'D'];
export const BUCKET_IDS: readonly BucketId[] = ['config', 'doc', 'task', 'user'];

export interface TopologyEdge {
  readonly id: string;
  readonly from: PeerId;
  readonly to: PeerId;
  readonly connected: boolean;
}

export interface KvEntry {
  readonly key: string;
  readonly bucket: BucketId;
  readonly value: string;
  readonly ts: HlcTimestamp;
  readonly author: PeerId;
  readonly seq: number;
}

export interface MerkleDigest {
  readonly rootHash: string;
  readonly bucketHashes: Readonly<Record<BucketId, string>>;
}

export interface PeerNodeState {
  readonly id: PeerId;
  readonly clock: HlcTimestamp;
  readonly seq: number;
  readonly stateVector: Readonly<Record<PeerId, number>>;
  readonly entries: Readonly<Record<string, KvEntry>>;
  readonly merkle: MerkleDigest;
}

export interface EdgeSyncTransfer {
  readonly edgeId: string;
  readonly from: PeerId;
  readonly to: PeerId;
  readonly protocol: SyncProtocol;
  readonly bytesSent: number;
  readonly fullStateBaselineBytes: number;
  readonly packetCount: number;
  readonly diffBuckets: readonly BucketId[];
  readonly transferredKeys: readonly string[];
}

export interface SyncStepResult {
  readonly peers: Readonly<Record<PeerId, PeerNodeState>>;
  readonly transfers: readonly EdgeSyncTransfer[];
  readonly totalBytesSent: number;
  readonly fullStateBaselineBytes: number;
  readonly totalPackets: number;
  readonly savedPercent: number;
  readonly allConverged: boolean;
}

export const INITIAL_KEYS: readonly { key: string; bucket: BucketId; value: string }[] = [
  { key: 'config/theme', bucket: 'config', value: 'zinc-emerald' },
  { key: 'config/syncMs', bucket: 'config', value: '250ms' },
  { key: 'config/retries', bucket: 'config', value: '3' },
  { key: 'doc/title', bucket: 'doc', value: 'CRDT Spec v1' },
  { key: 'doc/cursor', bucket: 'doc', value: 'line:12' },
  { key: 'doc/lang', bucket: 'doc', value: 'ko-KR' },
  { key: 'task/status', bucket: 'task', value: 'in-progress' },
  { key: 'task/owner', bucket: 'task', value: 'alice' },
  { key: 'task/priority', bucket: 'task', value: 'p1' },
  { key: 'user/role', bucket: 'user', value: 'editor' },
  { key: 'user/region', bucket: 'user', value: 'ap-northeast' },
  { key: 'user/plan', bucket: 'user', value: 'local-pro' },
];

export const DEFAULT_EDGES: readonly TopologyEdge[] = [
  { id: 'A-B', from: 'A', to: 'B', connected: true },
  { id: 'B-C', from: 'B', to: 'C', connected: false },
  { id: 'C-D', from: 'C', to: 'D', connected: true },
  { id: 'D-A', from: 'D', to: 'A', connected: false },
  { id: 'A-C', from: 'A', to: 'C', connected: false },
];

/** Deterministic 32-bit FNV-1a hash formatted as 8 lowercase hex chars. */
export function fnv1aHex(input: string): string {
  let hash = 0x811C9DC5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function utf8ByteLength(payload: unknown): number {
  const json = JSON.stringify(payload);
  return new TextEncoder().encode(json).byteLength;
}

export function computeMerkleDigest(entries: Readonly<Record<string, KvEntry>>): MerkleDigest {
  const bucketHashes = {} as Record<BucketId, string>;
  for (const bucket of BUCKET_IDS) {
    const bucketEntries = Object.values(entries)
      .filter((entry) => entry.bucket === bucket)
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((entry) => `${entry.key}=${entry.value}@${entry.ts.wallMs}:${entry.ts.counter}:${entry.ts.nodeId}`)
      .join('|');
    bucketHashes[bucket] = fnv1aHex(`${bucket}#${bucketEntries}`);
  }
  const rootHash = fnv1aHex(BUCKET_IDS.map((b) => `${b}:${bucketHashes[b]}`).join('|'));
  return { rootHash, bucketHashes };
}

export function createInitialNetwork(baseTimeMs = 1_700_000_000_000): {
  peers: Record<PeerId, PeerNodeState>;
  edges: TopologyEdge[];
} {
  const baseTs = createHlc(baseTimeMs, 'A', 0);
  const initialEntries: Record<string, KvEntry> = {};
  for (const item of INITIAL_KEYS) {
    initialEntries[item.key] = {
      key: item.key,
      bucket: item.bucket,
      value: item.value,
      ts: baseTs,
      author: 'A',
      seq: 0,
    };
  }
  const merkle = computeMerkleDigest(initialEntries);
  const zeroVector: Record<PeerId, number> = { A: 0, B: 0, C: 0, D: 0 };

  const peers = {} as Record<PeerId, PeerNodeState>;
  for (const id of PEER_IDS) {
    peers[id] = {
      id,
      clock: createHlc(baseTimeMs, id, 0),
      seq: 0,
      stateVector: { ...zeroVector },
      entries: { ...initialEntries },
      merkle,
    };
  }

  return {
    peers,
    edges: DEFAULT_EDGES.map((edge) => ({ ...edge })),
  };
}

export function mutatePeerKey(
  peer: PeerNodeState,
  key: string,
  value: string,
  nowMs: number,
): PeerNodeState {
  const existing = peer.entries[key];
  const bucket: BucketId = existing?.bucket ?? (key.split('/')[0] as BucketId);
  const nextClock = tickHlc(peer.clock, nowMs);
  const nextSeq = peer.seq + 1;
  const nextEntries: Record<string, KvEntry> = {
    ...peer.entries,
    [key]: {
      key,
      bucket,
      value,
      ts: nextClock,
      author: peer.id,
      seq: nextSeq,
    },
  };
  return {
    ...peer,
    clock: nextClock,
    seq: nextSeq,
    stateVector: {
      ...peer.stateVector,
      [peer.id]: nextSeq,
    },
    entries: nextEntries,
    merkle: computeMerkleDigest(nextEntries),
  };
}

function mergePeerEntryMaps(
  a: Readonly<Record<string, KvEntry>>,
  b: Readonly<Record<string, KvEntry>>,
): Record<string, KvEntry> {
  const merged: Record<string, KvEntry> = { ...a };
  for (const [key, remote] of Object.entries(b)) {
    const local = merged[key];
    if (!local || compareHlc(remote.ts, local.ts) > 0) {
      merged[key] = remote;
    }
  }
  return merged;
}

function mergeStateVectors(
  a: Readonly<Record<PeerId, number>>,
  b: Readonly<Record<PeerId, number>>,
): Record<PeerId, number> {
  return {
    A: Math.max(a.A, b.A),
    B: Math.max(a.B, b.B),
    C: Math.max(a.C, b.C),
    D: Math.max(a.D, b.D),
  };
}

export function syncPair(
  left: PeerNodeState,
  right: PeerNodeState,
  edgeId: string,
  protocol: SyncProtocol,
): { left: PeerNodeState; right: PeerNodeState; transfer: EdgeSyncTransfer } {
  const fullStateBaselineBytes = utf8ByteLength({ from: left.id, entries: left.entries })
    + utf8ByteLength({ from: right.id, entries: right.entries });

  const diffBuckets: BucketId[] = [];
  if (left.merkle.rootHash !== right.merkle.rootHash) {
    for (const bucket of BUCKET_IDS) {
      if (left.merkle.bucketHashes[bucket] !== right.merkle.bucketHashes[bucket]) {
        diffBuckets.push(bucket);
      }
    }
  }

  let bytesSent = 0;
  let packetCount = 0;
  const transferredKeys = new Set<string>();

  if (protocol === 'full-state') {
    bytesSent = fullStateBaselineBytes;
    packetCount = 2;
    for (const key of Object.keys(left.entries)) transferredKeys.add(key);
    for (const key of Object.keys(right.entries)) transferredKeys.add(key);
  }
  else {
    // Round 1: Exchange compact root hashes
    bytesSent += utf8ByteLength({ root: left.merkle.rootHash }) + utf8ByteLength({ root: right.merkle.rootHash });
    packetCount += 2;

    if (left.merkle.rootHash !== right.merkle.rootHash) {
      // Round 2: Exchange 4 bucket hashes + state vectors
      bytesSent += utf8ByteLength({ buckets: left.merkle.bucketHashes, sv: left.stateVector })
        + utf8ByteLength({ buckets: right.merkle.bucketHashes, sv: right.stateVector });
      packetCount += 2;

      // Round 3: Send only differing entries inside differing buckets
      const leftDelta: KvEntry[] = [];
      const rightDelta: KvEntry[] = [];

      for (const bucket of diffBuckets) {
        const keys = new Set([
          ...Object.values(left.entries).filter((e) => e.bucket === bucket).map((e) => e.key),
          ...Object.values(right.entries).filter((e) => e.bucket === bucket).map((e) => e.key),
        ]);
        for (const key of keys) {
          const lEntry = left.entries[key];
          const rEntry = right.entries[key];
          if (lEntry && (!rEntry || compareHlc(lEntry.ts, rEntry.ts) > 0)) {
            leftDelta.push(lEntry);
            transferredKeys.add(key);
          }
          else if (rEntry && (!lEntry || compareHlc(rEntry.ts, lEntry.ts) > 0)) {
            rightDelta.push(rEntry);
            transferredKeys.add(key);
          }
        }
      }

      if (leftDelta.length > 0) {
        bytesSent += utf8ByteLength({ delta: leftDelta });
        packetCount += 1;
      }
      if (rightDelta.length > 0) {
        bytesSent += utf8ByteLength({ delta: rightDelta });
        packetCount += 1;
      }
    }
  }

  const mergedEntries = mergePeerEntryMaps(left.entries, right.entries);
  const mergedSv = mergeStateVectors(left.stateVector, right.stateVector);
  const mergedMerkle = computeMerkleDigest(mergedEntries);

  const nextLeft: PeerNodeState = {
    ...left,
    stateVector: mergedSv,
    entries: mergedEntries,
    merkle: mergedMerkle,
  };
  const nextRight: PeerNodeState = {
    ...right,
    stateVector: mergedSv,
    entries: mergedEntries,
    merkle: mergedMerkle,
  };

  return {
    left: nextLeft,
    right: nextRight,
    transfer: {
      edgeId,
      from: left.id,
      to: right.id,
      protocol,
      bytesSent,
      fullStateBaselineBytes,
      packetCount,
      diffBuckets,
      transferredKeys: [...transferredKeys].sort(),
    },
  };
}

export function runSyncStep(
  peers: Readonly<Record<PeerId, PeerNodeState>>,
  edges: readonly TopologyEdge[],
  protocol: SyncProtocol,
): SyncStepResult {
  const nextPeers: Record<PeerId, PeerNodeState> = { ...peers };
  const transfers: EdgeSyncTransfer[] = [];
  let totalBytesSent = 0;
  let fullStateBaselineBytes = 0;
  let totalPackets = 0;

  for (const edge of edges) {
    if (!edge.connected)
      continue;
    const { left, right, transfer } = syncPair(
      nextPeers[edge.from],
      nextPeers[edge.to],
      edge.id,
      protocol,
    );
    nextPeers[edge.from] = left;
    nextPeers[edge.to] = right;
    transfers.push(transfer);
    totalBytesSent += transfer.bytesSent;
    fullStateBaselineBytes += transfer.fullStateBaselineBytes;
    totalPackets += transfer.packetCount;
  }

  const rootHashes = new Set(PEER_IDS.map((id) => nextPeers[id].merkle.rootHash));
  const savedPercent = fullStateBaselineBytes > 0
    ? Math.max(0, Math.round(((fullStateBaselineBytes - totalBytesSent) / fullStateBaselineBytes) * 100))
    : 0;

  return {
    peers: nextPeers,
    transfers,
    totalBytesSent,
    fullStateBaselineBytes,
    totalPackets,
    savedPercent,
    allConverged: rootHashes.size === 1,
  };
}
