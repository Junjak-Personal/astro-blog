export type TransferMode = 'clone' | 'transfer';

export type BufferSizeMb = 4 | 16 | 32;

export interface BufferAnalysis {
  readonly byteLength: number;
  readonly checksumHex: string;
  readonly histogram: readonly number[];
}

export interface WorkerTransferResult {
  readonly mode: TransferMode;
  readonly sizeMb: BufferSizeMb;
  readonly beforeByteLength: number;
  readonly afterSendByteLength: number;
  readonly returnedByteLength: number;
  readonly detachedOnSend: boolean;
  readonly postCallMs: number;
  readonly workerComputeMs: number;
  readonly roundTripMs: number;
  readonly checksumHex: string;
  readonly histogram: readonly number[];
  readonly usedRealWorker: boolean;
}

/** Deterministic buffer fill seeding every 64-byte sample across all 4KB OS pages. */
export function createDeterministicBuffer(byteLength: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(byteLength);
  const view = new Uint8Array(buffer);
  const stride = byteLength >= 1024 * 1024 ? 64 : 1;
  let state = 0x12345678;

  for (let i = 0; i < byteLength; i += stride) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    // Slight deterministic wave so histogram bins have varied heights across 0x0..0xF
    const highNibble = ((state >>> 24) + ((i >>> 12) & 0x03)) & 0x0F;
    const lowNibble = (state >>> 16) & 0x0F;
    view[i] = (highNibble << 4) | lowNibble;
  }

  if (byteLength > 0) {
    view[0] = 0x5A;
    view[byteLength - 1] = 0xA5;
  }
  return view;
}

/** Pure checksum + 16-bin histogram analysis (mirrors the inline Blob worker computation). */
export function analyzeByteBuffer(view: Uint8Array): BufferAnalysis {
  const bins = new Uint32Array(16);
  let hash = 0x811C9DC5;
  const len = view.length;
  // Stride by 64 bytes on multi-MB buffers so worker compute stays responsive while visiting all pages
  const stride = len >= 1024 * 1024 ? 64 : 1;

  for (let i = 0; i < len; i += stride) {
    const b = view[i];
    bins[b >>> 4] += 1;
    hash = Math.imul(hash ^ b, 0x01000193) >>> 0;
  }

  return {
    byteLength: len,
    checksumHex: `0x${hash.toString(16).padStart(8, '0').toUpperCase()}`,
    histogram: Array.from(bins),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0)
    return '0 B';
  if (bytes < 1024)
    return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024)
    return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

const INLINE_WORKER_SOURCE = `
self.onmessage = function(event) {
  const { id, mode, buffer } = event.data;
  const computeStart = performance.now();
  const view = new Uint8Array(buffer);
  const bins = new Uint32Array(16);
  let hash = 0x811C9DC5;
  const len = view.length;
  const stride = len >= 1024 * 1024 ? 64 : 1;

  for (let i = 0; i < len; i += stride) {
    const b = view[i];
    bins[b >>> 4] += 1;
    hash = Math.imul(hash ^ b, 0x01000193) >>> 0;
  }

  const workerComputeMs = performance.now() - computeStart;
  const payload = {
    id,
    mode,
    checksumHex: '0x' + hash.toString(16).padStart(8, '0').toUpperCase(),
    histogram: Array.from(bins),
    workerComputeMs,
    returnedByteLength: len,
    buffer: view.buffer,
  };

  if (mode === 'transfer') {
    self.postMessage(payload, [view.buffer]);
  } else {
    self.postMessage(payload);
  }
};
`;

interface WorkerReplyPayload {
  readonly id: number;
  readonly mode: TransferMode;
  readonly checksumHex: string;
  readonly histogram: readonly number[];
  readonly workerComputeMs: number;
  readonly returnedByteLength: number;
  readonly buffer: ArrayBuffer;
}

export interface ManagedTransferWorker {
  readonly isRealWorker: boolean;
  runTransfer: (mode: TransferMode, sizeMb: BufferSizeMb) => Promise<WorkerTransferResult>;
  dispose: () => void;
}

export function createManagedTransferWorker(): ManagedTransferWorker {
  let blobUrl: string | null = null;
  let worker: Worker | null = null;
  let seq = 0;
  const pending = new Map<
    number,
    {
      resolve: (reply: WorkerReplyPayload) => void;
      reject: (error: Error) => void;
    }
  >();

  if (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined') {
    try {
      const blob = new Blob([INLINE_WORKER_SOURCE], { type: 'text/javascript' });
      blobUrl = URL.createObjectURL(blob);
      worker = new Worker(blobUrl);
      worker.onmessage = (event: MessageEvent<WorkerReplyPayload>) => {
        const entry = pending.get(event.data.id);
        if (!entry)
          return;
        pending.delete(event.data.id);
        entry.resolve(event.data);
      };
      worker.onerror = (event) => {
        const err = new Error(event.message || 'Web Worker error');
        for (const entry of pending.values())
          entry.reject(err);
        pending.clear();
      };
    }
    catch {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
      worker = null;
    }
  }

  return {
    isRealWorker: worker !== null,
    async runTransfer(mode: TransferMode, sizeMb: BufferSizeMb): Promise<WorkerTransferResult> {
      const byteLength = sizeMb * 1024 * 1024;
      const view = createDeterministicBuffer(byteLength);
      const beforeByteLength = view.byteLength;

      if (!worker) {
        const t0 = performance.now();
        const cloned = mode === 'clone' ? view.slice() : view;
        const postCallMs = Math.round((performance.now() - t0) * 100) / 100;
        const computeStart = performance.now();
        const analysis = analyzeByteBuffer(cloned);
        const workerComputeMs = Math.round((performance.now() - computeStart) * 100) / 100;
        return {
          mode,
          sizeMb,
          beforeByteLength,
          afterSendByteLength: mode === 'transfer' ? 0 : beforeByteLength,
          returnedByteLength: analysis.byteLength,
          detachedOnSend: mode === 'transfer',
          postCallMs,
          workerComputeMs,
          roundTripMs: Math.round((performance.now() - t0) * 100) / 100,
          checksumHex: analysis.checksumHex,
          histogram: analysis.histogram,
          usedRealWorker: false,
        };
      }

      const id = ++seq;
      const { promise, resolve, reject } = Promise.withResolvers<WorkerReplyPayload>();
      pending.set(id, { resolve, reject });

      const roundTripStart = performance.now();
      const postStart = performance.now();
      if (mode === 'transfer') {
        worker.postMessage({ id, mode, buffer: view.buffer }, [view.buffer]);
      }
      else {
        worker.postMessage({ id, mode, buffer: view.buffer });
      }
      const postCallMs = Math.round((performance.now() - postStart) * 100) / 100;
      // After Transferable postMessage, the ArrayBuffer on the main thread is synchronously detached (byteLength === 0).
      const afterSendByteLength = view.byteLength;

      const reply = await promise;
      const roundTripMs = Math.round((performance.now() - roundTripStart) * 100) / 100;

      return {
        mode,
        sizeMb,
        beforeByteLength,
        afterSendByteLength,
        returnedByteLength: reply.buffer.byteLength,
        detachedOnSend: afterSendByteLength === 0,
        postCallMs,
        workerComputeMs: Math.round(reply.workerComputeMs * 100) / 100,
        roundTripMs,
        checksumHex: reply.checksumHex,
        histogram: reply.histogram,
        usedRealWorker: true,
      };
    },
    dispose() {
      for (const entry of pending.values())
        entry.reject(new DOMException('Worker terminated', 'AbortError'));
      pending.clear();
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
    },
  };
}
