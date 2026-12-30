export interface WebGPUProbeResult {
  supported: boolean;
  reason?: string;
}

let cachedProbe: Promise<WebGPUProbeResult> | null = null;

/**
 * Probes WebGPU availability once per page load without leaking console noise.
 */
export function probeWebGPU(): Promise<WebGPUProbeResult> {
  if (cachedProbe)
    return cachedProbe;

  cachedProbe = (async (): Promise<WebGPUProbeResult> => {
    if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu)
      return { supported: false, reason: 'navigator.gpu unavailable' };

    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter)
        return { supported: false, reason: 'no adapter' };
      return { supported: true };
    }
    catch {
      return { supported: false, reason: 'adapter request failed' };
    }
  })();

  return cachedProbe;
}

export interface AcquiredWebGPU {
  adapter: GPUAdapter;
  device: GPUDevice;
  format: GPUTextureFormat;
}

/**
 * Requests a fresh GPUDevice for a lab instance. Returns null gracefully when WebGPU
 * is unsupported, blocked, or fails initialization.
 */
export async function acquireWebGPU(): Promise<AcquiredWebGPU | null> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu)
    return null;

  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter)
      return null;

    const device = await adapter.requestDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();
    return { adapter, device, format };
  }
  catch {
    return null;
  }
}

export function configureWebGPUCanvas(
  canvas: HTMLCanvasElement,
  device: GPUDevice,
  format: GPUTextureFormat,
): GPUCanvasContext | null {
  try {
    const ctx = canvas.getContext('webgpu');
    if (!ctx)
      return null;
    ctx.configure({
      device,
      format,
      alphaMode: 'opaque',
    });
    return ctx;
  }
  catch {
    return null;
  }
}

export function createStorageBuffer(
  device: GPUDevice,
  data: Float32Array | Uint32Array,
  extraUsage = 0,
): GPUBuffer {
  const byteLength = Math.max(16, Math.ceil(data.byteLength / 4) * 4);
  const buffer = device.createBuffer({
    size: byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | extraUsage,
  });
  device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
  return buffer;
}
