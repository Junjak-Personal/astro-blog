export type LabLocale = 'ko' | 'en' | 'jp';

export interface OptionItem<T extends string> {
  value: T;
  label: string;
}

export type ComputeBackend = 'webgpu' | 'cpu';

export interface BackendRuntimeInfo {
  /** Whether the browser exposes a working WebGPU adapter/device. */
  webgpuSupported: boolean;
  /** Currently active execution backend. */
  activeBackend: ComputeBackend;
  /** Optional reason when WebGPU is unavailable. */
  unavailableReason?: string;
}
