import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { LabCopy } from './i18n';
import type { FourierTerm, Point } from './types';
import { useEffect, useRef, useState } from 'react';
import { blendTerms, chainPositions, pathLength, sampleCurve, TAU } from './fourier';
import { useCanvasPalette, useLabVisibility, useStageLoop } from './hooks';
import { TransportBar } from './TransportBar';

/** Seconds for one full loop at speed 1. */
const PERIOD_SECONDS = 14;
const SHAPE_MORPH_MS = 720;
const TERMS_MORPH_MS = 260;
const STATIC_PHASE = 0.27;
const TRAIL_SAMPLES = 600;
const TRAIL_GROUPS = 30;
const MIN_STROKE_STEP = 0.01;
const MIN_STROKE_LENGTH = 0.4;
const MIN_STROKE_POINTS = 6;
const MAX_STROKE_POINTS = 4000;

interface Morph {
  from: readonly FourierTerm[];
  to: readonly FourierTerm[];
  centerFrom: Point;
  centerTo: Point;
  elapsed: number;
  duration: number;
  /** A whole new shape rather than a change in the number of terms. */
  shape: boolean;
}

interface Latest {
  copy: LabCopy;
  center: Point;
  original: readonly Point[];
  active: readonly FourierTerm[];
  showCircles: boolean;
  showTrail: boolean;
  showOriginal: boolean;
  speed: number;
}

export interface EpicycleStageProps {
  copy: LabCopy;
  /** Centroid of the shape in stage units; the chain of circles is anchored here. */
  center: Point;
  /** The path the transform was given, in stage units. */
  original: readonly Point[];
  active: readonly FourierTerm[];
  /** Changes whenever the shape itself changes, which makes the circles morph slowly. */
  shapeVersion: number;
  showCircles: boolean;
  showTrail: boolean;
  showOriginal: boolean;
  speed: number;
  reducedMotion: boolean;
  showHint: boolean;
  onStroke: (points: Point[]) => void;
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

export function EpicycleStage({
  copy,
  center,
  original,
  active,
  shapeVersion,
  showCircles,
  showTrail,
  showOriginal,
  speed,
  reducedMotion,
  showHint,
  onStroke,
}: EpicycleStageProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrubRef = useRef<HTMLInputElement | null>(null);
  const visible = useLabVisibility(frameRef);
  const [playRequest, setPlayRequest] = useState<boolean | null>(null);
  const playing = playRequest ?? !reducedMotion;

  const latestRef = useRef<Latest>({ copy, center, original, active, showCircles, showTrail, showOriginal, speed });
  const onStrokeRef = useRef(onStroke);
  const simRef = useRef({
    t: 0,
    playing: true,
    reduced: false,
    morph: null as Morph | null,
    display: [] as readonly FourierTerm[],
    displayCenter: { x: 0, y: 0 } as Point,
    overlayAlpha: 1,
    drawing: false,
    pointerId: -1,
    stroke: [] as Point[],
    shapeVersion: Number.NaN,
    chain: new Float64Array(0),
    trail: new Float64Array(TRAIL_SAMPLES * 2),
  });

  useEffect(() => {
    latestRef.current = { copy, center, original, active, showCircles, showTrail, showOriginal, speed };
    onStrokeRef.current = onStroke;
  });

  const requestFrame = useStageLoop({
    canvasRef,
    active: visible,
    step: (dt) => {
      const s = simRef.current;
      let more = false;
      if (s.morph) {
        s.morph.elapsed += dt * 1000;
        if (s.morph.elapsed >= s.morph.duration)
          s.morph = null;
        else
          more = true;
      }
      if (s.playing && !s.drawing) {
        s.t = (s.t + (dt * latestRef.current.speed) / PERIOD_SECONDS) % 1;
        if (scrubRef.current)
          scrubRef.current.value = String(Math.round(s.t * 1000));
        more = true;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.dataset.phase = s.t.toFixed(3);
        canvas.dataset.terms = String(s.display.length);
      }
      return more;
    },
    draw: (ctx, w, h) => drawFrame(ctx, w, h),
  });

  const paletteRef = useCanvasPalette(frameRef, requestFrame);

  // Reduced motion: start paused on a frame that already shows the whole shape.
  useEffect(() => {
    simRef.current.reduced = reducedMotion;
    if (!reducedMotion)
      return;
    simRef.current.t = STATIC_PHASE;
    simRef.current.morph = null;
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

  // A new set of terms: morph from whatever is on screen right now.
  useEffect(() => {
    const s = simRef.current;
    const shapeChanged = s.shapeVersion !== shapeVersion;
    s.shapeVersion = shapeVersion;
    const firstShow = s.display.length === 0;
    const duration = s.reduced ? 0 : shapeChanged ? SHAPE_MORPH_MS : TERMS_MORPH_MS;
    if (duration === 0) {
      s.morph = null;
      s.displayCenter = center;
    }
    else {
      s.morph = {
        from: s.display,
        to: active,
        centerFrom: firstShow ? center : s.displayCenter,
        centerTo: center,
        elapsed: 0,
        duration,
        shape: shapeChanged,
      };
    }
    requestFrame();
  }, [active, center, shapeVersion, requestFrame]);

  useEffect(() => {
    requestFrame();
  }, [showCircles, showTrail, showOriginal, original, requestFrame]);

  function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const p = paletteRef.current;
    if (!p)
      return;
    const s = simRef.current;
    const L = latestRef.current;
    const scale = Math.min(w, h) / 2;
    const ox = w / 2;
    const oy = h / 2;

    // Faint axes give the eye a fixed frame while everything else moves.
    ctx.lineWidth = 1;
    ctx.strokeStyle = p.fg(0.07);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(oy) + 0.5);
    ctx.lineTo(w, Math.round(oy) + 0.5);
    ctx.moveTo(Math.round(ox) + 0.5, 0);
    ctx.lineTo(Math.round(ox) + 0.5, h);
    ctx.stroke();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (s.drawing) {
      const stroke = s.stroke;
      if (stroke.length > 0) {
        ctx.strokeStyle = p.accent(0.95);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        stroke.forEach((pt, i) => {
          const x = ox + pt.x * scale;
          const y = oy + pt.y * scale;
          if (i === 0)
            ctx.moveTo(x, y);
          else
            ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.fillStyle = p.accent(0.9);
        ctx.beginPath();
        ctx.arc(ox + stroke[0].x * scale, oy + stroke[0].y * scale, 4, 0, TAU);
        ctx.fill();
      }
      return;
    }

    // Terms and anchor for this frame, blended while a morph is running.
    let terms: readonly FourierTerm[] = L.active;
    let anchor = L.center;
    let overlayAlpha = 1;
    const morph = s.morph;
    if (morph) {
      const u = easeInOutCubic(Math.min(1, morph.elapsed / morph.duration));
      terms = blendTerms(morph.from, morph.to, u);
      anchor = {
        x: morph.centerFrom.x + (morph.centerTo.x - morph.centerFrom.x) * u,
        y: morph.centerFrom.y + (morph.centerTo.y - morph.centerFrom.y) * u,
      };
      if (morph.shape)
        overlayAlpha = u;
    }
    s.display = terms;
    s.displayCenter = anchor;
    s.overlayAlpha = overlayAlpha;

    const ax = ox + anchor.x * scale;
    const ay = oy + anchor.y * scale;
    const toX = (x: number) => ax + x * scale;
    const toY = (y: number) => ay + y * scale;

    // Original path, dashed.
    if (L.showOriginal && L.original.length > 1) {
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = p.warm(0.7 * overlayAlpha);
      ctx.beginPath();
      L.original.forEach((pt, i) => {
        const x = ox + pt.x * scale;
        const y = oy + pt.y * scale;
        if (i === 0)
          ctx.moveTo(x, y);
        else
          ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    const t = s.t;

    // Circles and the arms that join them.
    if (L.showCircles) {
      const needed = (terms.length + 1) * 2;
      if (s.chain.length < needed)
        s.chain = new Float64Array(needed);
      const chain = chainPositions(terms, t, s.chain);
      const tiers = [
        { upTo: 2, alpha: 0.4, path: new Path2D() },
        { upTo: 11, alpha: 0.26, path: new Path2D() },
        { upTo: Infinity, alpha: 0.16, path: new Path2D() },
      ];
      const arms = new Path2D();
      for (let j = 0; j < terms.length; j += 1) {
        const radius = terms[j].amp * scale;
        if (radius < 0.45)
          continue;
        const cx = toX(chain[2 * j]);
        const cy = toY(chain[2 * j + 1]);
        const tier = tiers.find((candidate) => j <= candidate.upTo) ?? tiers[2];
        tier.path.moveTo(cx + radius, cy);
        tier.path.arc(cx, cy, radius, 0, TAU);
        arms.moveTo(cx, cy);
        arms.lineTo(toX(chain[2 * j + 2]), toY(chain[2 * j + 3]));
      }
      ctx.lineWidth = 1;
      for (const tier of tiers) {
        ctx.strokeStyle = p.fg(tier.alpha);
        ctx.stroke(tier.path);
      }
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = p.accent(0.7);
      ctx.stroke(arms);

      ctx.fillStyle = p.fg(0.5);
      ctx.beginPath();
      ctx.arc(ax, ay, 2, 0, TAU);
      ctx.fill();
    }

    // Pen trail: the last full loop, brightest at the pen.
    const trail = sampleCurve(terms, t - 1, 1 / (TRAIL_SAMPLES - 1), TRAIL_SAMPLES, s.trail);
    const lastX = toX(trail[2 * (TRAIL_SAMPLES - 1)]);
    const lastY = toY(trail[2 * (TRAIL_SAMPLES - 1) + 1]);
    if (L.showTrail) {
      const perGroup = (TRAIL_SAMPLES - 1) / TRAIL_GROUPS;
      for (let g = 0; g < TRAIL_GROUPS; g += 1) {
        const from = Math.floor(g * perGroup);
        const to = Math.min(TRAIL_SAMPLES - 1, Math.ceil((g + 1) * perGroup));
        const age = (g + 0.5) / TRAIL_GROUPS;
        ctx.strokeStyle = p.accent(0.05 + 0.95 * age ** 1.7);
        ctx.lineWidth = 0.9 + 2.1 * age;
        ctx.beginPath();
        ctx.moveTo(toX(trail[2 * from]), toY(trail[2 * from + 1]));
        for (let i = from + 1; i <= to; i += 1)
          ctx.lineTo(toX(trail[2 * i]), toY(trail[2 * i + 1]));
        ctx.stroke();
      }
    }

    // Pen.
    ctx.fillStyle = p.accent(0.16);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.accent(1);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 3.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = p.dark ? 'rgb(9 9 11 / 0.9)' : 'rgb(255 255 255 / 0.95)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  function toStagePoint(event: { clientX: number; clientY: number }): Point | null {
    const canvas = canvasRef.current;
    if (!canvas)
      return null;
    const rect = canvas.getBoundingClientRect();
    const half = Math.min(rect.width, rect.height) / 2;
    if (half <= 0)
      return null;
    // Keep the stroke on the canvas even if the pointer wanders off while it is captured.
    const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left));
    const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top));
    return { x: (x - rect.width / 2) / half, y: (y - rect.height / 2) / half };
  }

  function appendStrokePoint(point: Point) {
    const stroke = simRef.current.stroke;
    const last = stroke[stroke.length - 1];
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < MIN_STROKE_STEP)
      return;
    if (stroke.length < MAX_STROKE_POINTS)
      stroke.push(point);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0)
      return;
    const point = toStagePoint(event);
    if (!point)
      return;
    event.preventDefault();
    const s = simRef.current;
    s.drawing = true;
    s.pointerId = event.pointerId;
    s.stroke = [point];
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    catch {
      // Synthetic events cannot be captured; the stroke still works while the pointer stays on the canvas.
    }
    requestFrame();
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const s = simRef.current;
    if (!s.drawing || event.pointerId !== s.pointerId)
      return;
    const batch = typeof event.nativeEvent.getCoalescedEvents === 'function'
      ? event.nativeEvent.getCoalescedEvents()
      : [];
    for (const sample of batch.length > 0 ? batch : [event.nativeEvent]) {
      const point = toStagePoint(sample);
      if (point)
        appendStrokePoint(point);
    }
    requestFrame();
  }

  function finishStroke(event: ReactPointerEvent<HTMLCanvasElement>, accept: boolean) {
    const s = simRef.current;
    if (!s.drawing || event.pointerId !== s.pointerId)
      return;
    s.drawing = false;
    s.pointerId = -1;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
    }
    catch {
      // Nothing to release.
    }
    const stroke = s.stroke;
    s.stroke = [];
    if (accept && stroke.length >= MIN_STROKE_POINTS && pathLength(stroke, true) >= MIN_STROKE_LENGTH)
      onStrokeRef.current(stroke);
    requestFrame();
  }

  function setPhase(next: number) {
    simRef.current.t = ((next % 1) + 1) % 1;
    if (scrubRef.current)
      scrubRef.current.value = String(Math.round(simRef.current.t * 1000));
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
      setPhase(simRef.current.t + (event.key === 'ArrowRight' ? step : -step));
    }
    else if (event.key === 'Home') {
      event.preventDefault();
      setPlayRequest(false);
      setPhase(0);
    }
  }

  return (
    <div className="fl-stage">
      <div ref={frameRef} className="fl-frame">
        <canvas
          ref={canvasRef}
          className="fl-canvas"
          role="img"
          tabIndex={0}
          aria-label={copy.stageAria}
          data-testid="fourier-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishStroke(event, true)}
          onPointerCancel={(event) => finishStroke(event, false)}
          onLostPointerCapture={(event) => finishStroke(event, false)}
          onKeyDown={handleKeyDown}
        />
        {showHint && (
          <span className="fl-hint" aria-hidden="true">{copy.drawHint}</span>
        )}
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
