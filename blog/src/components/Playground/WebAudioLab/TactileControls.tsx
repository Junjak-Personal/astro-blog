import type React from 'react';
import { Check } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const SEGMENT_OPTIONS = ['1x', '2x', '4x', '8x'] as const;
const SNAP_MAX = 12;
const HOLD_DURATION_MS = 720;

type TactileControlsProps = {
  onToggle: (nextOn: boolean) => void;
  onSegment: (index: number, total: number, label: string) => void;
  onSnapTick: (normalizedPos: number, velocity: number) => void;
  onHoldStart: () => void;
  onHoldProgress: (progress: number) => void;
  onHoldEnd: (completed: boolean) => void;
};

export function TactileControls({
  onToggle,
  onSegment,
  onSnapTick,
  onHoldStart,
  onHoldProgress,
  onHoldEnd,
}: TactileControlsProps) {
  const switchId = useId();
  const snapId = useId();

  const [switchOn, setSwitchOn] = useState(true);
  const [segmentIdx, setSegmentIdx] = useState(1);
  const [snapValue, setSnapValue] = useState(6);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const lastSnapRef = useRef({ value: 6, time: 0 });
  const holdRafRef = useRef<number | null>(null);
  const holdStartedAtRef = useRef(0);
  const holdingRef = useRef(false);
  const confirmTimerRef = useRef<number | null>(null);

  const cancelHoldLoop = useCallback(() => {
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelHoldLoop();
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, [cancelHoldLoop]);

  function handleSwitchChange(e: React.ChangeEvent<HTMLInputElement>) {
    const next = e.target.checked;
    setSwitchOn(next);
    onToggle(next);
  }

  function handleSegmentSelect(index: number) {
    if (index === segmentIdx) {
      onSegment(index, SEGMENT_OPTIONS.length, SEGMENT_OPTIONS[index]);
      return;
    }
    setSegmentIdx(index);
    onSegment(index, SEGMENT_OPTIONS.length, SEGMENT_OPTIONS[index]);
  }

  function handleSnapChange(e: React.ChangeEvent<HTMLInputElement>) {
    const next = Number(e.target.value);
    const now = performance.now();
    const prev = lastSnapRef.current;
    const dt = Math.max(8, now - prev.time);
    const delta = Math.abs(next - prev.value);
    const velocity = delta > 0 ? (delta / dt) * 100 : 1;

    setSnapValue(next);
    if (next !== prev.value) {
      lastSnapRef.current = { value: next, time: now };
      onSnapTick(next / SNAP_MAX, velocity);
    }
  }

  const startHold = useCallback(() => {
    if (holdingRef.current)
      return;
    holdingRef.current = true;
    setHolding(true);
    setConfirmed(false);
    setHoldProgress(0);
    holdStartedAtRef.current = performance.now();
    onHoldStart();

    const stepLoop = () => {
      if (!holdingRef.current)
        return;
      const elapsed = performance.now() - holdStartedAtRef.current;
      const progress = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(progress);
      onHoldProgress(progress);

      if (progress >= 1) {
        holdingRef.current = false;
        setHolding(false);
        setConfirmed(true);
        cancelHoldLoop();
        onHoldEnd(true);
        if (confirmTimerRef.current !== null) {
          window.clearTimeout(confirmTimerRef.current);
        }
        confirmTimerRef.current = window.setTimeout(() => {
          setConfirmed(false);
          setHoldProgress(0);
        }, 1200);
        return;
      }

      holdRafRef.current = window.requestAnimationFrame(stepLoop);
    };

    holdRafRef.current = window.requestAnimationFrame(stepLoop);
  }, [cancelHoldLoop, onHoldEnd, onHoldProgress, onHoldStart]);

  const stopHoldEarly = useCallback(() => {
    if (!holdingRef.current)
      return;
    holdingRef.current = false;
    setHolding(false);
    setHoldProgress(0);
    cancelHoldLoop();
    onHoldEnd(false);
  }, [cancelHoldLoop, onHoldEnd]);

  const sliderVars = {
    '--attr-min': 0,
    '--attr-max': SNAP_MAX,
    '--control-value': snapValue,
  } as React.CSSProperties;

  return (
    <div className="divide-y divide-border">
      {/* Row 1: Toggle Switch + Segmented Control */}
      <div className="grid grid-cols-1 gap-3 pb-3 sm:grid-cols-2 sm:items-center">
        <div className="flex min-h-[40px] items-center justify-between gap-3 sm:min-h-0">
          <label
            htmlFor={switchId}
            className="cursor-pointer touch-manipulation py-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            Toggle
            {' '}
            <span className="ml-1 font-mono text-foreground">{switchOn ? 'ON' : 'OFF'}</span>
          </label>
          <input
            id={switchId}
            data-testid="tactile-switch"
            type="checkbox"
            role="switch"
            checked={switchOn}
            onChange={handleSwitchChange}
            className="wal-switch"
            {...({ switch: '' } as Record<string, string>)}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Segment
          </span>
          <div
            role="group"
            aria-label="Segmented pitch control"
            className="inline-flex min-h-[38px] rounded-md border border-border bg-muted/40 p-0.5 sm:h-8 sm:min-h-0"
          >
            {SEGMENT_OPTIONS.map((label, idx) => {
              const active = idx === segmentIdx;
              return (
                <button
                  key={label}
                  type="button"
                  data-testid={`segment-${label}`}
                  aria-pressed={active}
                  onClick={() => handleSegmentSelect(idx)}
                  className={cn(
                    'min-w-[38px] touch-manipulation rounded-[4px] px-2 font-mono text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-500 sm:min-w-[34px]',
                    active
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Snap Slider */}
      <div className="space-y-1.5 py-3">
        <div className="flex items-center justify-between text-xs">
          <label
            htmlFor={snapId}
            className="font-medium tracking-wide text-muted-foreground uppercase"
          >
            Snap Slider
          </label>
          <span data-testid="snap-slider-value" className="font-mono tabular-nums text-muted-foreground">
            {snapValue}
            {' / '}
            {SNAP_MAX}
          </span>
        </div>
        <input
          id={snapId}
          data-testid="snap-slider"
          type="range"
          min={0}
          max={SNAP_MAX}
          step={1}
          value={snapValue}
          aria-valuetext={`Step ${snapValue} of ${SNAP_MAX}`}
          onChange={handleSnapChange}
          style={sliderVars}
          className="wal-slider"
        />
        <div
          aria-hidden="true"
          className="flex items-center justify-between px-[6px]"
        >
          {Array.from({ length: SNAP_MAX + 1 }, (_, i) => (
            <span
              key={i}
              className={cn(
                'block w-px transition-colors',
                i % 3 === 0 ? 'h-2' : 'h-1',
                i <= snapValue ? 'bg-emerald-500' : 'bg-muted-foreground/30',
              )}
            />
          ))}
        </div>
      </div>

      {/* Row 3: Press & Hold Button */}
      <div className="flex items-center justify-between gap-3 pt-3">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Hold Action
        </span>
        <button
          type="button"
          data-testid="hold-button"
          aria-label={confirmed ? 'Hold action confirmed' : 'Press and hold to confirm'}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0)
              return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            catch {
              // Ignore synthetic pointer capture errors
            }
            startHold();
          }}
          onPointerUp={(e) => {
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }
            catch {
              // Ignore
            }
            stopHoldEarly();
          }}
          onPointerLeave={stopHoldEarly}
          onPointerCancel={stopHoldEarly}
          onLostPointerCapture={stopHoldEarly}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              startHold();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              stopHoldEarly();
            }
          }}
          className={cn(
            'wal-hold-btn relative inline-flex min-h-[44px] min-w-[156px] touch-none select-none items-center justify-center overflow-hidden rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-9 sm:min-h-0',
            confirmed
              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'border-border bg-card text-foreground hover:bg-muted/60',
          )}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 origin-left bg-emerald-500/20"
            style={{ transform: `scaleX(${confirmed ? 1 : holdProgress})` }}
          />
          <span className="relative z-10 inline-flex items-center gap-1.5 font-mono tabular-nums">
            {confirmed
              ? (
                  <>
                    <Check className="size-3.5" aria-hidden="true" />
                    Confirmed
                  </>
                )
              : holding
                ? `Holding ${Math.round(holdProgress * 100)}%`
                : 'Hold to confirm'}
          </span>
        </button>
      </div>
    </div>
  );
}
