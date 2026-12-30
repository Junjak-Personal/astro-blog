import type { KeyboardEvent, ReactNode } from 'react';
import type { LabLocale, OptionItem } from './types';
import { RotateCcw } from 'lucide-react';
import { useRef, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import { CRDT_LABS_COPY } from './i18n';
import './local-first-crdt-post.css';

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
  containerRef?: React.RefObject<HTMLElement | null>;
}

function subscribeHydration() {
  return () => {};
}
function getHydratedClient() {
  return true;
}
function getHydratedServer() {
  return false;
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
  containerRef,
}: LabFrameProps) {
  const copy = CRDT_LABS_COPY[locale].common;
  const hydrated = useSyncExternalStore(subscribeHydration, getHydratedClient, getHydratedServer);

  return (
    <figure
      ref={containerRef}
      data-testid={testId}
      data-hydrated={hydrated ? 'true' : 'false'}
      className="crdt-lab not-prose my-7 max-w-full overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/35 px-3 py-2 sm:px-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
            {badge}
          </span>
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="hidden text-xs text-muted-foreground md:inline">
            {reducedMotion ? copy.reducedMotionHint : hint}
          </span>
          {headerExtra}
          <button
            type="button"
            onClick={onReset}
            data-testid={`${testId}-reset`}
            aria-label={copy.reset}
            className="crdt-ctl inline-flex touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.reset}</span>
          </button>
        </div>
      </figcaption>

      <div className="relative bg-background/40 p-3 sm:p-4">{stage}</div>

      <div className="border-t border-border bg-muted/20 px-3 py-2.5 sm:px-3.5">{controls}</div>
    </figure>
  );
}

interface LabTabsProps<T extends string> {
  label: string;
  options: readonly OptionItem<T>[];
  value: T;
  onChange: (next: T) => void;
  testIdPrefix: string;
  idPrefix: string;
}

/** Accessible single-row WAI-ARIA tablist with Left/Right/Home/End keyboard navigation. */
export function LabTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  testIdPrefix,
  idPrefix,
}: LabTabsProps<T>) {
  const tabListRef = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === 'ArrowRight')
      nextIndex = (index + 1) % options.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + options.length) % options.length;
    else if (event.key === 'Home')
      nextIndex = 0;
    else if (event.key === 'End')
      nextIndex = options.length - 1;
    else
      return;

    event.preventDefault();
    const target = options[nextIndex];
    onChange(target.value);
    const btn = tabListRef.current[nextIndex];
    btn?.focus();
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className="crdt-tablist gap-1 border-b border-border"
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              tabListRef.current[index] = el;
            }}
            id={`${idPrefix}-tab-${option.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            data-testid={`${testIdPrefix}-${option.value}`}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'crdt-tab crdt-ctl px-3 py-1.5 text-xs font-medium transition-colors',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface LabSegmentedProps<T extends string> {
  label: string;
  options: readonly OptionItem<T>[];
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
                'crdt-ctl-sm rounded-[4px] px-2.5 text-xs font-medium transition-colors',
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

interface LabButtonProps {
  children: ReactNode;
  onClick: () => void;
  icon?: ReactNode;
  testId: string;
  variant?: 'primary' | 'default';
  disabled?: boolean;
  ariaLabel?: string;
}

export function LabButton({
  children,
  onClick,
  icon,
  testId,
  variant = 'default',
  disabled = false,
  ariaLabel,
}: LabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      data-testid={testId}
      className={cn(
        'crdt-ctl inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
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
    <div className="flex min-w-[9rem] flex-1 flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="truncate text-xs font-medium text-muted-foreground">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-foreground">{displayValue}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={displayValue}
        data-testid={testId}
        onChange={(event) => onChange(Number(event.target.value))}
        className="crdt-range"
      />
    </div>
  );
}
