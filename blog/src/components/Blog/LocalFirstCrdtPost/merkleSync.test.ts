import { describe, expect, it } from 'vitest';
import {
  createInitialNetwork,
  fnv1aHex,
  mutatePeerKey,
  PEER_IDS,
  runSyncStep,
} from './merkleSync';

describe('merkle bucket & state vector delta sync', () => {
  it('computes deterministic FNV-1a hashes and diverges only in the mutated bucket', () => {
    expect(fnv1aHex('crdt')).toBe(fnv1aHex('crdt'));
    const { peers } = createInitialNetwork(10_000);
    const before = peers.A;
    const after = mutatePeerKey(before, 'task/status', 'done', 10_100);

    expect(after.merkle.rootHash).not.toBe(before.merkle.rootHash);
    expect(after.merkle.bucketHashes.task).not.toBe(before.merkle.bucketHashes.task);
    expect(after.merkle.bucketHashes.config).toBe(before.merkle.bucketHashes.config);
    expect(after.merkle.bucketHashes.doc).toBe(before.merkle.bucketHashes.doc);
    expect(after.merkle.bucketHashes.user).toBe(before.merkle.bucketHashes.user);
  });

  it('transfers strictly fewer bytes with merkle-delta than full-state when 1 key diverges', () => {
    const { peers, edges } = createInitialNetwork(10_000);
    peers.A = mutatePeerKey(peers.A, 'doc/title', 'Local-First Architecture', 10_200);

    // Default edges have A-B and C-D connected
    const deltaStep = runSyncStep(peers, edges, 'merkle-delta');
    const fullStep = runSyncStep(peers, edges, 'full-state');

    expect(deltaStep.totalBytesSent).toBeLessThan(fullStep.totalBytesSent);
    expect(deltaStep.savedPercent).toBeGreaterThan(30);

    // A and B converged; C and D stayed on initial state until bridge connects
    expect(deltaStep.peers.A.merkle.rootHash).toBe(deltaStep.peers.B.merkle.rootHash);
    expect(deltaStep.peers.A.entries['doc/title'].value).toBe('Local-First Architecture');
    expect(deltaStep.peers.B.entries['doc/title'].value).toBe('Local-First Architecture');
    expect(deltaStep.allConverged).toBe(false);

    // Repeating merkle-delta on already-synced edges sends only tiny root-hash probes
    const idleStep = runSyncStep(deltaStep.peers, edges, 'merkle-delta');
    expect(idleStep.totalBytesSent).toBeLessThan(150);
    expect(idleStep.transfers.every((t) => t.transferredKeys.length === 0)).toBe(true);
  });

  it('converges all 4 peers once partitioned islands are bridged', () => {
    const { peers, edges } = createInitialNetwork(20_000);
    peers.A = mutatePeerKey(peers.A, 'config/theme', 'dark-emerald', 20_100);
    peers.D = mutatePeerKey(peers.D, 'user/role', 'maintainer', 20_200);

    // Connect B-C bridge so A-B-C-D forms a spanning path
    const bridgedEdges = edges.map((e) => (e.id === 'B-C' ? { ...e, connected: true } : e));

    let current = peers;
    let converged = false;
    for (let round = 0; round < 3; round++) {
      const step = runSyncStep(current, bridgedEdges, 'merkle-delta');
      current = { ...step.peers };
      if (step.allConverged) {
        converged = true;
        break;
      }
    }

    expect(converged).toBe(true);
    for (const id of PEER_IDS) {
      expect(current[id].entries['config/theme'].value).toBe('dark-emerald');
      expect(current[id].entries['user/role'].value).toBe('maintainer');
    }
  });
});
