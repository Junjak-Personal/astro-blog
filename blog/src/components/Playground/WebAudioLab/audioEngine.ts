import type { SoundEventMeta, SynthParams } from './types';

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type HoldNodes = {
  osc: OscillatorNode;
  subOsc: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
};

const MIN_GAIN = 0.0001;
const MIN_FREQ = 20;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined')
    return null;
  const win = window as WindowWithWebkitAudio;
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private holdNodes: HoldNodes | null = null;
  private muted = false;
  private volume = 0.72;
  private iosWarmedUp = false;
  private onTrigger: ((meta: SoundEventMeta) => void) | null = null;

  setTriggerListener(listener: ((meta: SoundEventMeta) => void) | null): void {
    this.onTrigger = listener;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  isInitialized(): boolean {
    return this.ctx !== null;
  }

  getContextState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    this.syncMasterGain();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain)
      return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.012);
  }

  private warmupIosAudio(ctx: AudioContext): void {
    try {
      const silentBuffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(ctx.destination);
      source.start(0);
      this.iosWarmedUp = true;
    }
    catch {
      // Ignore if context is closing or destination is unavailable
    }
  }

  /**
   * Synchronously unlocks Web Audio inside a user gesture handler (pointerdown / touchend / click).
   * Required on iOS Safari where AudioContext starts suspended or becomes 'interrupted' after backgrounding.
   */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx)
      return;
    if ((ctx.state as string) !== 'running') {
      void ctx.resume().catch(() => {});
      this.warmupIosAudio(ctx);
    }
    else if (!this.iosWarmedUp) {
      this.warmupIosAudio(ctx);
    }
  }

  private ensureContext(): AudioContext | null {
    let created = false;
    if (!this.ctx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor)
        return null;

      const ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.08, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.65;

      compressor.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.compressor = compressor;
      this.masterGain = masterGain;
      this.analyser = analyser;
      this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx);
      this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx);
      this.iosWarmedUp = false;
      created = true;
    }

    // Handle both 'suspended' and iOS Safari's 'interrupted' AudioContext state
    if ((this.ctx.state as string) !== 'running') {
      void this.ctx.resume().catch(() => {});
      this.warmupIosAudio(this.ctx);
    }
    else if (created || !this.iosWarmedUp) {
      this.warmupIosAudio(this.ctx);
    }

    return this.ctx;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private notify(label: string, frequency: number, decayMs: number): void {
    this.onTrigger?.({
      label,
      frequency: Math.round(frequency),
      decayMs: Math.round(decayMs),
      timestamp: performance.now(),
    });
  }

  private playSynthVoice(
    params: SynthParams,
    options: {
      label: string;
      pitchMultiplier?: number;
      sweepRatio?: number;
      decayScale?: number;
      gainScale?: number;
      noiseBias?: number;
      usePinkNoise?: boolean;
      delaySec?: number;
    },
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor)
      return;

    const now = ctx.currentTime + (options.delaySec ?? 0);
    const jitterFactor = 1 + (Math.random() * 2 - 1) * params.jitter;
    const noiseJitter = 1 + (Math.random() * 2 - 1) * (params.jitter * 0.9);
    const pitchMult = options.pitchMultiplier ?? 1;
    const startFreq = clamp(params.frequency * pitchMult * jitterFactor, MIN_FREQ, 14000);
    const sweepRatio = options.sweepRatio ?? 0.48;
    const endFreq = clamp(startFreq * sweepRatio, MIN_FREQ, 14000);
    const decaySec = clamp((params.decayMs * (options.decayScale ?? 1)) / 1000, 0.008, 0.6);
    const gainScale = clamp(options.gainScale ?? 0.85, 0.05, 1.4);
    const noiseMix = clamp(params.noiseMix + (options.noiseBias ?? 0), 0, 1);

    const toneGainValue = Math.max(MIN_GAIN, (1 - noiseMix * 0.62) * 0.62 * gainScale);
    const noiseGainValue = Math.max(MIN_GAIN, noiseMix * 0.72 * noiseJitter * gainScale);

    // 1. Tonal body oscillator with pitch sweep
    const osc = ctx.createOscillator();
    osc.type = params.waveform;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + decaySec * 0.85);

    const toneFilter = ctx.createBiquadFilter();
    if (params.filterType === 'highpass') {
      toneFilter.type = 'highpass';
      toneFilter.frequency.setValueAtTime(clamp(params.cutoff * 0.28, 60, 4000), now);
    }
    else {
      toneFilter.type = 'lowpass';
      toneFilter.frequency.setValueAtTime(clamp(params.cutoff * 1.4, 240, 14000), now);
    }
    toneFilter.Q.setValueAtTime(clamp(params.q * 0.55, 0.5, 8), now);

    const toneEnv = ctx.createGain();
    toneEnv.gain.setValueAtTime(MIN_GAIN, now);
    toneEnv.gain.linearRampToValueAtTime(toneGainValue, now + 0.002);
    toneEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, now + decaySec);

    osc.connect(toneFilter);
    toneFilter.connect(toneEnv);
    toneEnv.connect(this.compressor);

    osc.start(now);
    osc.stop(now + decaySec + 0.015);

    // 2. Filtered noise transient for physical tactile click/thock
    const noiseBuf = options.usePinkNoise ? this.pinkNoiseBuffer : this.whiteNoiseBuffer;
    if (noiseBuf && noiseMix > 0.01) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const maxOffset = Math.max(0, noiseBuf.duration - decaySec - 0.03);
      const randomOffset = Math.random() * maxOffset;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = params.filterType;
      noiseFilter.frequency.setValueAtTime(clamp(params.cutoff * jitterFactor, 180, 14000), now);
      noiseFilter.Q.setValueAtTime(clamp(params.q, 0.5, 14), now);

      const noiseEnv = ctx.createGain();
      const noiseDecay = clamp(decaySec * 0.72, 0.007, 0.25);
      noiseEnv.gain.setValueAtTime(MIN_GAIN, now);
      noiseEnv.gain.linearRampToValueAtTime(noiseGainValue, now + 0.0015);
      noiseEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, now + noiseDecay);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseEnv);
      noiseEnv.connect(this.compressor);

      noiseSrc.start(now, randomOffset, noiseDecay + 0.02);
    }

    this.notify(options.label, startFreq, decaySec * 1000);
  }

  playPreview(params: SynthParams, label = 'Preview'): void {
    this.playSynthVoice(params, {
      label,
      sweepRatio: 0.52,
      gainScale: 0.9,
      usePinkNoise: params.frequency < 260,
    });
  }

  playKeycap(params: SynthParams, keyLabel: string, semitoneOffset: number): void {
    const pitchMultiplier = 2 ** (semitoneOffset / 12);
    // Downstroke body thock + subtle crisp switch leaf transient
    this.playSynthVoice(params, {
      label: `Key ${keyLabel}`,
      pitchMultiplier,
      sweepRatio: 0.44,
      decayScale: 1.0,
      gainScale: 0.92,
      usePinkNoise: true,
    });

    // Subtle secondary bottom-out click (micro-delayed 5ms)
    this.playSynthVoice(params, {
      label: `Key ${keyLabel}`,
      pitchMultiplier: pitchMultiplier * 2.15,
      sweepRatio: 0.65,
      decayScale: 0.32,
      gainScale: 0.28,
      noiseBias: 0.18,
      usePinkNoise: false,
      delaySec: 0.005,
    });
  }

  playDetent(params: SynthParams, direction: 1 | -1, step: number): void {
    const pitchMultiplier = direction === 1 ? 1.28 : 1.12;
    this.playSynthVoice(params, {
      label: `Detent ${step}`,
      pitchMultiplier,
      sweepRatio: direction === 1 ? 0.68 : 0.55,
      decayScale: 0.45,
      gainScale: 0.72,
      noiseBias: 0.12,
      usePinkNoise: false,
    });
  }

  playToggle(params: SynthParams, isOn: boolean): void {
    const baseMult = isOn ? 1.05 : 1.32;
    const secondMult = isOn ? 1.48 : 0.84;

    this.playSynthVoice(params, {
      label: isOn ? 'Toggle ON' : 'Toggle OFF',
      pitchMultiplier: baseMult,
      sweepRatio: isOn ? 1.22 : 0.72,
      decayScale: 0.52,
      gainScale: 0.74,
      usePinkNoise: false,
    });

    this.playSynthVoice(params, {
      label: isOn ? 'Toggle ON' : 'Toggle OFF',
      pitchMultiplier: secondMult,
      sweepRatio: isOn ? 1.14 : 0.68,
      decayScale: 0.62,
      gainScale: 0.62,
      noiseBias: -0.15,
      usePinkNoise: true,
      delaySec: 0.028,
    });
  }

  playSegment(params: SynthParams, index: number, total: number, label: string): void {
    const ratio = total > 1 ? index / (total - 1) : 0.5;
    const pitchMultiplier = 0.88 + ratio * 0.46;
    this.playSynthVoice(params, {
      label: `Seg ${label}`,
      pitchMultiplier,
      sweepRatio: 0.74,
      decayScale: 0.56,
      gainScale: 0.76,
      usePinkNoise: false,
    });
  }

  playSliderTick(params: SynthParams, normalizedPos: number, velocity: number): void {
    const speedNorm = clamp(velocity / 24, 0, 1);
    const pitchMultiplier = 0.78 + normalizedPos * 0.82 + speedNorm * 0.18;
    const gainScale = 0.36 + speedNorm * 0.48;
    this.playSynthVoice(params, {
      label: `Snap ${Math.round(normalizedPos * 100)}%`,
      pitchMultiplier,
      sweepRatio: 0.72,
      decayScale: 0.34,
      gainScale,
      noiseBias: speedNorm * 0.15,
      usePinkNoise: false,
    });
  }

  startHoldTension(params: SynthParams): void {
    this.stopHoldTension(false, params);
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor)
      return;

    const now = ctx.currentTime;
    const baseFreq = clamp(params.frequency * 0.75, 110, 380);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(baseFreq * 1.5, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(2.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(MIN_GAIN, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.06);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    osc.start(now);
    subOsc.start(now);

    this.holdNodes = { osc, subOsc, filter, gain };
    this.notify('Hold Start', baseFreq, 120);
  }

  updateHoldTension(progress: number, params: SynthParams): void {
    if (!this.ctx || !this.holdNodes)
      return;
    const clamped = clamp(progress, 0, 1);
    const now = this.ctx.currentTime;
    const baseFreq = clamp(params.frequency * 0.75, 110, 380);
    const nextFreq = baseFreq * (1 + clamped * 1.15);

    this.holdNodes.osc.frequency.setTargetAtTime(nextFreq, now, 0.025);
    this.holdNodes.subOsc.frequency.setTargetAtTime(nextFreq * 1.5, now, 0.025);
    this.holdNodes.filter.frequency.setTargetAtTime(520 + clamped * 2200, now, 0.025);
    this.holdNodes.gain.gain.setTargetAtTime(0.12 + clamped * 0.14, now, 0.025);
  }

  stopHoldTension(completed: boolean, params: SynthParams): void {
    if (this.ctx && this.holdNodes) {
      const now = this.ctx.currentTime;
      const { osc, subOsc, gain } = this.holdNodes;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(MIN_GAIN, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(MIN_GAIN, now + 0.045);
      osc.stop(now + 0.06);
      subOsc.stop(now + 0.06);
      this.holdNodes = null;
    }

    if (completed) {
      this.playConfirmChime(params);
    }
  }

  private playConfirmChime(params: SynthParams): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor)
      return;

    const now = ctx.currentTime;
    const root = clamp(Math.max(params.frequency * 1.8, 520), 440, 880);
    const notes = [root, root * 1.498]; // crisp perfect fifth

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(MIN_GAIN, start);
      env.gain.linearRampToValueAtTime(0.32, start + 0.006);
      env.gain.exponentialRampToValueAtTime(MIN_GAIN, start + 0.24);

      osc.connect(env);
      env.connect(this.compressor!);
      osc.start(start);
      osc.stop(start + 0.26);
    });

    this.notify('Hold Confirmed', notes[1], 240);
  }

  dispose(): void {
    if (this.holdNodes && this.ctx) {
      try {
        this.holdNodes.osc.stop();
        this.holdNodes.subOsc.stop();
      }
      catch {
        // already stopped
      }
      this.holdNodes = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.analyser = null;
    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;
  }
}
