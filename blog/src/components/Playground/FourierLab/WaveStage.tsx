import type { KeyboardEvent } from 'react';
import type { LabCopy } from './i18n';
import type { OvershootReport, WaveKind } from './types';
import { useEffect, useRef, useState } from 'react';
import { idealWave, TAU, waveHarmonics } from './fourier';
import { useCanvasPalette, useLabVisibility, useStageLoop } from './hooks';
import { TransportBar } from './TransportBar';

/** Seconds for the fundamental to turn once at speed 1. */
const PERIOD_SECONDS = 7;
const STATIC_PHASE = 0.16;
const K_SMOOTHING = 16;
const MARGIN = 12;

interface Latest {
  copy: LabCopy;
  kind: WaveKind;
  count: number;
  showCircles: boolean;
  showIdeal: boolean;
  showGibbs: boolean;
  speed: number;
  overshoot: OvershootReport;
}

export interface WaveStageProps extends Omit<Latest, 'copy'> {
  copy: LabCopy;
  reducedMotion: boolean;
}

export function WaveStage({
  copy,
  kind,
  count,
  showCircles,
  showIdeal,
  showGibbs,
  speed,
  overshoot,
  reducedMotion,
}: WaveStageProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrubRef = useRef<HTMLInputElement | null>(null);
  const visible = useLabVisibility(frameRef);
  const [playRequest, setPlayRequest] = useState<boolean | null>(null);
  const playing = playRequest ?? !reducedMotion;

  const latestRef = useRef<Latest>({ copy, kind, count, showCircles, showIdeal, showGibbs, speed, overshoot });
  const simRef = useRef({
    phase: 0,
    playing: true,
    reduced: false,
    shownCount: count,
  });

  useEffect(() => {
    latestRef.current = { copy, kind, count, showCircles, showIdeal, showGibbs, speed, overshoot };
  });

  const requestFrame = useStageLoop({
    canvasRef,
    active: visible,
    step: (dt) => {
      const s = simRef.current;
      const L = latestRef.current;
      let more = false;
      const gap = L.count - s.shownCount;
      if (Math.abs(gap) > 1e-3) {
        s.shownCount = s.reduced ? L.count : s.shownCount + gap * (1 - Math.exp(-dt * K_SMOOTHING));
        more = true;
      }
      else {
        s.shownCount = L.count;
      }
      if (s.playing) {
        s.phase = (s.phase + (dt * L.speed) / PERIOD_SECONDS) % 1;
        if (scrubRef.current)
          scrubRef.current.value = String(Math.round(s.phase * 1000));
        more = true;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.dataset.phase = s.phase.toFixed(3);
        canvas.dataset.k = String(L.count);
      }
      return more;
    },
    draw: (ctx, w, h) => drawFrame(ctx, w, h),
  });

  const paletteRef = useCanvasPalette(frameRef, requestFrame);

  useEffect(() => {
    simRef.current.reduced = reducedMotion;
    if (!reducedMotion)
      return;
    simRef.current.phase = STATIC_PHASE;
    simRef.current.shownCount = latestRef.current.count;
    if (scrubRef.current)
      scrubRef.current.value = String(Math.round(STATIC_PHASE * 1000));
    requestFrame();
  }, [reducedMotion, requestFrame]);

  useEffect(() => {
    simRef.current.playing = playing;
    const canvas = canvasRef.current;
    if (canvas)
      canvas.dataset.playing = String(playing);
    requestFrame();
  }, [playing, requestFrame]);

  useEffect(() => {
    requestFrame();
  }, [kind, count, showCircles, showIdeal, showGibbs, overshoot, requestFrame]);

  function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const p = paletteRef.current;
    if (!p)
      return;
    const s = simRef.current;
    const L = latestRef.current;
    const theta = s.phase * TAU;

    const narrow = w < 520;
    const unit = Math.min((w * (narrow ? 0.46 : 0.36) - MARGIN) / 2.9, h * 0.3);
    const cx = MARGIN + 1.4 * unit;
    const cy = h / 2;
    const waveX0 = cx + 1.5 * unit;
    const waveX1 = w - MARGIN;
    const waveW = Math.max(1, waveX1 - waveX0);
    const span = narrow ? 3 * Math.PI : 4 * Math.PI;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.font = `11px ${p.font}`;

    // Reference lines: the axis and the levels ±1.
    ctx.lineWidth = 1;
    ctx.strokeStyle = p.fg(0.12);
    ctx.beginPath();
    ctx.moveTo(waveX0, Math.round(cy) + 0.5);
    ctx.lineTo(waveX1, Math.round(cy) + 0.5);
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = p.fg(0.16);
    ctx.beginPath();
    for (const level of [1, -1]) {
      const y = Math.round(cy - level * unit) + 0.5;
      ctx.moveTo(waveX0, y);
      ctx.lineTo(waveX1, y);
    }
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = p.muted(0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('1', waveX0 - 6, cy - unit);
    ctx.fillText('−1', waveX0 - 6, cy + unit);

    // Harmonics with the newest one fading in while the count changes.
    const total = Math.ceil(s.shownCount - 1e-6);
    const harmonics = waveHarmonics(L.kind, Math.max(total, 1));
    const weights = harmonics.map((_, j) => Math.max(0, Math.min(1, s.shownCount - j)));

    // Chain of circles.
    let x = cx;
    let y = cy;
    if (L.showCircles) {
      ctx.lineWidth = 1;
      const tiers = [
        { upTo: 2, alpha: 0.42, path: new Path2D() },
        { upTo: 9, alpha: 0.27, path: new Path2D() },
        { upTo: Infinity, alpha: 0.17, path: new Path2D() },
      ];
      const arms = new Path2D();
      harmonics.forEach((harmonic, j) => {
        const radius = Math.abs(harmonic.amp) * weights[j] * unit;
        if (radius <= 0)
          return;
        const angle = harmonic.n * theta + (harmonic.amp < 0 ? Math.PI : 0);
        const nx = x + radius * Math.cos(angle);
        const ny = y - radius * Math.sin(angle);
        if (radius >= 0.45) {
          const tier = tiers.find((candidate) => j <= candidate.upTo) ?? tiers[2];
          tier.path.moveTo(x + radius, y);
          tier.path.arc(x, y, radius, 0, TAU);
          arms.moveTo(x, y);
          arms.lineTo(nx, ny);
        }
        x = nx;
        y = ny;
      });
      for (const tier of tiers) {
        ctx.strokeStyle = p.fg(tier.alpha);
        ctx.stroke(tier.path);
      }
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = p.accent(0.75);
      ctx.stroke(arms);
    }
    else {
      harmonics.forEach((harmonic, j) => {
        const radius = Math.abs(harmonic.amp) * weights[j] * unit;
        const angle = harmonic.n * theta + (harmonic.amp < 0 ? Math.PI : 0);
        x += radius * Math.cos(angle);
        y -= radius * Math.sin(angle);
      });
    }
    const tipX = x;
    const tipY = y;

    // Gibbs: the level 1 and the highest point of the partial sum.
    const markable = L.showGibbs && L.kind !== 'triangle';
    if (markable) {
      const peakY = cy - L.overshoot.peak * unit;
      const levelY = cy - unit;
      if (L.overshoot.peak > 1) {
        ctx.fillStyle = p.warm(0.12);
        ctx.fillRect(waveX0, peakY, waveW, levelY - peakY);
      }
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = p.warm(0.9);
      ctx.beginPath();
      ctx.moveTo(waveX0, peakY);
      ctx.lineTo(waveX1, peakY);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = p.warm(1);
      ctx.textAlign = 'right';
      ctx.textBaseline = peakY < 18 ? 'top' : 'bottom';
      ctx.fillText(L.overshoot.peak.toFixed(4), waveX1 - 2, peakY + (peakY < 18 ? 3 : -3));
    }

    // Ideal wave behind the partial sum.
    const samples = Math.max(2, Math.floor(waveW / 1.5));
    if (L.showIdeal) {
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = p.warm(0.75);
      ctx.beginPath();
      let previous = Number.NaN;
      for (let i = 0; i <= samples; i += 1) {
        const u = (i / samples) * span;
        const value = idealWave(L.kind, theta - u);
        const px = waveX0 + (i / samples) * waveW;
        const py = cy - value * unit;
        if (i === 0 || Math.abs(value - previous) > 0.9)
          ctx.moveTo(px, py);
        else
          ctx.lineTo(px, py);
        previous = value;
      }
      ctx.stroke();
      ctx.restore();
    }

    // The tip's height travels sideways into the waveform.
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = p.accent(0.6);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(waveX0, tipY);
    ctx.stroke();
    ctx.restore();

    // Partial sum, newest on the left and fading toward the right.
    const gradient = ctx.createLinearGradient(waveX0, 0, waveX1, 0);
    gradient.addColorStop(0, p.accent(1));
    gradient.addColorStop(1, p.accent(0.3));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= samples; i += 1) {
      const u = (i / samples) * span;
      let value = 0;
      for (let j = 0; j < harmonics.length; j += 1)
        value += weights[j] * harmonics[j].amp * Math.sin(harmonics[j].n * (theta - u));
      const px = waveX0 + (i / samples) * waveW;
      const py = cy - value * unit;
      if (i === 0)
        ctx.moveTo(px, py);
      else
        ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Pen, on the circles and at the start of the wave.
    for (const [px, py] of [[tipX, tipY], [waveX0, tipY]] as const) {
      ctx.fillStyle = p.accent(0.16);
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = p.accent(1);
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = p.dark ? 'rgb(9 9 11 / 0.9)' : 'rgb(255 255 255 / 0.95)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  function setPhase(next: number) {
    simRef.current.phase = ((next % 1) + 1) % 1;
    if (scrubRef.current)
      scrubRef.current.value = String(Math.round(simRef.current.phase * 1000));
    requestFrame();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      setPlayRequest(!playing);
    }
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setPlayRequest(false);
      const step = event.shiftKey ? 0.05 : 0.01;
      setPhase(simRef.current.phase + (event.key === 'ArrowRight' ? step : -step));
    }
  }

  return (
    <div className="fl-stage">
      <div ref={frameRef} className="fl-frame fl-frame-wave">
        <canvas
          ref={canvasRef}
          className="fl-canvas fl-canvas-wave"
          role="img"
          tabIndex={0}
          aria-label={copy.waveStageAria}
          data-testid="wave-canvas"
          onKeyDown={handleKeyDown}
        />
      </div>
      <TransportBar
        copy={copy}
        playing={playing}
        scrubRef={scrubRef}
        onToggle={() => setPlayRequest(!playing)}
        onScrub={(value) => {
          setPlayRequest(false);
          setPhase(value);
        }}
      />
    </div>
  );
}
