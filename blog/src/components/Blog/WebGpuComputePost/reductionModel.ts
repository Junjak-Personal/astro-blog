export type ReductionAddressing = 'sequential' | 'interleaved';

export type ReductionPhase = 'load' | 'reduce' | 'merge' | 'done';

export interface ReductionReadOp {
  workgroup: number;
  localId: number;
  globalId: number;
  fromA: number;
  fromB: number;
  to: number;
  valueA: number;
  valueB: number;
  result: number;
}

export interface ReductionStep {
  stepIndex: number;
  phase: ReductionPhase;
  stride: number;
  barrierAfter: boolean;
  /** Current shared memory values flattened across all workgroups (length = N). */
  values: number[];
  /** Partial sums per workgroup (populated once workgroup reduction completes). */
  partialSums: number[];
  /** Active thread reads/writes executed to produce this step. */
  ops: ReductionReadOp[];
  activeThreads: number;
  totalThreads: number;
  /** Cumulative parallel GPU steps executed so far (excluding initial load). */
  parallelStepsSoFar: number;
  /** Cumulative sequential CPU additions needed for the same data (N - 1 at completion). */
  sequentialOpsEquiv: number;
  finalSum: number | null;
}

export interface ReductionTrace {
  input: number[];
  workgroupSize: number;
  numWorkgroups: number;
  addressing: ReductionAddressing;
  steps: ReductionStep[];
  exactSum: number;
  totalParallelSteps: number;
  totalSequentialOps: number;
}

export const WORKGROUP_SIZE = 8;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateInputData(size: 16 | 32, seed = 42): number[] {
  const rand = mulberry32(seed);
  const out: number[] = [];
  for (let i = 0; i < size; i++) {
    out.push(Math.floor(rand() * 9) + 1);
  }
  return out;
}

export function computeExactSum(values: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    total += values[i];
  }
  return total;
}

export function buildReductionTrace(
  input: readonly number[],
  addressing: ReductionAddressing,
  workgroupSize = WORKGROUP_SIZE,
): ReductionTrace {
  const n = input.length;
  const numWorkgroups = Math.ceil(n / workgroupSize);
  const exactSum = computeExactSum(input);
  const totalSequentialOps = Math.max(0, n - 1);

  const shared = input.slice();
  const steps: ReductionStep[] = [];

  // Step 0: global buffer -> var<workgroup> shared memory load
  steps.push({
    stepIndex: 0,
    phase: 'load',
    stride: 0,
    barrierAfter: true,
    values: shared.slice(),
    partialSums: Array.from<number>({ length: numWorkgroups }).fill(0),
    ops: [],
    activeThreads: n,
    totalThreads: n,
    parallelStepsSoFar: 0,
    sequentialOpsEquiv: 0,
    finalSum: null,
  });

  // Build stride sequence for intra-workgroup reduction
  const strides: number[] = [];
  if (addressing === 'sequential') {
    for (let s = workgroupSize >> 1; s >= 1; s >>= 1) {
      strides.push(s);
    }
  }
  else {
    for (let s = 1; s < workgroupSize; s <<= 1) {
      strides.push(s);
    }
  }

  let parallelSteps = 0;
  for (const stride of strides) {
    parallelSteps += 1;
    const prev = shared.slice();
    const ops: ReductionReadOp[] = [];

    for (let wg = 0; wg < numWorkgroups; wg++) {
      const base = wg * workgroupSize;
      for (let lid = 0; lid < workgroupSize; lid++) {
        const isActive = addressing === 'sequential'
          ? lid < stride
          : lid % (stride * 2) === 0;

        if (!isActive)
          continue;

        const fromA = base + lid;
        const fromB = base + lid + stride;
        if (fromB >= n)
          continue;

        const valueA = prev[fromA];
        const valueB = prev[fromB];
        const result = valueA + valueB;
        shared[fromA] = result;
        ops.push({
          workgroup: wg,
          localId: lid,
          globalId: base + lid,
          fromA,
          fromB,
          to: fromA,
          valueA,
          valueB,
          result,
        });
      }
    }

    const partialSums = Array.from(
      { length: numWorkgroups },
      (_, wg) => shared[wg * workgroupSize] ?? 0,
    );

    steps.push({
      stepIndex: steps.length,
      phase: 'reduce',
      stride,
      barrierAfter: true,
      values: shared.slice(),
      partialSums,
      ops,
      activeThreads: ops.length,
      totalThreads: n,
      parallelStepsSoFar: parallelSteps,
      sequentialOpsEquiv: Math.min(totalSequentialOps, Math.round((parallelSteps / (strides.length + Math.log2(Math.max(1, numWorkgroups)))) * totalSequentialOps)),
      finalSum: null,
    });
  }

  const partialSums = Array.from(
    { length: numWorkgroups },
    (_, wg) => shared[wg * workgroupSize] ?? 0,
  );

  // Merge per-workgroup partial sums
  const mergeSteps = Math.max(1, Math.ceil(Math.log2(Math.max(1, numWorkgroups))));
  parallelSteps += mergeSteps;
  const mergeOps: ReductionReadOp[] = [];
  for (let wg = 1; wg < numWorkgroups; wg++) {
    mergeOps.push({
      workgroup: wg,
      localId: 0,
      globalId: wg * workgroupSize,
      fromA: 0,
      fromB: wg * workgroupSize,
      to: 0,
      valueA: partialSums[0],
      valueB: partialSums[wg],
      result: exactSum,
    });
  }

  steps.push({
    stepIndex: steps.length,
    phase: 'merge',
    stride: workgroupSize,
    barrierAfter: false,
    values: shared.slice(),
    partialSums,
    ops: mergeOps,
    activeThreads: Math.max(1, numWorkgroups - 1),
    totalThreads: n,
    parallelStepsSoFar: parallelSteps,
    sequentialOpsEquiv: totalSequentialOps,
    finalSum: exactSum,
  });

  steps.push({
    stepIndex: steps.length,
    phase: 'done',
    stride: 0,
    barrierAfter: false,
    values: shared.slice(),
    partialSums,
    ops: [],
    activeThreads: 1,
    totalThreads: n,
    parallelStepsSoFar: parallelSteps,
    sequentialOpsEquiv: totalSequentialOps,
    finalSum: exactSum,
  });

  return {
    input: input.slice(),
    workgroupSize,
    numWorkgroups,
    addressing,
    steps,
    exactSum,
    totalParallelSteps: parallelSteps,
    totalSequentialOps,
  };
}

export function buildReductionWgsl(
  addressing: ReductionAddressing,
  workgroupSize = WORKGROUP_SIZE,
): string {
  const loopBody = addressing === 'sequential'
    ? `  // Sequential addressing: contiguous active lanes [0 .. stride - 1]
  var stride: u32 = ${workgroupSize}u / 2u;
  loop {
    if (stride == 0u) { break; }
    if (lid < stride) {
      shared[lid] = shared[lid] + shared[lid + stride];
    }
    workgroupBarrier();
    stride = stride >> 1u;
  }`
    : `  // Interleaved addressing: strided active lanes (lid % (2 * stride) == 0)
  var stride: u32 = 1u;
  loop {
    if (stride >= ${workgroupSize}u) { break; }
    if ((lid % (stride * 2u)) == 0u) {
      shared[lid] = shared[lid] + shared[lid + stride];
    }
    workgroupBarrier();
    stride = stride << 1u;
  }`;

  return `@group(0) @binding(0) var<storage, read> inputData: array<f32>;
@group(0) @binding(1) var<storage, read_write> partialSums: array<f32>;

var<workgroup> shared: array<f32, ${workgroupSize}>;

@compute @workgroup_size(${workgroupSize})
fn main(
  @builtin(workgroup_id) wid: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(global_invocation_id) global_id: vec3<u32>,
) {
  let lid = local_id.x;
  let gid = global_id.x;

  // 1. Load global storage element into fast workgroup shared memory
  shared[lid] = select(0.0, inputData[gid], gid < arrayLength(&inputData));
  workgroupBarrier();

  // 2. Parallel tree reduction inside the workgroup
${loopBody}

  // 3. Thread 0 writes this workgroup's partial sum
  if (lid == 0u) {
    partialSums[wid.x] = shared[0];
  }
}`;
}

/**
 * Dispatches the real WGSL reduction shader on a GPUDevice, reads back the
 * per-workgroup partial sums via a MAP_READ staging buffer, and returns the sum.
 */
export async function runWebGpuReduction(
  device: GPUDevice,
  values: readonly number[],
  addressing: ReductionAddressing,
  workgroupSize = WORKGROUP_SIZE,
): Promise<{ sum: number; elapsedMs: number }> {
  const numWorkgroups = Math.ceil(values.length / workgroupSize);
  const inputArray = new Float32Array(values);
  const partialByteSize = Math.max(16, numWorkgroups * 4);

  const inputBuffer = device.createBuffer({
    size: Math.max(16, inputArray.byteLength),
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(inputBuffer, 0, inputArray.buffer, inputArray.byteOffset, inputArray.byteLength);

  const partialBuffer = device.createBuffer({
    size: partialByteSize,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });

  const readbackBuffer = device.createBuffer({
    size: partialByteSize,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });

  const module = device.createShaderModule({
    code: buildReductionWgsl(addressing, workgroupSize),
  });

  const pipeline = device.createComputePipeline({
    layout: 'auto',
    compute: { module, entryPoint: 'main' },
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: inputBuffer } },
      { binding: 1, resource: { buffer: partialBuffer } },
    ],
  });

  const t0 = performance.now();
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.dispatchWorkgroups(numWorkgroups);
  pass.end();
  encoder.copyBufferToBuffer(partialBuffer, 0, readbackBuffer, 0, partialByteSize);
  device.queue.submit([encoder.finish()]);

  await readbackBuffer.mapAsync(GPUMapMode.READ);
  const copy = new Float32Array(readbackBuffer.getMappedRange()).slice(0, numWorkgroups);
  readbackBuffer.unmap();
  const elapsedMs = performance.now() - t0;

  inputBuffer.destroy();
  partialBuffer.destroy();
  readbackBuffer.destroy();

  let sum = 0;
  for (let i = 0; i < copy.length; i++) {
    sum += copy[i];
  }
  return { sum, elapsedMs };
}
