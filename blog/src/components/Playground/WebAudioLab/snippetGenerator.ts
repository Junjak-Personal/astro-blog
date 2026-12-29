import type { SynthParams } from './types';

export function generateWebAudioSnippet(params: SynthParams): string {
  const decaySec = Number((params.decayMs / 1000).toFixed(3));
  const noiseMix = Number(params.noiseMix.toFixed(2));
  const jitter = Number(params.jitter.toFixed(2));
  const q = Number(params.q.toFixed(1));
  const freq = Math.round(params.frequency);
  const cutoff = Math.round(params.cutoff);

  return `let audioCtx: AudioContext | null = null;

export function playUiSound(volume = 0.7): void {
  const ctx = (audioCtx ??= new AudioContext());
  if (ctx.state === 'suspended') void ctx.resume();

  const now = ctx.currentTime;
  const decay = ${decaySec};
  const jitter = 1 + (Math.random() * 2 - 1) * ${jitter};
  const freq = Math.max(20, ${freq} * jitter);

  const osc = ctx.createOscillator();
  const toneGain = ctx.createGain();
  osc.type = '${params.waveform}';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.48), now + decay * 0.85);
  toneGain.gain.setValueAtTime(0.0001, now);
  toneGain.gain.linearRampToValueAtTime(Math.max(0.0001, ${(1 - noiseMix * 0.62).toFixed(2)} * 0.62 * volume), now + 0.002);
  toneGain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
  osc.connect(toneGain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + decay + 0.015);
${noiseMix > 0.01
  ? `
  const len = Math.floor(ctx.sampleRate * decay);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const noiseGain = ctx.createGain();
  noise.buffer = buf;
  filter.type = '${params.filterType}';
  filter.frequency.setValueAtTime(${cutoff} * jitter, now);
  filter.Q.setValueAtTime(${q}, now);
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(Math.max(0.0001, ${noiseMix} * 0.72 * volume), now + 0.0015);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + decay * 0.72);
  noise.connect(filter).connect(noiseGain).connect(ctx.destination);
  noise.start(now);`
  : ''}
}`;
}
