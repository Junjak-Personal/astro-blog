import type { ReactNode } from 'react';
import type { LabLocale, OptionItem } from './types';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SHADER_LABS_COPY } from './i18n';
import './shader-3d-post.css';

interface LabFrameProps {
  locale: LabLocale;
  badge: string;
  title: string;
  hint: string;
  testId: string;
  reducedMotion?: boolean;
  webglFailed?: boolean;
  onReset: () => void;
  extraHeaderAction?: ReactNode;
  stage: ReactNode;
  controls: ReactNode;
}

export function LabFrame({
  locale,
  badge,
  title,
  hint,
  testId,
  reducedMotion = false,
  webglFailed = false,
  onReset,
  extraHeaderAction,
  stage,
  controls,
}: LabFrameProps) {
  const copy = SHADER_LABS_COPY[locale].common;

  return (
    <figure
      data-testid={testId}
      className="shader-lab not-prose my-7 overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-xs"
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/35 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
            {badge}
          </span>
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {reducedMotion ? copy.reducedMotionHint : hint}
          </span>
          {extraHeaderAction}
          <button
            type="button"
            onClick={onReset}
            data-testid={`${testId}-reset`}
            title={copy.reset}
            aria-label={copy.reset}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.reset}</span>
          </button>
        </div>
      </figcaption>

      <div className="shader-lab-stage bg-zinc-950">
        {webglFailed
          ? (
              <div
                role="status"
                data-testid={`${testId}-fallback`}
                className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-zinc-200"
              >
                <AlertTriangle className="h-6 w-6 text-amber-400" aria-hidden="true" />
                <p className="m-0 text-sm font-semibold">{copy.webglFallbackTitle}</p>
                <p className="m-0 max-w-md text-xs text-zinc-400">{copy.webglFallbackDesc}</p>
              </div>
            )
          : stage}
      </div>

      <div className="border-t border-border bg-muted/20 px-3.5 py-3">
        {controls}
      </div>
    </figure>
  );
}

interface LabSegmentedProps<T extends string> {
  label: string;
  options: OptionItem<T>[];
  value: T;
  onChange: (next: T) => void;
  testIdPrefix: string;
}

export function LabSegmented<T extends string>({
  label,
  options,
  value,
  onChange,
  testIdPrefix,
}: LabSegmentedProps<T>) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="inline-flex flex-wrap items-center rounded-md border border-border bg-muted/60 p-0.5"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              data-testid={`${testIdPrefix}-${option.value}`}
              onClick={() => onChange(option.value)}
              className={cn(
                'h-7 rounded-[4px] px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface LabSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  testId: string;
  onChange: (next: number) => void;
}

export function LabSlider({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  testId,
  onChange,
}: LabSliderProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="truncate text-xs font-medium text-muted-foreground">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-foreground">
          {displayValue}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testId}
        onChange={(event) => onChange(Number(event.target.value))}
        className="shader-lab-range"
      />
    </div>
  );
}
