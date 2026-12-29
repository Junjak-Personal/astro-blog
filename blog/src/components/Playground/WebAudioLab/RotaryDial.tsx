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
  const [dragging, setDragging] = useState(false);
  const stepRef = useRef(step);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const dragOriginYRef = useRef(0);
  const dragOriginStepRef = useRef(8);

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
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    setDragging(true);
    dragOriginYRef.current = e.clientY;
    dragOriginStepRef.current = stepRef.current;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging)
      return;
    const dy = dragOriginYRef.current - e.clientY;
    const deltaSteps = Math.round(dy / 9);
    commitStep(dragOriginStepRef.current + deltaSteps);
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging)
      return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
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
    <div className="min-w-[152px] space-y-2">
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
          onKeyDown={handleKeyDown}
          style={{ touchAction: 'pan-x' }}
          className="relative flex size-[104px] cursor-ns-resize select-none items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-emerald-500"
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
