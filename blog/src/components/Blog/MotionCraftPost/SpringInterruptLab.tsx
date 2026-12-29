import type { DampingRegime, SpringConfig, SpringState } from './physics';
import { Activity, ArrowLeftRight, RotateCcw, Zap } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { LabFrame } from './LabFrame';
import { labButtonClass } from './labStyles';
import {
  classifyDampingRegime,
  computeDampingRatio,
  computeNaturalFrequency,
  evaluateCubicBezier,
  SPRING_PRESETS,
  stepSpring,
} from './physics';
import './motion-labs.css';

interface SamplePoint {
  time: number;
  springPos: number;
  springVel: number;
  easingPos: number;
  easingVel: number;
  target: number;
}

interface EasingRun {
  from: number;
  to: number;
  elapsed: number;
  duration: number;
}

const HISTORY_SECONDS = 3.2;
const EASING_DURATION = 0.52;

export function SpringInterruptLab() {
  const kId = useId();
  const cId = useId();
  const mId = useId();

  const [config, setConfig] = useState<SpringConfig>({ ...SPRING_PRESETS.underdamped.config });
  const [target, setTarget] = useState(0.14);
  const [interruptCount, setInterruptCount] = useState(0);
  const [readout, setReadout] = useState({ springVel: 0, easingVel: 0 });
  const [bursting, setBursting] = useState(false);

  const springPuckRef = useRef<HTMLDivElement>(null);
  const easingPuckRef = useRef<HTMLDivElement>(null);
  const springTargetRef = useRef<HTMLDivElement>(null);
  const easingTargetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const configRef = useRef(config);
  configRef.current = config;

  const targetRef = useRef(target);
  const springRef = useRef<SpringState>({ position: 0.14, velocity: 0 });
  const easingPosRef = useRef(0.14);
  const easingVelRef = useRef(0);
  const easingRunRef = useRef<EasingRun | null>(null);
  const simTimeRef = useRef(0);
  const historyRef = useRef<SamplePoint[]>([]);
  const burstTimersRef = useRef<number[]>([]);
  const isDarkRef = useRef(false);

  const zeta = useMemo(() => computeDampingRatio(config), [config]);
  const omega = useMemo(() => computeNaturalFrequency(config), [config]);
  const regime = useMemo(() => classifyDampingRegime(zeta), [zeta]);

  const setNewTarget = useCallback((nextValue: number, countAsInterrupt = true) => {
    const clamped = Math.min(Math.max(nextValue, 0.06), 0.94);
    const wasMoving = Math.abs(springRef.current.velocity) > 0.08 || easingRunRef.current !== null;
    if (countAsInterrupt && wasMoving) {
      setInterruptCount((n) => n + 1);
    }

    targetRef.current = clamped;
    setTarget(clamped);

    // CSS easing restarts from current position with initial velocity reset to 0
    easingRunRef.current = {
      from: easingPosRef.current,
      to: clamped,
      elapsed: 0,
      duration: EASING_DURATION,
    };
  }, []);

  const clearBurst = useCallback(() => {
    for (const id of burstTimersRef.current) {
      window.clearTimeout(id);
    }
    burstTimersRef.current = [];
    setBursting(false);
  }, []);

  const handleFlip = useCallback(() => {
    clearBurst();
    const next = targetRef.current > 0.5 ? 0.14 : 0.86;
    setNewTarget(next, true);
  }, [clearBurst, setNewTarget]);

  const handleRapidInterrupt = useCallback(() => {
    clearBurst();
    setBursting(true);
    const startHigh = targetRef.current < 0.5;
    const seq = startHigh ? [0.88, 0.14, 0.84] : [0.12, 0.86, 0.16];
    setNewTarget(seq[0], false);
    const t1 = window.setTimeout(setNewTarget, 145, seq[1], true);
    const t2 = window.setTimeout(setNewTarget, 305, seq[2], true);
    const t3 = window.setTimeout(setBursting, 620, false);
    burstTimersRef.current = [t1, t2, t3];
  }, [clearBurst, setNewTarget]);

  const handleReset = useCallback(() => {
    clearBurst();
    springRef.current = { position: 0.14, velocity: 0 };
    easingPosRef.current = 0.14;
    easingVelRef.current = 0;
    easingRunRef.current = null;
    targetRef.current = 0.14;
    historyRef.current = [];
    setTarget(0.14);
    setInterruptCount(0);
    setReadout({ springVel: 0, easingVel: 0 });
  }, [clearBurst]);

  const handleSelectPreset = useCallback((id: DampingRegime) => {
    setConfig({ ...SPRING_PRESETS[id].config });
  }, []);

  const handleTrackPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    clearBurst();
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = (e.clientX - rect.left) / Math.max(1, rect.width);
    setNewTarget(norm, true);
  }, [clearBurst, setNewTarget]);

  useEffect(() => {
    return () => {
      for (const id of burstTimersRef.current) {
        window.clearTimeout(id);
      }
    };
  }, []);

  useEffect(() => {
    const syncTheme = () => {
      isDarkRef.current = document.documentElement.classList.contains('dark')
        || document.documentElement.getAttribute('data-theme') === 'dark';
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });

    let rafId = 0;
    let lastTs = performance.now();
    let uiSyncAccum = 0;

    const drawGraph = () => {
      const canvas = canvasRef.current;
      if (!canvas)
        return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10)
        return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx)
        return;

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;
      const dark = isDarkRef.current;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = dark ? 'rgba(24, 24, 27, 0.55)' : 'rgba(244, 244, 245, 0.72)';
      ctx.fillRect(0, 0, w, h);

      const midY = h * 0.52;
      const padX = 10;
      const plotW = w - padX * 2;
      const posTop = 18;
      const posH = midY - posTop - 10;
      const velTop = midY + 14;
      const velH = h - velTop - 10;
      const velCenter = velTop + velH * 0.5;

      // Divider & reference lines
      ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(24, 24, 27, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(padX, velCenter);
      ctx.lineTo(w - padX, velCenter);
      ctx.stroke();
      ctx.setLineDash([]);

      // Section labels
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = dark ? 'rgba(161, 161, 170, 0.9)' : 'rgba(82, 82, 91, 0.9)';
      ctx.fillText('x(t) DISPLACEMENT', padX, 12);
      ctx.fillText(w < 380 ? 'v(t) VELOCITY' : 'v(t) VELOCITY · interrupt kink on easing', padX, midY + 11);

      const samples = historyRef.current;
      const now = simTimeRef.current;
      const startTime = now - HISTORY_SECONDS;

      if (samples.length > 1) {
        const toX = (t: number) => padX + ((t - startTime) / HISTORY_SECONDS) * plotW;
        const toPosY = (v: number) => posTop + (1 - Math.min(Math.max(v, -0.15), 1.15)) * posH;
        const toVelY = (v: number) => velCenter - Math.max(-1, Math.min(1, v / 9.2)) * (velH * 0.46);

        // Target reference trace
        ctx.strokeStyle = dark ? 'rgba(161, 161, 170, 0.25)' : 'rgba(82, 82, 91, 0.24)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        for (let i = 0; i < samples.length; i += 1) {
          const sx = toX(samples[i].time);
          const sy = toPosY(samples[i].target);
          if (i === 0)
            ctx.moveTo(sx, sy);
          else
            ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Easing position (amber dashed)
        ctx.strokeStyle = dark ? '#fbbf24' : '#d97706';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (let i = 0; i < samples.length; i += 1) {
          const sx = toX(samples[i].time);
          const sy = toPosY(samples[i].easingPos);
          if (i === 0)
            ctx.moveTo(sx, sy);
          else
            ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Spring position (emerald solid)
        ctx.strokeStyle = dark ? '#34d399' : '#059669';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < samples.length; i += 1) {
          const sx = toX(samples[i].time);
          const sy = toPosY(samples[i].springPos);
          if (i === 0)
            ctx.moveTo(sx, sy);
          else
            ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Easing velocity (amber)
        ctx.strokeStyle = dark ? 'rgba(251, 191, 36, 0.85)' : 'rgba(217, 119, 6, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < samples.length; i += 1) {
          const sx = toX(samples[i].time);
          const sy = toVelY(samples[i].easingVel);
          if (i === 0)
            ctx.moveTo(sx, sy);
          else
            ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Spring velocity (emerald)
        ctx.strokeStyle = dark ? '#34d399' : '#059669';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < samples.length; i += 1) {
          const sx = toX(samples[i].time);
          const sy = toVelY(samples[i].springVel);
          if (i === 0)
            ctx.moveTo(sx, sy);
          else
            ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.04);
      lastTs = now;
      simTimeRef.current += dt;

      // Sub-step spring for rock-solid stability
      const subSteps = 2;
      const subDt = dt / subSteps;
      let nextSpring = springRef.current;
      for (let i = 0; i < subSteps; i += 1) {
        nextSpring = stepSpring(nextSpring, targetRef.current, configRef.current, subDt);
      }
      springRef.current = nextSpring;

      // Step easing
      const run = easingRunRef.current;
      if (run) {
        run.elapsed += dt;
        const progress = Math.min(run.elapsed / run.duration, 1);
        const { value, slope } = evaluateCubicBezier(progress, 0.22, 1, 0.36, 1);
        const span = run.to - run.from;
        easingPosRef.current = run.from + span * value;
        easingVelRef.current = progress >= 1 ? 0 : (span * slope) / run.duration;
        if (progress >= 1) {
          easingRunRef.current = null;
        }
      }
      else {
        easingVelRef.current = 0;
      }

      // Direct DOM transform for 60fps puck movement without React re-render overhead
      const springPct = Math.min(Math.max(nextSpring.position, 0.02), 0.98) * 100;
      const easingPct = Math.min(Math.max(easingPosRef.current, 0.02), 0.98) * 100;
      const targetPct = targetRef.current * 100;

      if (springPuckRef.current)
        springPuckRef.current.style.left = `${springPct}%`;
      if (easingPuckRef.current)
        easingPuckRef.current.style.left = `${easingPct}%`;
      if (springTargetRef.current)
        springTargetRef.current.style.left = `${targetPct}%`;
      if (easingTargetRef.current)
        easingTargetRef.current.style.left = `${targetPct}%`;

      // Record oscilloscope history
      const list = historyRef.current;
      list.push({
        time: simTimeRef.current,
        springPos: nextSpring.position,
        springVel: nextSpring.velocity,
        easingPos: easingPosRef.current,
        easingVel: easingVelRef.current,
        target: targetRef.current,
      });
      const cutoff = simTimeRef.current - HISTORY_SECONDS;
      while (list.length > 2 && list[0].time < cutoff) {
        list.shift();
      }

      drawGraph();

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.08) {
        uiSyncAccum = 0;
        setReadout({
          springVel: Math.round(nextSpring.velocity * 100),
          easingVel: Math.round(easingVelRef.current * 100),
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined' && canvasRef.current
      ? new ResizeObserver(() => drawGraph())
      : null;
    if (resizeObserver && canvasRef.current) {
      resizeObserver.observe(canvasRef.current);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      observer.disconnect();
    };
  }, []);

  return (
    <LabFrame
      index="LAB 01"
      title="Easing vs Interruptible Spring"
      testId="motion-lab-spring"
      toolbar={(
        <>
          <button
            type="button"
            data-testid="spring-flip-btn"
            className={labButtonClass(false)}
            onClick={handleFlip}
          >
            <ArrowLeftRight className="size-3.5" />
            <span>Flip</span>
          </button>
          <button
            type="button"
            data-testid="spring-interrupt-btn"
            className={labButtonClass(bursting)}
            onClick={handleRapidInterrupt}
          >
            <Zap className="size-3.5" />
            <span>Rapid Interrupt</span>
          </button>
          <button
            type="button"
            aria-label="Reset spring lab"
            className={labButtonClass(false)}
            onClick={handleReset}
          >
            <RotateCcw className="size-3.5" />
          </button>
        </>
      )}
      footer={(
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              ζ =
              {' '}
              <strong className="text-foreground">{zeta.toFixed(2)}</strong>
              {' '}
              (
              {regime}
              )
            </span>
            <span>
              ωₙ =
              {' '}
              <strong className="text-foreground">{omega.toFixed(1)}</strong>
              {' '}
              rad/s
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-emerald-600 dark:text-emerald-400">
              v_spring
              {' '}
              {readout.springVel >= 0 ? '+' : ''}
              {readout.springVel}
              %/s
            </span>
            <span className="text-amber-600 dark:text-amber-400">
              v_easing
              {' '}
              {readout.easingVel >= 0 ? '+' : ''}
              {readout.easingVel}
              %/s
            </span>
            <span data-testid="spring-interrupt-count">
              interrupts:
              {' '}
              {interruptCount}
            </span>
          </div>
        </>
      )}
    >
      {/* Interactive comparison tracks */}
      <div className="space-y-3 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>트랙 아무 곳이나 탭/클릭하거나 Rapid Interrupt로 이동 중 방향을 전환해 보세요.</span>
          <div className="flex flex-wrap items-center gap-1">
            {(Object.keys(SPRING_PRESETS) as DampingRegime[]).map((presetKey) => (
              <button
                key={presetKey}
                type="button"
                data-testid={`spring-preset-${presetKey}`}
                className={cn(
                  'h-7 touch-manipulation rounded border px-2 font-mono text-[11px] transition-colors cursor-pointer sm:h-6',
                  regime === presetKey
                    ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
                onClick={() => handleSelectPreset(presetKey)}
              >
                {SPRING_PRESETS[presetKey].label}
              </button>
            ))}
          </div>
        </div>

        {/* Track 1: CSS Easing */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[11px]">
            <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <span className="inline-block size-2 shrink-0 rounded-full bg-amber-500" />
              cubic-bezier(0.22, 1, 0.36, 1) · 520ms
            </span>
            <span className="text-muted-foreground">
              {`target = ${Math.round(target * 100)}%`}
            </span>
          </div>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Easing comparison track"
            aria-valuemin={6}
            aria-valuemax={94}
            aria-valuenow={Math.round(target * 100)}
            data-testid="spring-track-easing"
            onPointerDown={handleTrackPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight')
                setNewTarget(targetRef.current + 0.12, true);
              if (e.key === 'ArrowLeft')
                setNewTarget(targetRef.current - 0.12, true);
            }}
            className="ml-grid-stage ml-no-callout relative h-11 w-full cursor-crosshair touch-manipulation overflow-hidden rounded-md border border-border bg-muted/20 select-none"
          >
            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-border" />
            <div
              ref={easingTargetRef}
              style={{ left: `${target * 100}%` }}
              className="pointer-events-none absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-amber-500/50"
            />
            <div
              ref={easingPuckRef}
              style={{ left: `${target * 100}%` }}
              className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-500 bg-amber-500/20 shadow-sm"
            />
          </div>
        </div>

        {/* Track 2: Interruptible Spring */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[11px]">
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="inline-block size-2 shrink-0 rounded-full bg-emerald-500" />
              Interruptible Spring · F = −kx − cv
            </span>
            <span className="flex items-center gap-1 text-muted-foreground">
              <Activity className="size-3" />
              velocity preserved
            </span>
          </div>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Spring comparison track"
            aria-valuemin={6}
            aria-valuemax={94}
            aria-valuenow={Math.round(target * 100)}
            data-testid="spring-track-spring"
            onPointerDown={handleTrackPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight')
                setNewTarget(targetRef.current + 0.12, true);
              if (e.key === 'ArrowLeft')
                setNewTarget(targetRef.current - 0.12, true);
            }}
            className="ml-grid-stage ml-no-callout relative h-11 w-full cursor-crosshair touch-manipulation overflow-hidden rounded-md border border-border bg-muted/20 select-none"
          >
            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-border" />
            <div
              ref={springTargetRef}
              style={{ left: `${target * 100}%` }}
              className="pointer-events-none absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-emerald-500/50"
            />
            <div
              ref={springPuckRef}
              style={{ left: `${target * 100}%` }}
              className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-500 bg-emerald-500/25 shadow-sm"
            />
          </div>
        </div>

        {/* Live Canvas 2D waveform oscilloscope */}
        <div className="overflow-hidden rounded-md border border-border">
          <canvas
            ref={canvasRef}
            data-testid="spring-canvas"
            className="block h-[152px] w-full"
          />
        </div>

        {/* Parameter sliders */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <label htmlFor={kId} className="block space-y-0.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-muted-foreground">Stiffness k</span>
              <span className="font-semibold text-foreground">{config.stiffness}</span>
            </div>
            <input
              id={kId}
              type="range"
              min={60}
              max={600}
              step={5}
              value={config.stiffness}
              onChange={(e) => setConfig((prev) => ({ ...prev, stiffness: Number(e.target.value) }))}
              className="ml-slider"
            />
          </label>
          <label htmlFor={cId} className="block space-y-0.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-muted-foreground">Damping c</span>
              <span className="font-semibold text-foreground">{config.damping}</span>
            </div>
            <input
              id={cId}
              type="range"
              min={4}
              max={60}
              step={0.5}
              value={config.damping}
              onChange={(e) => setConfig((prev) => ({ ...prev, damping: Number(e.target.value) }))}
              className="ml-slider"
            />
          </label>
          <label htmlFor={mId} className="block space-y-0.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-muted-foreground">Mass m</span>
              <span className="font-semibold text-foreground">{config.mass.toFixed(1)}</span>
            </div>
            <input
              id={mId}
              type="range"
              min={0.4}
              max={3}
              step={0.1}
              value={config.mass}
              onChange={(e) => setConfig((prev) => ({ ...prev, mass: Number(e.target.value) }))}
              className="ml-slider"
            />
          </label>
        </div>
      </div>
    </LabFrame>
  );
}
