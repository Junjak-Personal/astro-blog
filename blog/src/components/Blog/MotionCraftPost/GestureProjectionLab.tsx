import type { Point2D, SheetDetent, SnapTarget } from './physics';
import { Eye, EyeOff, Layers, Move, Send, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { tactileAudio } from './haptics';
import { LabFrame } from './LabFrame';
import { labButtonClass } from './labStyles';
import {
  hardClamp,
  isSpringSettled,
  projectDeceleration,
  projectPoint2D,
  rubberBandClamp,
  selectNearestSnapPoint,
  selectSheetDetent,
  stepSpring,
} from './physics';
import './motion-labs.css';

type GestureMode = 'pip' | 'sheet';
type CornerId = 'tl' | 'tr' | 'bl' | 'br';
type DetentId = 'expanded' | 'half' | 'collapsed';

interface VelocitySample {
  x: number;
  y: number;
  t: number;
}

const CARD_W = 88;
const CARD_H = 58;
const STAGE_H = 264;
const PAD = 14;
const DECEL_PIP = 0.996;
const DECEL_SHEET = 0.996;
const SPRING_CFG = { stiffness: 290, damping: 28, mass: 1 };

const SHEET_DETENTS: readonly SheetDetent<DetentId>[] = [
  { id: 'expanded', offset: 28 },
  { id: 'half', offset: 126 },
  { id: 'collapsed', offset: 210 },
];

export function GestureProjectionLab() {
  const [mode, setMode] = useState<GestureMode>('pip');
  const [showOverlay, setShowOverlay] = useState(true);
  const [useRubberBand, setUseRubberBand] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(520);

  // PIP state
  const [pipPos, setPipPos] = useState<Point2D>({ x: PAD, y: PAD });
  const [pipVel, setPipVel] = useState<Point2D>({ x: 0, y: 0 });
  const [pipCorner, setPipCorner] = useState<CornerId>('tl');
  const [pipDragging, setPipDragging] = useState(false);
  const [overshootPx, setOvershootPx] = useState(0);

  // Sheet state
  const [sheetY, setSheetY] = useState(126);
  const [sheetVel, setSheetVel] = useState(0);
  const [sheetDetent, setSheetDetent] = useState<DetentId>('half');
  const [sheetDragging, setSheetDragging] = useState(false);

  const pipSpringRef = useRef({
    x: { position: PAD, velocity: 0 },
    y: { position: PAD, velocity: 0 },
    targetX: PAD,
    targetY: PAD,
    active: false,
  });

  const sheetSpringRef = useRef({
    y: { position: 126, velocity: 0 },
    targetY: 126,
    active: false,
  });

  const dragMetaRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    samples: VelocitySample[];
  } | null>(null);

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  useEffect(() => {
    const el = stageRef.current;
    if (!el)
      return;
    const update = () => setStageWidth(Math.max(240, el.clientWidth));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const corners = useMemo<readonly SnapTarget<CornerId>[]>(() => {
    const right = Math.max(PAD, stageWidth - CARD_W - PAD);
    const bottom = STAGE_H - CARD_H - PAD;
    return [
      { id: 'tl', x: PAD, y: PAD },
      { id: 'tr', x: right, y: PAD },
      { id: 'bl', x: PAD, y: bottom },
      { id: 'br', x: right, y: bottom },
    ];
  }, [stageWidth]);

  // Keep docked PIP pinned cleanly on resize
  useEffect(() => {
    if (pipDragging)
      return;
    const target = corners.find((c) => c.id === pipCorner) ?? corners[0];
    pipSpringRef.current.targetX = target.x;
    pipSpringRef.current.targetY = target.y;
    if (!pipSpringRef.current.active) {
      pipSpringRef.current.x = { position: target.x, velocity: 0 };
      pipSpringRef.current.y = { position: target.y, velocity: 0 };
      setPipPos({ x: target.x, y: target.y });
    }
  }, [corners, pipCorner, pipDragging]);

  // Physics animation loop for PIP and Sheet
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.04);
      lastTs = now;

      if (pipSpringRef.current.active) {
        const s = pipSpringRef.current;
        s.x = stepSpring(s.x, s.targetX, SPRING_CFG, dt);
        s.y = stepSpring(s.y, s.targetY, SPRING_CFG, dt);
        setPipPos({ x: s.x.position, y: s.y.position });
        setPipVel({ x: s.x.velocity, y: s.y.velocity });

        if (isSpringSettled(s.x, s.targetX, 0.25, 2) && isSpringSettled(s.y, s.targetY, 0.25, 2)) {
          s.x = { position: s.targetX, velocity: 0 };
          s.y = { position: s.targetY, velocity: 0 };
          s.active = false;
          setPipPos({ x: s.targetX, y: s.targetY });
          setPipVel({ x: 0, y: 0 });
        }
      }

      if (sheetSpringRef.current.active) {
        const s = sheetSpringRef.current;
        s.y = stepSpring(s.y, s.targetY, SPRING_CFG, dt);
        setSheetY(s.y.position);
        setSheetVel(s.y.velocity);

        if (isSpringSettled(s.y, s.targetY, 0.25, 2)) {
          s.y = { position: s.targetY, velocity: 0 };
          s.active = false;
          setSheetY(s.targetY);
          setSheetVel(0);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const computeVelocity = (samples: VelocitySample[]): Point2D => {
    if (samples.length < 2)
      return { x: 0, y: 0 };
    const latest = samples[samples.length - 1];
    let anchor = samples[0];
    for (let i = samples.length - 2; i >= 0; i -= 1) {
      anchor = samples[i];
      if (latest.t - anchor.t >= 40)
        break;
    }
    const dtSec = Math.max((latest.t - anchor.t) / 1000, 0.012);
    return {
      x: Math.max(-2800, Math.min(2800, (latest.x - anchor.x) / dtSec)),
      y: Math.max(-2800, Math.min(2800, (latest.y - anchor.y) / dtSec)),
    };
  };

  // PIP pointer handlers
  const handlePipDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    catch {
      // Ignore synthetic/iOS capture errors
    }
    if (soundRef.current)
      tactileAudio.unlock();
    pipSpringRef.current.active = false;
    setPipDragging(true);
    setOvershootPx(0);
    dragMetaRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pipSpringRef.current.x.position,
      originY: pipSpringRef.current.y.position,
      samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
    };
  }, []);

  const handlePipMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId)
      return;

    const minX = PAD;
    const maxX = Math.max(PAD, stageWidth - CARD_W - PAD);
    const minY = PAD;
    const maxY = STAGE_H - CARD_H - PAD;

    const rawX = meta.originX + (e.clientX - meta.startClientX);
    const rawY = meta.originY + (e.clientY - meta.startClientY);

    const nextX = useRubberBand ? rubberBandClamp(rawX, minX, maxX, 72, 0.55) : hardClamp(rawX, minX, maxX);
    const nextY = useRubberBand ? rubberBandClamp(rawY, minY, maxY, 72, 0.55) : hardClamp(rawY, minY, maxY);

    const overX = rawX < minX ? minX - rawX : rawX > maxX ? rawX - maxX : 0;
    const overY = rawY < minY ? minY - rawY : rawY > maxY ? rawY - maxY : 0;
    setOvershootPx(Math.round(Math.hypot(overX, overY)));

    const now = performance.now();
    meta.samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (meta.samples.length > 8 && now - meta.samples[0].t > 90) {
      meta.samples.shift();
    }
    const vel = computeVelocity(meta.samples);

    pipSpringRef.current.x = { position: nextX, velocity: vel.x };
    pipSpringRef.current.y = { position: nextY, velocity: vel.y };
    setPipPos({ x: nextX, y: nextY });
    setPipVel(vel);
  }, [stageWidth, useRubberBand]);

  const handlePipUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId)
      return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    catch {
      // Ignore release race
    }
    dragMetaRef.current = null;
    setPipDragging(false);
    setOvershootPx(0);

    const vel = computeVelocity(meta.samples);
    const cur = { x: pipSpringRef.current.x.position, y: pipSpringRef.current.y.position };
    const projected = projectPoint2D(cur, vel, DECEL_PIP);
    const winner = selectNearestSnapPoint(projected, corners);

    setPipCorner(winner.id);
    pipSpringRef.current = {
      x: { position: cur.x, velocity: vel.x },
      y: { position: cur.y, velocity: vel.y },
      targetX: winner.x,
      targetY: winner.y,
      active: true,
    };
    tactileAudio.play('snap', soundRef.current);
  }, [corners]);

  const launchSyntheticFlick = useCallback(() => {
    if (mode === 'pip') {
      const cur = corners.find((c) => c.id === pipCorner) ?? corners[0];
      const vx = cur.x < stageWidth * 0.5 ? 920 : -920;
      const vy = cur.y < STAGE_H * 0.5 ? 640 : -640;
      const projected = projectPoint2D(cur, { x: vx, y: vy }, DECEL_PIP);
      const winner = selectNearestSnapPoint(projected, corners);
      setPipCorner(winner.id);
      pipSpringRef.current = {
        x: { position: cur.x, velocity: vx },
        y: { position: cur.y, velocity: vy },
        targetX: winner.x,
        targetY: winner.y,
        active: true,
      };
      tactileAudio.play('snap', soundRef.current);
      return;
    }

    const nextIdx = (SHEET_DETENTS.findIndex((d) => d.id === sheetDetent) + 1) % SHEET_DETENTS.length;
    const target = SHEET_DETENTS[nextIdx];
    const vy = target.offset < sheetSpringRef.current.y.position ? -820 : 820;
    setSheetDetent(target.id);
    sheetSpringRef.current = {
      y: { position: sheetSpringRef.current.y.position, velocity: vy },
      targetY: target.offset,
      active: true,
    };
    tactileAudio.play('snap', soundRef.current);
  }, [corners, mode, pipCorner, sheetDetent, stageWidth]);

  const dockPipTo = useCallback((id: CornerId) => {
    const target = corners.find((c) => c.id === id);
    if (!target)
      return;
    setPipCorner(id);
    pipSpringRef.current = {
      x: { ...pipSpringRef.current.x },
      y: { ...pipSpringRef.current.y },
      targetX: target.x,
      targetY: target.y,
      active: true,
    };
    tactileAudio.play('tick', soundRef.current);
  }, [corners]);

  // Sheet pointer handlers
  const handleSheetDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    catch {
      // Ignore synthetic/iOS capture errors
    }
    if (soundRef.current)
      tactileAudio.unlock();
    sheetSpringRef.current.active = false;
    setSheetDragging(true);
    setOvershootPx(0);
    dragMetaRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: 0,
      originY: sheetSpringRef.current.y.position,
      samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
    };
  }, []);

  const handleSheetMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId)
      return;

    const minY = SHEET_DETENTS[0].offset;
    const maxY = SHEET_DETENTS[SHEET_DETENTS.length - 1].offset;
    const rawY = meta.originY + (e.clientY - meta.startClientY);
    const nextY = useRubberBand ? rubberBandClamp(rawY, minY, maxY, 64, 0.55) : hardClamp(rawY, minY, maxY);

    const over = rawY < minY ? minY - rawY : rawY > maxY ? rawY - maxY : 0;
    setOvershootPx(Math.round(over));

    const now = performance.now();
    meta.samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (meta.samples.length > 8 && now - meta.samples[0].t > 90) {
      meta.samples.shift();
    }
    const vel = computeVelocity(meta.samples);
    sheetSpringRef.current.y = { position: nextY, velocity: vel.y };
    setSheetY(nextY);
    setSheetVel(vel.y);
  }, [useRubberBand]);

  const handleSheetUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId)
      return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    catch {
      // Ignore release race
    }
    dragMetaRef.current = null;
    setSheetDragging(false);
    setOvershootPx(0);

    const vel = computeVelocity(meta.samples);
    const curY = sheetSpringRef.current.y.position;
    const projectedY = projectDeceleration(curY, vel.y, DECEL_SHEET);
    const winner = selectSheetDetent(projectedY, SHEET_DETENTS);
    setSheetDetent(winner.id);
    sheetSpringRef.current = {
      y: { position: curY, velocity: vel.y },
      targetY: winner.offset,
      active: true,
    };
    tactileAudio.play('snap', soundRef.current);
  }, []);

  const snapSheetTo = useCallback((id: DetentId) => {
    const target = SHEET_DETENTS.find((d) => d.id === id);
    if (!target)
      return;
    setSheetDetent(id);
    sheetSpringRef.current = {
      y: { ...sheetSpringRef.current.y },
      targetY: target.offset,
      active: true,
    };
    tactileAudio.play('tick', soundRef.current);
  }, []);

  // Projected visualizations
  const projectedPip = useMemo(() => projectPoint2D(pipPos, pipVel, DECEL_PIP), [pipPos, pipVel]);
  const predictedCorner = useMemo(() => selectNearestSnapPoint(projectedPip, corners), [projectedPip, corners]);

  const projectedSheetY = useMemo(() => projectDeceleration(sheetY, sheetVel, DECEL_SHEET), [sheetY, sheetVel]);
  const predictedDetent = useMemo(() => selectSheetDetent(projectedSheetY, SHEET_DETENTS), [projectedSheetY]);

  const speed = mode === 'pip' ? Math.round(Math.hypot(pipVel.x, pipVel.y)) : Math.round(Math.abs(sheetVel));

  return (
    <LabFrame
      index="LAB 02"
      title="Velocity Projection & Rubber-Banding"
      testId="motion-lab-gesture"
      toolbar={(
        <>
          <div className="inline-flex rounded-md border border-border bg-background/80 p-0.5">
            <button
              type="button"
              data-testid="gesture-mode-pip"
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer',
                mode === 'pip' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setMode('pip')}
            >
              <Move className="size-3" />
              <span>PIP</span>
            </button>
            <button
              type="button"
              data-testid="gesture-mode-sheet"
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer',
                mode === 'sheet' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setMode('sheet')}
            >
              <Layers className="size-3" />
              <span>Sheet</span>
            </button>
          </div>
          <button
            type="button"
            data-testid="gesture-overlay-toggle"
            className={labButtonClass(showOverlay)}
            onClick={() => setShowOverlay((v) => !v)}
          >
            {showOverlay ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            <span>Projection</span>
          </button>
          <button
            type="button"
            data-testid="gesture-rubber-toggle"
            className={labButtonClass(useRubberBand)}
            onClick={() => setUseRubberBand((v) => !v)}
          >
            <span>{useRubberBand ? 'Rubber-Band' : 'Hard Clamp'}</span>
          </button>
          <button
            type="button"
            data-testid="gesture-flick-btn"
            className={labButtonClass(false)}
            onClick={launchSyntheticFlick}
          >
            <Send className="size-3" />
            <span>Flick</span>
          </button>
          <button
            type="button"
            aria-label={soundEnabled ? 'Mute tactile audio' : 'Enable tactile audio'}
            data-testid="gesture-sound-toggle"
            className={labButtonClass(soundEnabled)}
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next)
                tactileAudio.unlock();
              tactileAudio.play('tick', next);
            }}
          >
            {soundEnabled ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
          </button>
        </>
      )}
      footer={(
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              |v| =
              {' '}
              <strong className="text-foreground">{speed}</strong>
              {' '}
              px/s
            </span>
            <span>
              target =
              {' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {mode === 'pip' ? predictedCorner.id.toUpperCase() : predictedDetent.id}
              </strong>
            </span>
            <span>
              overshoot =
              {' '}
              <strong className="text-foreground">{overshootPx}</strong>
              px
            </span>
          </div>
          <div className="flex items-center gap-1">
            {mode === 'pip'
              ? corners.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => dockPipTo(c.id)}
                    className={cn(
                      'rounded border px-1.5 py-0.5 text-[10px] uppercase cursor-pointer',
                      pipCorner === c.id
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {c.id}
                  </button>
                ))
              : SHEET_DETENTS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => snapSheetTo(d.id)}
                    className={cn(
                      'rounded border px-1.5 py-0.5 text-[10px] cursor-pointer',
                      sheetDetent === d.id
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {d.id}
                  </button>
                ))}
          </div>
        </>
      )}
    >
      <div className="p-3">
        <div
          ref={stageRef}
          style={{ height: STAGE_H }}
          className="ml-grid-stage ml-no-callout relative w-full touch-pan-y overflow-hidden rounded-md border border-border bg-muted/20 select-none"
        >
          {mode === 'pip'
            ? (
                <>
                  {/* 4 corner snap target outlines */}
                  {corners.map((corner) => {
                    const isPredicted = predictedCorner.id === corner.id;
                    return (
                      <div
                        key={corner.id}
                        style={{ left: corner.x, top: corner.y, width: CARD_W, height: CARD_H }}
                        className={cn(
                          'pointer-events-none absolute flex items-center justify-center rounded-lg border border-dashed font-mono text-[10px] uppercase transition-colors',
                          showOverlay && isPredicted
                            ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'border-border/80 text-muted-foreground/60',
                        )}
                      >
                        {corner.id}
                      </div>
                    );
                  })}

                  {/* Projection debug SVG overlay */}
                  {showOverlay && (
                    <svg
                      data-testid="gesture-projection-svg"
                      className="pointer-events-none absolute inset-0 size-full"
                      viewBox={`0 0 ${stageWidth} ${STAGE_H}`}
                    >
                      {(() => {
                        const cx = pipPos.x + CARD_W / 2;
                        const cy = pipPos.y + CARD_H / 2;
                        const px = Math.min(Math.max(projectedPip.x + CARD_W / 2, 16), stageWidth - 16);
                        const py = Math.min(Math.max(projectedPip.y + CARD_H / 2, 16), STAGE_H - 16);
                        const vecX = cx + Math.max(-120, Math.min(120, pipVel.x * 0.12));
                        const vecY = cy + Math.max(-120, Math.min(120, pipVel.y * 0.12));
                        const hasMotion = Math.hypot(pipVel.x, pipVel.y) > (pipDragging ? 10 : 25);
                        return (
                          <>
                            {hasMotion && (
                              <>
                                <line
                                  x1={cx}
                                  y1={cy}
                                  x2={px}
                                  y2={py}
                                  stroke="currentColor"
                                  strokeWidth={1.25}
                                  strokeDasharray="4 4"
                                  className="text-emerald-500/75"
                                />
                                <rect
                                  x={px - CARD_W / 2}
                                  y={py - CARD_H / 2}
                                  width={CARD_W}
                                  height={CARD_H}
                                  rx={8}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={1.5}
                                  strokeDasharray="3 3"
                                  className="text-emerald-500"
                                />
                                <line
                                  x1={cx}
                                  y1={cy}
                                  x2={vecX}
                                  y2={vecY}
                                  stroke="currentColor"
                                  strokeWidth={2}
                                  className="text-amber-500"
                                />
                                <circle cx={vecX} cy={vecY} r={3} fill="currentColor" className="text-amber-500" />
                              </>
                            )}
                          </>
                        );
                      })()}
                    </svg>
                  )}

                  {/* Draggable PIP Card */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label="Draggable Picture-in-Picture card"
                    data-testid="gesture-pip-card"
                    onPointerDown={handlePipDown}
                    onPointerMove={handlePipMove}
                    onPointerUp={handlePipUp}
                    onPointerCancel={handlePipUp}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        launchSyntheticFlick();
                      }
                    }}
                    style={{
                      width: CARD_W,
                      height: CARD_H,
                      transform: `translate3d(${pipPos.x}px, ${pipPos.y}px, 0) scale(${pipDragging ? 1.04 : 1})`,
                    }}
                    className={cn(
                      'ml-no-callout absolute left-0 top-0 flex cursor-grab touch-none flex-col justify-between rounded-lg border bg-card/95 p-2 shadow-md active:cursor-grabbing',
                      pipDragging ? 'border-emerald-500 shadow-lg' : 'border-border',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      <span className="font-mono text-[9px] text-muted-foreground">PIP</span>
                    </div>
                    <div className="font-mono text-[10px] font-medium text-foreground">
                      Drag &amp; Flick
                    </div>
                  </div>
                </>
              )
            : (
                <>
                  {/* Bottom sheet detent guides */}
                  {SHEET_DETENTS.map((d) => {
                    const isWinner = predictedDetent.id === d.id;
                    return (
                      <div
                        key={d.id}
                        style={{ top: d.offset }}
                        className="pointer-events-none absolute inset-x-3 flex items-center gap-2"
                      >
                        <div
                          className={cn(
                            'h-px flex-1 border-t border-dashed',
                            showOverlay && isWinner ? 'border-emerald-500' : 'border-border',
                          )}
                        />
                        <span
                          className={cn(
                            'font-mono text-[10px] uppercase',
                            showOverlay && isWinner ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
                          )}
                        >
                          {d.id}
                        </span>
                      </div>
                    );
                  })}

                  {/* Projected landing marker */}
                  {showOverlay && Math.abs(sheetVel) > 20 && (
                    <div
                      style={{ top: Math.min(Math.max(projectedSheetY, 12), STAGE_H - 18) }}
                      className="pointer-events-none absolute inset-x-10 flex items-center justify-center border-t-2 border-dashed border-amber-500"
                    >
                      <span className="-mt-4 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-600 dark:text-amber-400">
                        {`y_proj ${Math.round(projectedSheetY)}px`}
                      </span>
                    </div>
                  )}

                  {/* Draggable Bottom Sheet */}
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label="Draggable bottom sheet"
                    aria-valuemin={SHEET_DETENTS[0].offset}
                    aria-valuemax={SHEET_DETENTS[SHEET_DETENTS.length - 1].offset}
                    aria-valuenow={Math.round(sheetY)}
                    data-testid="gesture-sheet-handle"
                    onPointerDown={handleSheetDown}
                    onPointerMove={handleSheetMove}
                    onPointerUp={handleSheetUp}
                    onPointerCancel={handleSheetUp}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp')
                        snapSheetTo(sheetDetent === 'collapsed' ? 'half' : 'expanded');
                      if (e.key === 'ArrowDown')
                        snapSheetTo(sheetDetent === 'expanded' ? 'half' : 'collapsed');
                    }}
                    style={{
                      transform: `translate3d(0, ${sheetY}px, 0)`,
                      height: STAGE_H + 80,
                    }}
                    className={cn(
                      'ml-no-callout absolute inset-x-4 top-0 cursor-grab touch-none rounded-t-xl border bg-card p-3 shadow-lg active:cursor-grabbing',
                      sheetDragging ? 'border-emerald-500' : 'border-border',
                    )}
                  >
                    <div className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-muted-foreground/35" />
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Detent Sheet</span>
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        {sheetDetent}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                      <div className="h-2.5 w-3/4 rounded bg-muted" />
                      <div className="h-2.5 w-1/2 rounded bg-muted/80" />
                      <div className="pt-2 font-mono text-[11px] text-muted-foreground/90">
                        위·아래로 빠르게 튕기거나 경계 밖으로 당겨 러버밴딩을 확인하세요.
                      </div>
                    </div>
                  </div>
                </>
              )}
        </div>
      </div>
    </LabFrame>
  );
}
