import type { ReactNode } from 'react';
import type { LabLocale, OptionItem } from './types';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SIGNALS_LABS_COPY } from './i18n';
import './signals-post.css';

interface LabFrameProps {
  locale: LabLocale;
  badge: string;
  title: string;
  hint: string;
  testId: string;
  reducedMotion?: boolean;
  onReset: () => void;
  headerExtra?: ReactNode;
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
  onReset,
  headerExtra,
  stage,
  controls,
}: LabFrameProps) {
  const copy = SIGNALS_LABS_COPY[locale].common;

  return (
    <figure
      data-testid={testId}
      className="sg-lab not-prose my-7 max-w-full overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-xs"
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/35 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
            {badge}
          </span>
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="hidden text-xs text-muted-foreground md:inline">
            {reducedMotion ? copy.reducedMotionHint : hint}
          </span>
          {headerExtra}
          <button
            type="button"
            onClick={onReset}
            data-testid={`${testId}-reset`}
            title={copy.reset}
            aria-label={copy.reset}
            className="sg-ctl inline-flex touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.reset}</span>
          </button>
        </div>
      </figcaption>

      <div className="relative">{stage}</div>

      <div className="border-t border-border bg-muted/20 px-3 py-2.5">{controls}</div>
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

export function LabSegmented<T extends string>({ label, options, value, onChange, testIdPrefix }: LabSegmentedProps<T>) {
  return (
    <div className="flex max-w-full flex-wrap items-center gap-1.5">
      <span className="shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-md border border-border bg-muted/60 p-0.5"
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
                'sg-ctl-inner touch-manipulation rounded-[4px] px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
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

interface LabButtonProps {
  children: ReactNode;
  onClick: () => void;
  icon?: ReactNode;
  testId: string;
  variant?: 'primary' | 'default';
  disabled?: boolean;
  ariaLabel?: string;
}

export function LabButton({ children, onClick, icon, testId, variant = 'default', disabled = false, ariaLabel }: LabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      data-testid={testId}
      className={cn(
        'sg-ctl inline-flex touch-manipulation items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary'
          ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500'
          : 'border-border bg-background text-foreground hover:bg-accent',
      )}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

interface LabRangeProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display: string;
  onChange: (next: number) => void;
  testId: string;
}

export function LabRange({ id, label, value, min, max, step = 1, display, onChange, testId }: LabRangeProps) {
  return (
    <div className="flex min-w-[8.5rem] flex-1 flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-foreground">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testId}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
        className="sg-range"
      />
    </div>
  );
}
