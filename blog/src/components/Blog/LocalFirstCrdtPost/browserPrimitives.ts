/**
 * Browser Local-First Primitives Wrapper:
 *  - Origin Private File System (OPFS): navigator.storage.getDirectory()
 *  - Web Locks API: navigator.locks.request()
 *  - BroadcastChannel API: same-origin cross-tab messaging
 *
 * Every primitive performs runtime feature detection and provides a faithful
 * in-memory fallback so the lab works cleanly in restricted/headless contexts
 * and deterministic unit tests.
 */

export interface BrowserCapabilities {
  readonly opfs: boolean;
  readonly opfsWritable: boolean;
  readonly webLocks: boolean;
  readonly broadcastChannel: boolean;
}

export function detectBrowserCapabilities(): BrowserCapabilities {
  const hasNavigator = typeof navigator !== 'undefined';
  const opfs = hasNavigator
    && 'storage' in navigator
    && typeof navigator.storage?.getDirectory === 'function';
  const opfsWritable = opfs
    && typeof FileSystemFileHandle !== 'undefined'
    && typeof FileSystemFileHandle.prototype?.createWritable === 'function';
  const webLocks = hasNavigator
    && 'locks' in navigator
    && typeof navigator.locks?.request === 'function';
  const broadcastChannel = typeof BroadcastChannel === 'function';

  return {
    opfs,
    opfsWritable,
    webLocks,
    broadcastChannel,
  };
}

// ---------------------------------------------------------------------------
// 1. Web Locks Contention Runner (Real navigator.locks with faithful fallback)
// ---------------------------------------------------------------------------

export type LockMode = 'exclusive' | 'shared';
export type LockScenarioId = 'exclusive-queue' | 'shared-then-exclusive';

export interface LockTaskSpec {
  readonly worker: string;
  readonly mode: LockMode;
  readonly delayMs: number;
  readonly holdMs: number;
}

export interface LockTimelineEntry {
  readonly worker: string;
  readonly mode: LockMode;
  readonly requestedAt: number;
  readonly acquiredAt: number;
  readonly releasedAt: number;
  readonly waitMs: number;
  readonly usedNativeApi: boolean;
}

export function getLockScenarioTasks(scenario: LockScenarioId): LockTaskSpec[] {
  if (scenario === 'exclusive-queue') {
    return [
      { worker: 'Tab A (Writer)', mode: 'exclusive', delayMs: 0, holdMs: 110 },
      { worker: 'Tab B (Writer)', mode: 'exclusive', delayMs: 20, holdMs: 110 },
      { worker: 'Tab C (Compactor)', mode: 'exclusive', delayMs: 40, holdMs: 100 },
    ];
  }
  return [
    { worker: 'Tab A (Reader)', mode: 'shared', delayMs: 0, holdMs: 130 },
    { worker: 'Tab B (Reader)', mode: 'shared', delayMs: 20, holdMs: 120 },
    { worker: 'Tab C (Writer)', mode: 'exclusive', delayMs: 40, holdMs: 100 },
  ];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Faithful FIFO shared/exclusive lock manager fallback for non-browser / test environments. */
export class InMemoryLockManager {
  private activeMode: LockMode | null = null;
  private activeCount = 0;
  private readonly queue: Array<{ mode: LockMode; grant: () => void }> = [];

  async request<T>(
    _name: string,
    options: { mode: LockMode },
    callback: () => Promise<T>,
  ): Promise<T> {
    await this.acquire(options.mode);
    try {
      return await callback();
    }
    finally {
      this.release();
    }
  }

  private acquire(mode: LockMode): Promise<void> {
    const canAcquireNow
      = this.activeCount === 0
        || (mode === 'shared' && this.activeMode === 'shared' && this.queue.length === 0);

    if (canAcquireNow) {
      this.activeMode = mode;
      this.activeCount += 1;
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      this.queue.push({ mode, grant: resolve });
    });
  }

  private release(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    if (this.activeCount > 0)
      return;

    this.activeMode = null;
    if (this.queue.length === 0)
      return;

    const first = this.queue[0];
    if (first.mode === 'exclusive') {
      this.queue.shift();
      this.activeMode = 'exclusive';
      this.activeCount = 1;
      first.grant();
      return;
    }

    while (this.queue.length > 0 && this.queue[0].mode === 'shared') {
      const next = this.queue.shift();
      if (next) {
        this.activeMode = 'shared';
        this.activeCount += 1;
        next.grant();
      }
    }
  }
}

export async function runLockScenario(
  tasks: readonly LockTaskSpec[],
  resourceName: string,
  preferNative = true,
): Promise<{ entries: LockTimelineEntry[]; totalMs: number; usedNativeApi: boolean }> {
  const hasNative = preferNative
    && typeof navigator !== 'undefined'
    && 'locks' in navigator
    && typeof navigator.locks?.request === 'function';
  const fallback = new InMemoryLockManager();
  const origin = performance.now();
  const entries: LockTimelineEntry[] = [];

  await Promise.all(
    tasks.map(async (task) => {
      if (task.delayMs > 0)
        await sleep(task.delayMs);
      const requestedAt = Math.round(performance.now() - origin);

      const runner = async () => {
        const acquiredAt = Math.round(performance.now() - origin);
        await sleep(task.holdMs);
        const releasedAt = Math.round(performance.now() - origin);
        entries.push({
          worker: task.worker,
          mode: task.mode,
          requestedAt,
          acquiredAt,
          releasedAt,
          waitMs: Math.max(0, acquiredAt - requestedAt),
          usedNativeApi: hasNative,
        });
      };

      if (hasNative) {
        await navigator.locks.request(resourceName, { mode: task.mode }, runner);
      }
      else {
        await fallback.request(resourceName, { mode: task.mode }, runner);
      }
    }),
  );

  entries.sort((a, b) => a.requestedAt - b.requestedAt || a.acquiredAt - b.acquiredAt);
  const totalMs = Math.max(1, ...entries.map((entry) => entry.releasedAt));

  return { entries, totalMs, usedNativeApi: hasNative };
}

// ---------------------------------------------------------------------------
// 2. OPFS Snapshot Store (with Memory Fallback)
// ---------------------------------------------------------------------------

export interface SnapshotPayload {
  readonly docId: string;
  readonly revision: number;
  readonly entries: Readonly<Record<string, string>>;
  readonly savedAtIso: string;
}

export interface SnapshotOpResult {
  readonly backend: 'opfs' | 'memory';
  readonly bytes: number;
  readonly durationMs: number;
  readonly payload: SnapshotPayload;
}

export interface SnapshotStore {
  write: (payload: SnapshotPayload) => Promise<SnapshotOpResult>;
  read: () => Promise<SnapshotOpResult | null>;
  clear: () => Promise<void>;
}

const OPFS_DIR_NAME = 'jun-devlog-crdt-lab';
const OPFS_FILE_NAME = 'snapshot.json';

export function createSnapshotStore(preferOpfs = true): SnapshotStore {
  let memoryJson: string | null = null;

  async function tryGetOpfsHandle(create: boolean): Promise<FileSystemFileHandle | null> {
    if (!preferOpfs)
      return null;
    const caps = detectBrowserCapabilities();
    if (!caps.opfs || !caps.opfsWritable)
      return null;
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create });
      return await dir.getFileHandle(OPFS_FILE_NAME, { create });
    }
    catch {
      return null;
    }
  }

  return {
    async write(payload: SnapshotPayload): Promise<SnapshotOpResult> {
      const start = performance.now();
      const json = JSON.stringify(payload, null, 2);
      const bytes = new TextEncoder().encode(json).byteLength;

      const handle = await tryGetOpfsHandle(true);
      if (handle) {
        try {
          const writable = await handle.createWritable();
          await writable.write(json);
          await writable.close();
          memoryJson = json;
          return {
            backend: 'opfs',
            bytes,
            durationMs: Number((performance.now() - start).toFixed(2)),
            payload,
          };
        }
        catch {
          // Fall through to memory store if quota or browser policy rejects OPFS write
        }
      }

      memoryJson = json;
      return {
        backend: 'memory',
        bytes,
        durationMs: Number((performance.now() - start).toFixed(2)),
        payload,
      };
    },

    async read(): Promise<SnapshotOpResult | null> {
      const start = performance.now();
      const handle = await tryGetOpfsHandle(false);
      if (handle) {
        try {
          const file = await handle.getFile();
          const text = await file.text();
          if (text.trim().length > 0) {
            const payload = JSON.parse(text) as SnapshotPayload;
            const bytes = new TextEncoder().encode(text).byteLength;
            return {
              backend: 'opfs',
              bytes,
              durationMs: Number((performance.now() - start).toFixed(2)),
              payload,
            };
          }
        }
        catch {
          // Fall back to memory copy
        }
      }

      if (!memoryJson)
        return null;

      const payload = JSON.parse(memoryJson) as SnapshotPayload;
      const bytes = new TextEncoder().encode(memoryJson).byteLength;
      return {
        backend: 'memory',
        bytes,
        durationMs: Number((performance.now() - start).toFixed(2)),
        payload,
      };
    },

    async clear(): Promise<void> {
      memoryJson = null;
      const caps = detectBrowserCapabilities();
      if (!preferOpfs || !caps.opfs)
        return;
      try {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: false });
        await dir.removeEntry(OPFS_FILE_NAME);
      }
      catch {
        // Ignore if file does not exist
      }
    },
  };
}
