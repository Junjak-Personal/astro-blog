/** 빗소리와 효과음. 사용자가 무언가를 누르기 전에는 AudioContext를 만들지 않는다. */
export function createAudio() {
  let ctx: AudioContext | null = null;
  let rain: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let enabled = true;
  let active = true;
  let dawn = 0;

  function updateRain() {
    if (ctx && rain)
      rain.gain.setTargetAtTime(enabled ? 0.035 * (1 - dawn) : 0, ctx.currentTime, 0.6);
  }

  /** 클릭 처리 안에서만 부른다 */
  function unlock() {
    if (ctx) {
      if (active && ctx.state !== 'running')
        ctx.resume().catch(() => {});
      return;
    }
    try {
      ctx = new AudioContext();
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++)
        data[i] = Math.random() * 2 - 1;
      rain = ctx.createGain();
      rain.gain.value = 0;
      const source = ctx.createBufferSource();
      const low = ctx.createBiquadFilter();
      const high = ctx.createBiquadFilter();
      source.buffer = noise;
      source.loop = true;
      low.type = 'lowpass';
      low.frequency.value = 2600;
      high.type = 'highpass';
      high.frequency.value = 500;
      source.connect(high).connect(low).connect(rain).connect(ctx.destination);
      source.start();
      updateRain();
    }
    catch {
      ctx = null;
    }
  }

  function tone(freq: number, duration = 0.3, volume = 0.05, type: OscillatorType = 'square', at = 0, to?: number) {
    if (!ctx || !enabled || !active)
      return;
    const now = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (to)
      osc.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function hiss(duration: number, volume: number, freq: number, type: BiquadFilterType = 'highpass', at = 0) {
    if (!ctx || !enabled || !active)
      return;
    const now = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now, Math.random());
    source.stop(now + duration);
  }

  return {
    unlock,
    tone,
    clink() {
      tone(988, 0.08, 0.05);
      tone(1319, 0.4, 0.05, 'square', 0.08);
    },
    thunk() {
      tone(120, 0.2, 0.3, 'triangle', 0, 45);
      hiss(0.12, 0.22, 500, 'lowpass');
    },
    psst() {
      tone(1900, 0.05, 0.05);
      hiss(0.7, 0.14, 3800);
    },
    meow: () => tone(620, 0.35, 0.04, 'triangle', 0, 430),
    rumble() {
      for (let i = 0; i < 7; i++) {
        hiss(0.14, 0.1, 220, 'lowpass', i * 0.42);
        hiss(0.14, 0.08, 220, 'lowpass', i * 0.42 + 0.13);
      }
    },
    thunder: () => hiss(2.2, 0.16, 160, 'lowpass', 0.7),
    whoosh: () => hiss(1.6, 0.05, 700, 'lowpass'),
    setDawn(value: number) {
      dawn = value;
      updateRain();
    },
    toggle() {
      enabled = !enabled;
      unlock();
      updateRain();
      return enabled;
    },
    /** 화면 밖이거나 탭이 숨겨지면 소리도 멈춘다 */
    setActive(value: boolean) {
      active = value;
      if (!ctx)
        return;
      (active ? ctx.resume() : ctx.suspend()).catch(() => {});
    },
    destroy() {
      active = false;
      ctx?.close().catch(() => {});
      ctx = null;
    },
  };
}
export type AlleyAudio = ReturnType<typeof createAudio>;
