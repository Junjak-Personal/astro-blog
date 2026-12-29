import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_STEP = 24;
const START_ANGLE = -135;
const TOTAL_SWEEP = 270;
const TICK_COUNT = MAX_STEP + 1;

type RotaryDialProps = {
  onDetent: (direction: 1 | -1, step: number) => void;
};

export function RotaryDial({ onDetent }: RotaryDialProps) {
  const [step, setStep] = useState(8);
  const stepRef = useRef(step);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const prevPointRef = useRef({ x: 0, y: 0 });
  const centerRef = useRef({ x: 0, y: 0 });
  const accumStepRef = useRef(8);

  stepRef.current = step;

  const commitStep = useCallback((nextRaw: number) => {
    const clamped = Math.max(0, Math.min(MAX_STEP, Math.round(nextRaw)));
    const prev = stepRef.current;
    if (clamped === prev)
      return;
    const direction: 1 | -1 = clamped > prev ? 1 : -1;
    stepRef.current = clamped;
    setStep(clamped);
    onDetent(direction, clamped);
  }, [onDetent]);

  useEffect(() => {
    const node = dialRef.current;
    if (!node)
      return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const delta = e.deltaY < 0 || e.deltaX > 0 ? 1 : -1;
      commitStep(stepRef.current + delta);
    }

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', handleWheel);
    };
  }, [commitStep]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0)
      return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    catch {
      // Synthetic pointer events may not support pointer capture
    }
    e.currentTarget.focus({ preventScroll: true });
    const rect = e.currentTarget.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    prevPointRef.current = { x: e.clientX, y: e.clientY };
    accumStepRef.current = stepRef.current;
    draggingRef.current = true;
    activePointerIdRef.current = e.pointerId;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current)
      return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current)
      return;

    const prev = prevPointRef.current;
    const cx = centerRef.current.x;
    const cy = centerRef.current.y;
    const prevDx = prev.x - cx;
    const prevDy = prev.y - cy;
    const currDx = e.clientX - cx;
    const currDy = e.clientY - cy;
    const prevR = Math.hypot(prevDx, prevDy);
    const currR = Math.hypot(currDx, currDy);

    let deltaSteps = 0;

    // Hybrid gesture: circular orbiting around the outer ring OR intuitive vertical drag
    if (prevR >= 22 && currR >= 22) {
      const prevAngle = Math.atan2(prevDy, prevDx);
      const currAngle = Math.atan2(currDy, currDx);
      let dAngle = currAngle - prevAngle;
      if (dAngle > Math.PI)
        dAngle -= Math.PI * 2;
      else if (dAngle < -Math.PI)
        dAngle += Math.PI * 2;

      const tangential = Math.abs(dAngle) * ((prevR + currR) * 0.5);
      const radial = Math.abs(currR - prevR);
      if (tangential > radial * 1.15 && tangential > 0.5) {
        const dAngleDeg = (dAngle * 180) / Math.PI;
        deltaSteps = (dAngleDeg / TOTAL_SWEEP) * MAX_STEP * 1.15;
      }
      else {
        const pxPerStep = e.pointerType === 'touch' ? 11 : 9;
        deltaSteps = (prev.y - e.clientY) / pxPerStep;
      }
    }
    else {
      const pxPerStep = e.pointerType === 'touch' ? 11 : 9;
      deltaSteps = (prev.y - e.clientY) / pxPerStep;
    }

    prevPointRef.current = { x: e.clientX, y: e.clientY };
    accumStepRef.current = Math.max(0, Math.min(MAX_STEP, accumStepRef.current + deltaSteps));
    commitStep(accumStepRef.current);
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current)
      return;
    draggingRef.current = false;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    catch {
      // Ignore release errors
    }
  }

  function handleLostPointerCapture() {
    draggingRef.current = false;
    activePointerIdRef.current = null;
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commitStep(stepRef.current + 1);
    }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitStep(stepRef.current - 1);
    }
    else if (e.key === 'PageUp') {
      e.preventDefault();
      commitStep(stepRef.current + 4);
    }
    else if (e.key === 'PageDown') {
      e.preventDefault();
      commitStep(stepRef.current - 4);
    }
    else if (e.key === 'Home') {
      e.preventDefault();
      commitStep(0);
    }
    else if (e.key === 'End') {
      e.preventDefault();
      commitStep(MAX_STEP);
    }
  }

  const angle = START_ANGLE + (step / MAX_STEP) * TOTAL_SWEEP;

  return (
    <div className="min-w-0 space-y-2 sm:min-w-[152px]">
      <div className="flex items-center justify-between gap-3 text-xs">
        <h2 className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Rotary Detent
        </h2>
        <span data-testid="rotary-value" className="whitespace-nowrap font-mono tabular-nums text-muted-foreground">
          {String(step).padStart(2, '0')}
          {' / '}
          {MAX_STEP}
        </span>
      </div>

      <div className="flex items-center justify-center py-1">
        <div
          ref={dialRef}
          data-testid="rotary-dial"
          role="slider"
          tabIndex={0}
          aria-label="Rotary detent dial"
          aria-valuemin={0}
          aria-valuemax={MAX_STEP}
          aria-valuenow={step}
          aria-valuetext={`Detent ${step} of ${MAX_STEP}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handleLostPointerCapture}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={handleKeyDown}
          style={{ touchAction: 'none' }}
          className="wal-dial relative flex size-[116px] cursor-ns-resize touch-none select-none items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-emerald-500 sm:size-[104px]"
        >
          {/* Detent scale ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 104 104"
            className="pointer-events-none absolute inset-0 size-full"
          >
            {Array.from({ length: TICK_COUNT }, (_, idx) => {
              const tickAngle = START_ANGLE + (idx / MAX_STEP) * TOTAL_SWEEP;
              const rad = ((tickAngle - 90) * Math.PI) / 180;
              const isMajor = idx % 6 === 0;
              const rOuter = 49;
              const rInner = isMajor ? 42 : 45;
              const x1 = 52 + Math.cos(rad) * rInner;
              const y1 = 52 + Math.sin(rad) * rInner;
              const x2 = 52 + Math.cos(rad) * rOuter;
              const y2 = 52 + Math.sin(rad) * rOuter;
              const isActive = idx <= step;
              return (
                <line
                  key={idx}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isActive ? 'var(--accent-color, #10b981)' : 'currentColor'}
                  strokeOpacity={isActive ? 1 : 0.25}
                  strokeWidth={isMajor ? 1.8 : 1.1}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {/* Hardware rotor */}
          <div
            className="wal-dial-rotor relative flex size-[68px] items-center justify-center rounded-full border border-border bg-card shadow-sm"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <div className="size-12 rounded-full border border-border/70 bg-muted/40" />
            <span
              aria-hidden="true"
              className="absolute top-2 h-3 w-1 rounded-full bg-emerald-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
