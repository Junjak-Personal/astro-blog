import { describe, expect, it } from 'vitest';
import {
  buildReductionTrace,
  buildReductionWgsl,
  computeExactSum,
  generateInputData,
  WORKGROUP_SIZE,
} from './reductionModel';

describe('reductionModel', () => {
  it('preserves exact sum for 16 and 32 elements under sequential and interleaved addressing', () => {
    for (const size of [16, 32] as const) {
      const data = generateInputData(size, 77);
      const expected = computeExactSum(data);

      for (const addressing of ['sequential', 'interleaved'] as const) {
        const trace = buildReductionTrace(data, addressing);
        expect(trace.exactSum).toBe(expected);
        expect(trace.numWorkgroups).toBe(size / WORKGROUP_SIZE);

        const last = trace.steps[trace.steps.length - 1];
        expect(last.phase).toBe('done');
        expect(last.finalSum).toBe(expected);

        const partialTotal = last.partialSums.reduce((acc, v) => acc + v, 0);
        expect(partialTotal).toBe(expected);
      }
    }
  });

  it('uses contiguous active thread lanes in sequential addressing vs strided lanes in interleaved', () => {
    const data = generateInputData(16, 12);
    const seq = buildReductionTrace(data, 'sequential');
    const inter = buildReductionTrace(data, 'interleaved');

    // First reduction step (index 1)
    const seqStep1 = seq.steps[1];
    expect(seqStep1.phase).toBe('reduce');
    expect(seqStep1.stride).toBe(4);
    expect(seqStep1.barrierAfter).toBe(true);
    const wg0SeqLids = seqStep1.ops.filter((op) => op.workgroup === 0).map((op) => op.localId);
    expect(wg0SeqLids).toEqual([0, 1, 2, 3]);

    const interStep1 = inter.steps[1];
    expect(interStep1.phase).toBe('reduce');
    expect(interStep1.stride).toBe(1);
    expect(interStep1.barrierAfter).toBe(true);
    const wg0InterLids = interStep1.ops.filter((op) => op.workgroup === 0).map((op) => op.localId);
    expect(wg0InterLids).toEqual([0, 2, 4, 6]);
  });

  it('achieves O(log2 N) parallel steps vs O(N) sequential additions', () => {
    const data16 = generateInputData(16, 5);
    const trace16 = buildReductionTrace(data16, 'sequential');
    expect(trace16.totalParallelSteps).toBe(4); // log2(8) + log2(2) = 3 + 1
    expect(trace16.totalSequentialOps).toBe(15);

    const data32 = generateInputData(32, 5);
    const trace32 = buildReductionTrace(data32, 'sequential');
    expect(trace32.totalParallelSteps).toBe(5); // log2(8) + log2(4) = 3 + 2
    expect(trace32.totalSequentialOps).toBe(31);
  });

  it('generates valid WGSL containing workgroup memory and workgroupBarrier()', () => {
    const seqCode = buildReductionWgsl('sequential');
    const interCode = buildReductionWgsl('interleaved');
    expect(seqCode).toContain('var<workgroup>');
    expect(seqCode).toContain('workgroupBarrier()');
    expect(seqCode).toContain('lid < stride');
    expect(interCode).toContain('(lid % (stride * 2u)) == 0u');
  });
});
