export type OscWaveform = 'sine' | 'triangle' | 'square';

export type FilterKind = 'bandpass' | 'lowpass' | 'highpass';

export type PresetId
  = | 'mechanical-thock'
    | 'analog-click'
    | 'wooden-detent'
    | 'soft-glass'
    | 'minimal-crisp';

export type SynthParams = {
  waveform: OscWaveform;
  filterType: FilterKind;
  frequency: number; // Hz (60 - 1600)
  decayMs: number; // ms (8 - 180)
  cutoff: number; // Hz (300 - 8000)
  q: number; // 0.5 - 12
  noiseMix: number; // 0 - 1
  jitter: number; // 0 - 0.25 (fractional pitch/noise variance)
};

export type SynthPreset = {
  id: PresetId;
  label: string;
  params: SynthParams;
};

export type SoundEventMeta = {
  label: string;
  frequency: number;
  decayMs: number;
  timestamp: number;
};

export type ParamSpec = {
  key: 'frequency' | 'decayMs' | 'cutoff' | 'q' | 'noiseMix' | 'jitter';
  label: string;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
};
