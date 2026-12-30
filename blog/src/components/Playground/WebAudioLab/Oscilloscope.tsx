import type { ProceduralAudioEngine } from './audioEngine';
import type { SoundEventMeta, SynthParams } from './types';
import { useEffect, useRef, useSyncExternalStore } from 'react';

function subscribeDomTheme(onStoreChange: () => void): () => void {
  if (typeof document === 'undefined')
    return () => {};
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  return () => observer.disconnect();
}

function getDomDarkSnapshot(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

function getDomDarkServerSnapshot(): boolean {
  return true;
}

type OscilloscopeProps = {
  engine: ProceduralAudioEngine;
  params: SynthParams;
  lastEvent: SoundEventMeta | null;
  muted: boolean;
  triggerSeq: number;
};

function buildDeterministicImpulse(params: SynthParams, freqOverride: number | undefined, length: number): Float32Array {
  const out = new Float32Array(length);
  const windowSec = Math.max(0.03, Math.min(0.16, (params.decayMs / 1000) * 1.4));
  const decaySec = Math.max(0.008, params.decayMs / 1000);
  const f0 = freqOverride ?? params.frequency;
  const toneWeight = 1 - params.noiseMix * 0.55;
  const noiseWeight = params.noiseMix * 0.65;
  let phase = 0;
  let seed = Math.round(f0 * 17 + params.cutoff * 3 + params.decayMs * 13) || 1337;

  for (let i = 0; i < length; i++) {
    const t = (i / (length - 1)) * windowSec;
    const progress = t / decaySec;
    const env = t < 0.002 ? t / 0.002 : Math.exp(-progress * 4.4);
    const instFreq = f0 * (0.48 + 0.52 * Math.exp(-progress * 2.2));
    phase += (2 * Math.PI * instFreq * windowSec) / length;

    let oscSample = Math.sin(phase);
    if (params.waveform === 'triangle') {
      oscSample = (2 / Math.PI) * Math.asin(Math.sin(phase));
    }
    else if (params.waveform === 'square') {
      oscSample = Math.sin(phase) >= 0 ? 0.78 : -0.78;
    }

    // Deterministic pseudo-random noise burst shaped by cutoff/decay
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const white = (seed / 4294967296) * 2 - 1;
    const noiseEnv = Math.exp(-(t / (decaySec * 0.65)) * 4.6);

    out[i] = Math.max(-1, Math.min(1, (oscSample * toneWeight * env + white * noiseWeight * noiseEnv) * 0.85));
  }
  return out;
}

export function Oscilloscope({ engine, params, lastEvent, muted, triggerSeq }: OscilloscopeProps) {
  const domDark = useSyncExternalStore(subscribeDomTheme, getDomDarkSnapshot, getDomDarkServerSnapshot);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const paramsRef = useRef(params);
  const lastEventRef = useRef(lastEvent);

  paramsRef.current = params;
  lastEventRef.current = lastEvent;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas)
      return;

    const ctx2d = canvas.getContext('2d');
    if (!ctx2d)
      return;

    const isDark = domDark;
    const bgGrid = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
    const baselineColor = isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(15, 23, 42, 0.2)';
    const strokeRgb = muted
      ? (isDark ? '161, 161, 170' : '113, 113, 122')
      : (isDark ? '52, 211, 153' : '5, 150, 105');

    const prefersReducedMotion = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0)
        return { w: 320, h: 88 };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: rect.width, h: rect.height };
    };

    const drawGrid = (w: number, h: number) => {
      ctx2d.clearRect(0, 0, w, h);
      ctx2d.strokeStyle = bgGrid;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      for (let i = 1; i < 4; i++) {
        const y = (h / 4) * i;
        ctx2d.moveTo(0, y);
        ctx2d.lineTo(w, y);
      }
      for (let i = 1; i < 6; i++) {
        const x = (w / 6) * i;
        ctx2d.moveTo(x, 0);
        ctx2d.lineTo(x, h);
      }
      ctx2d.stroke();

      ctx2d.strokeStyle = baselineColor;
      ctx2d.setLineDash([3, 4]);
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
    };

    let lastDraw: { samples: Float32Array | null; gainScale: number; alpha: number } = {
      samples: null,
      gainScale: 1,
      alpha: 0.7,
    };

    const drawWave = (samples: Float32Array | null, gainScale: number, alpha: number) => {
      lastDraw = { samples, gainScale, alpha };
      const { w, h } = resizeCanvas();
      drawGrid(w, h);

      ctx2d.strokeStyle = `rgba(${strokeRgb}, ${alpha})`;
      ctx2d.lineWidth = 1.75;
      ctx2d.lineJoin = 'round';
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();

      if (!samples || samples.length === 0) {
        ctx2d.moveTo(0, h / 2);
        ctx2d.lineTo(w, h / 2);
        ctx2d.stroke();
        return;
      }

      // Anchor on rising zero-crossing when using live analyser buffer
      let startIdx = 0;
      const maxSearch = Math.min(samples.length / 2, 256);
      for (let i = 1; i < maxSearch; i++) {
        if (samples[i - 1] <= 0 && samples[i] > 0) {
          startIdx = i;
          break;
        }
      }

      const count = Math.min(samples.length - startIdx, 320);
      for (let i = 0; i < count; i++) {
        const v = samples[startIdx + i] * gainScale;
        const x = (i / (count - 1)) * w;
        const y = h / 2 - Math.max(-1, Math.min(1, v)) * (h * 0.42);
        if (i === 0)
          ctx2d.moveTo(x, y);
        else
          ctx2d.lineTo(x, y);
      }
      ctx2d.stroke();
    };

    const resizeObserver = new ResizeObserver(() => {
      if (rafRef.current === null) {
        drawWave(lastDraw.samples, lastDraw.gainScale, lastDraw.alpha);
      }
    });
    resizeObserver.observe(canvas);

    if (triggerSeq === 0) {
      drawWave(null, 1, 0.7);
      return () => {
        resizeObserver.disconnect();
      };
    }

    const analyser = engine.getAnalyser();
    const fallbackTrace = buildDeterministicImpulse(
      paramsRef.current,
      lastEventRef.current?.frequency,
      320,
    );

    if (prefersReducedMotion) {
      if (analyser && !muted) {
        const liveBuf = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(liveBuf);
        let peak = 0;
        for (let i = 0; i < liveBuf.length; i++) {
          const a = Math.abs(liveBuf[i]);
          if (a > peak)
            peak = a;
        }
        drawWave(peak > 0.008 ? liveBuf : fallbackTrace, peak > 0.008 ? 1.55 : 0.9, muted ? 0.5 : 0.95);
      }
      else {
        drawWave(fallbackTrace, 0.85, muted ? 0.45 : 0.9);
      }
      return () => {
        resizeObserver.disconnect();
      };
    }

    const liveBuffer = analyser ? new Float32Array(analyser.fftSize) : null;
    let latchedBuffer: Float32Array | null = null;
    let latchedAt = 0;
    const startedAt = performance.now();
    const HOLD_MS = 950;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - startedAt;

      let livePeak = 0;
      if (analyser && liveBuffer && !muted) {
        analyser.getFloatTimeDomainData(liveBuffer);
        for (let i = 0; i < liveBuffer.length; i++) {
          const absV = Math.abs(liveBuffer[i]);
          if (absV > livePeak)
            livePeak = absV;
        }
      }

      if (livePeak > 0.008 && liveBuffer) {
        latchedBuffer = new Float32Array(liveBuffer);
        latchedAt = now;
        drawWave(liveBuffer, 1.55, 1);
      }
      else if (latchedBuffer) {
        const holdElapsed = now - latchedAt;
        const fade = Math.max(0, 1 - holdElapsed / HOLD_MS);
        drawWave(latchedBuffer, 1.55 * (0.2 + 0.8 * fade), 0.35 + 0.65 * fade);
      }
      else {
        // Fallback triggered trace when audio sink is silent (e.g. headless/muted)
        const fade = Math.max(0, 1 - elapsed / HOLD_MS);
        drawWave(fallbackTrace, 0.92 * (0.15 + 0.85 * fade), (muted ? 0.45 : 0.95) * (0.35 + 0.65 * fade));
      }

      const doneAt = latchedBuffer ? latchedAt + HOLD_MS : startedAt + HOLD_MS;
      if (now < doneAt) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
      else {
        drawWave(null, 1, 0.7);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      resizeObserver.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [domDark, engine, muted, triggerSeq]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Oscilloscope
        </h2>
        <span className="truncate font-mono tabular-nums text-muted-foreground">
          {muted
            ? 'Muted'
            : lastEvent
              ? `${lastEvent.label} · ${lastEvent.frequency}Hz · ${lastEvent.decayMs}ms`
              : 'Idle'}
        </span>
      </div>
      <div className="relative overflow-hidden rounded-md border border-border bg-muted/30">
        <canvas
          ref={canvasRef}
          data-testid="oscilloscope-canvas"
          aria-label="Real-time audio waveform oscilloscope"
          role="img"
          className="block h-[88px] w-full"
        />
      </div>
    </div>
  );
}
