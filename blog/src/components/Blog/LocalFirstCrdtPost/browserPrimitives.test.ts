import { describe, expect, it } from 'vitest';
import {
  createSnapshotStore,
  detectBrowserCapabilities,
  getLockScenarioTasks,
  runLockScenario,
} from './browserPrimitives';

describe('browser local-first primitives (fallback & lock semantics)', () => {
  it('detects browser capabilities safely in non-browser test runtime', () => {
    const caps = detectBrowserCapabilities();
    expect(typeof caps.opfs).toBe('boolean');
    expect(typeof caps.webLocks).toBe('boolean');
    expect(typeof caps.broadcastChannel).toBe('boolean');
  });

  it('serializes exclusive Web Locks without overlap', async () => {
    const tasks = getLockScenarioTasks('exclusive-queue').map((t) => ({
      ...t,
      delayMs: Math.round(t.delayMs / 5),
      holdMs: 25,
    }));

    const result = await runLockScenario(tasks, 'test-exclusive-lock', false);
    expect(result.entries).toHaveLength(3);

    const byAcquire = [...result.entries].sort((a, b) => a.acquiredAt - b.acquiredAt);
    expect(byAcquire[1].acquiredAt).toBeGreaterThanOrEqual(byAcquire[0].releasedAt - 2);
    expect(byAcquire[2].acquiredAt).toBeGreaterThanOrEqual(byAcquire[1].releasedAt - 2);
  });

  it('allows shared locks concurrently while blocking subsequent exclusive writer', async () => {
    const tasks = getLockScenarioTasks('shared-then-exclusive').map((t) => ({
      ...t,
      delayMs: Math.round(t.delayMs / 5),
      holdMs: 30,
    }));

    const result = await runLockScenario(tasks, 'test-shared-lock', false);
    const readers = result.entries.filter((e) => e.mode === 'shared');
    const writer = result.entries.find((e) => e.mode === 'exclusive');

    expect(readers).toHaveLength(2);
    expect(writer).toBeDefined();
    // Both shared readers overlap in execution
    expect(readers[1].acquiredAt).toBeLessThan(readers[0].releasedAt);
    // Exclusive writer waits until both shared readers release
    const maxReaderRelease = Math.max(readers[0].releasedAt, readers[1].releasedAt);
    expect(writer!.acquiredAt).toBeGreaterThanOrEqual(maxReaderRelease - 2);
  });

  it('writes, reads, and clears snapshots via memory fallback cleanly', async () => {
    const store = createSnapshotStore(false);
    expect(await store.read()).toBeNull();

    const written = await store.write({
      docId: 'crdt-note-1',
      revision: 1,
      entries: { title: 'Offline Draft', owner: 'alice' },
      savedAtIso: '2026-12-30T00:00:00.000Z',
    });
    expect(written.backend).toBe('memory');
    expect(written.bytes).toBeGreaterThan(20);

    const readBack = await store.read();
    expect(readBack?.payload.revision).toBe(1);
    expect(readBack?.payload.entries.title).toBe('Offline Draft');

    await store.clear();
    expect(await store.read()).toBeNull();
  });
});
