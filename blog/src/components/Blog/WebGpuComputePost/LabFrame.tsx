import type { CSSProperties, ReactNode } from 'react';
import type { ComputeBackend, LabLocale, OptionItem } from './types';
import { ChevronDown, ChevronUp, Code2, Cpu, RotateCcw, Zap } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { useIsHydrated } from './hooks';
import { WEBGPU_LABS_COPY } from './i18n';
import './webgpu-compute-post.css';

interface LabFrameProps {
  locale: LabLocale;
  badge: string;
  title: string;
  hint: string;
  testId: string;
  reducedMotion?: boolean;
  backend: ComputeBackend;
  webgpuSupported: boolean;
  onToggleBackend?: () => void;
  metricText?: string;
  wgslCode: string;
  wgslLabel?: string;
  onReset: () => void;
  stageClassName?: string;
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
  backend,
  webgpuSupported,
  onToggleBackend,
  metricText,
  wgslCode,
  wgslLabel,
  onReset,
  stageClassName,
  stage,
  controls,
}: LabFrameProps) {
  const copy = WEBGPU_LABS_COPY[locale].common;
  const hydrated = useIsHydrated();
  const [wgslOpen, setWgslOpen] = useState(false);
  const wgslPanelId = useId();
  const isWebGpu = backend === 'webgpu';

  return (
    <figure
      data-testid={testId}
      data-hydrated={hydrated ? 'true' : 'false'}
      className="wgpu-lab not-prose my-7 max-w-full overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
    >
      <figcaption className="flex flex-col gap-1.5 border-b border-border bg-muted/35 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:flex-1">
          <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
            {badge}
          </span>
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-1.5 sm:justify-end">
          {metricText && (
            <span
              data-testid={`${testId}-metric`}
              className="font-mono text-[11px] tabular-nums text-muted-foreground"
            >
              {metricText}
            </span>
          )}
          <div className="flex items-center gap-1.5">
            {webgpuSupported && onToggleBackend
              ? (
                  <button
                    type="button"
                    onClick={onToggleBackend}
                    data-testid={`${testId}-backend`}
                    aria-label={copy.backendToggleLabel}
                    title={copy.backendToggleLabel}
                    className={cn(
                      'inline-flex h-7 touch-manipulation items-center gap-1 rounded-md border px-2 font-mono text-[11px] font-medium transition-colors',
                      isWebGpu
                        ? 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {isWebGpu
                      ? <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                      : <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    <span>{isWebGpu ? copy.backendWebGpu : copy.backendCpu}</span>
                  </button>
                )
              : (
                  <span
                    data-testid={`${testId}-backend`}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 font-mono text-[11px] font-medium text-muted-foreground"
                  >
                    <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{copy.backendCpu}</span>
                  </span>
                )}
            <button
              type="button"
              onClick={onReset}
              data-testid={`${testId}-reset`}
              title={copy.reset}
              aria-label={copy.reset}
              className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7 sm:px-2"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.reset}</span>
            </button>
          </div>
        </div>
      </figcaption>

      <div className={cn('wgpu-lab-stage bg-zinc-950', stageClassName)}>
        {stage}
      </div>

      <div className="border-t border-border bg-muted/20 px-3 py-3 sm:px-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{reducedMotion ? copy.reducedMotionHint : hint}</span>
        </div>
        {controls}
      </div>

      <div className="border-t border-border">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-3.5">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground">
            <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{wgslLabel ?? copy.wgslTitle}</span>
          </span>
          <button
            type="button"
            aria-expanded={wgslOpen}
            aria-controls={wgslPanelId}
            data-testid={`${testId}-wgsl-toggle`}
            onClick={() => setWgslOpen((prev) => !prev)}
            className="inline-flex h-7 shrink-0 touch-manipulation items-center gap-1 whitespace-nowrap rounded-md border border-border bg-background px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{wgslOpen ? copy.wgslHide : copy.wgslShow}</span>
            {wgslOpen
              ? <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              : <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          </button>
        </div>
        {wgslOpen && (
          <pre
            id={wgslPanelId}
            data-testid={`${testId}-wgsl-code`}
            tabIndex={0}
            className="wgpu-lab-code m-0 max-h-64 overflow-auto border-t border-border bg-muted/30 px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-foreground sm:px-3.5"
          >
            <code>{wgslCode.trim()}</code>
          </pre>
        )}
      </div>
    </figure>
  );
}

interface LabSegmentedProps<T extends string> {
  label: string;
  options: Array<OptionItem<T>>;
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
                'min-h-8 touch-manipulation rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-7 sm:py-0',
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
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const sliderStyle = { '--slider-progress': `${Math.max(0, Math.min(100, pct))}%` } as CSSProperties;

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex items-center justify-between gap-2">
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
        style={sliderStyle}
        onChange={(event) => onChange(Number(event.target.value))}
        className="wgpu-lab-range"
      />
    </div>
  );
}

export function ControlGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">{children}</div>;
}
