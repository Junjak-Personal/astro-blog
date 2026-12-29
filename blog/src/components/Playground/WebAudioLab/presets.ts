import type { ParamSpec, PresetId, SynthPreset } from './types';

export const SYNTH_PRESETS: readonly SynthPreset[] = [
  {
    id: 'mechanical-thock',
    label: 'Mechanical Thock',
    params: {
      waveform: 'triangle',
      filterType: 'bandpass',
      frequency: 155,
      decayMs: 52,
      cutoff: 1150,
      q: 2.2,
      noiseMix: 0.36,
      jitter: 0.06,
    },
  },
  {
    id: 'analog-click',
    label: 'Analog Click',
    params: {
      waveform: 'square',
      filterType: 'bandpass',
      frequency: 340,
      decayMs: 22,
      cutoff: 2600,
      q: 3.1,
      noiseMix: 0.52,
      jitter: 0.03,
    },
  },
  {
    id: 'wooden-detent',
    label: 'Wooden Detent',
    params: {
      waveform: 'triangle',
      filterType: 'bandpass',
      frequency: 245,
      decayMs: 42,
      cutoff: 1050,
      q: 5.4,
      noiseMix: 0.2,
      jitter: 0.05,
    },
  },
  {
    id: 'soft-glass',
    label: 'Soft Glass',
    params: {
      waveform: 'sine',
      filterType: 'lowpass',
      frequency: 820,
      decayMs: 96,
      cutoff: 4200,
      q: 6.8,
      noiseMix: 0.06,
      jitter: 0.02,
    },
  },
  {
    id: 'minimal-crisp',
    label: 'Minimal Crisp',
    params: {
      waveform: 'sine',
      filterType: 'highpass',
      frequency: 540,
      decayMs: 18,
      cutoff: 1800,
      q: 1.6,
      noiseMix: 0.24,
      jitter: 0.02,
    },
  },
];

export const DEFAULT_PRESET_ID: PresetId = 'mechanical-thock';

export function getPresetById(id: PresetId): SynthPreset {
  return SYNTH_PRESETS.find((preset) => preset.id === id) ?? SYNTH_PRESETS[0];
}

export const PARAM_SPECS: readonly ParamSpec[] = [
  {
    key: 'frequency',
    label: 'Freq',
    min: 60,
    max: 1600,
    step: 5,
    format: (v) => `${Math.round(v)} Hz`,
  },
  {
    key: 'decayMs',
    label: 'Decay',
    min: 8,
    max: 180,
    step: 1,
    format: (v) => `${Math.round(v)} ms`,
  },
  {
    key: 'cutoff',
    label: 'Cutoff',
    min: 300,
    max: 8000,
    step: 25,
    format: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`),
  },
  {
    key: 'q',
    label: 'Q',
    min: 0.5,
    max: 12,
    step: 0.1,
    format: (v) => v.toFixed(1),
  },
  {
    key: 'noiseMix',
    label: 'Noise',
    min: 0,
    max: 1,
    step: 0.01,
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'jitter',
    label: 'Jitter',
    min: 0,
    max: 0.25,
    step: 0.01,
    format: (v) => `±${Math.round(v * 100)}%`,
  },
];
