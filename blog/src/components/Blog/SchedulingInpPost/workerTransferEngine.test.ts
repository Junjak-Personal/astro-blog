import { describe, expect, it } from 'vitest';
import {
  analyzeByteBuffer,
  createDeterministicBuffer,
  formatBytes,
} from './workerTransferEngine';

describe('workerTransferEngine', () => {
  it('allocates deterministic buffers with matching checksums', () => {
    const bufA = createDeterministicBuffer(64 * 1024);
    const bufB = createDeterministicBuffer(64 * 1024);

    expect(bufA.byteLength).toBe(65_536);
    expect(bufA[0]).toBe(0x5A);
    expect(bufA[bufA.length - 1]).toBe(0xA5);

    const resA = analyzeByteBuffer(bufA);
    const resB = analyzeByteBuffer(bufB);
    expect(resA.checksumHex).toBe(resB.checksumHex);
    expect(resA.histogram).toHaveLength(16);
    expect(resA.histogram.reduce((sum, n) => sum + n, 0)).toBe(65_536);
  });

  it('detaches the source ArrayBuffer when moved with structuredClone transfer', () => {
    const buf = createDeterministicBuffer(8192);
    expect(buf.byteLength).toBe(8192);

    const moved = structuredClone(buf.buffer, { transfer: [buf.buffer] });
    expect(buf.byteLength).toBe(0);
    expect(moved.byteLength).toBe(8192);

    const cloned = structuredClone(moved);
    expect(moved.byteLength).toBe(8192);
    expect(cloned.byteLength).toBe(8192);
  });

  it('formats byte counts clearly across units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(4096)).toBe('4.0 KB');
    expect(formatBytes(16 * 1024 * 1024)).toBe('16.0 MB');
  });
});
