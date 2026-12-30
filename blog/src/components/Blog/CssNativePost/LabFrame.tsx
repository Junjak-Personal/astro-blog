import type { ChangeEvent, ReactNode } from 'react';
import type { LabLocale, OptionItem, SupportItem } from './types';
import { Check, Minus, Pencil, RotateCcw, X } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { parseDeclarations } from './declarations';
import { CSS_LABS_COPY } from './i18n';
import './css-native-post.css';

export interface ExtraCssConfig {
  /** Selector the extra declarations are applied to, shown as a caption. */
  target: string;
  value: string;
  onChange: (next: string) => void;
}

interface LabFrameProps {
  locale: LabLocale;
  /** Value of `data-lab`, which scopes every injected selector. */
  lab: string;
  badge: string;
  title: string;
  hint: string;
  testId: string;
  reducedMotion?: boolean;
  onReset: () => void;
  stage: ReactNode;
  controls: ReactNode;
  support: SupportItem[];
  /** The exact CSS that is injected and shown in the code panel. */
  css: string;
  extra?: ExtraCssConfig;
  stageClassName?: string;
}

export function LabFrame({
  locale,
  lab,
  badge,
  title,
  hint,
  testId,
  reducedMotion = false,
  onReset,
  stage,
  controls,
  support,
  css,
  extra,
  stageClassName,
}: LabFrameProps) {
  const copy = CSS_LABS_COPY[locale].common;

  return (
    <figure
      data-lab={lab}
      data-testid={testId}
      className="css-lab not-prose my-7 max-w-full overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-xs"
    >
      <style data-testid={`${testId}-style`} dangerouslySetInnerHTML={{ __html: css }} />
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
          <button
            type="button"
            onClick={onReset}
            data-testid={`${testId}-reset`}
            title={copy.reset}
            aria-label={copy.reset}
            className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7 sm:px-2"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.reset}</span>
          </button>
        </div>
      </figcaption>

      <div className={cn('css-lab-stage relative bg-muted/25', stageClassName)}>{stage}</div>

      <div className="border-t border-border bg-muted/20 px-3 py-3 sm:px-3.5">{controls}</div>

      <SupportRow items={support} testId={testId} />
      <CssPanel css={css} extra={extra} testId={testId} locale={locale} />
    </figure>
  );
}

function SupportRow({ items, testId }: { items: SupportItem[]; testId: string }) {
  return (
    <ul
      data-testid={`${testId}-support`}
      className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 border-t border-border px-3 py-2 sm:px-3.5"
    >
      {items.map((item) => {
        const state = item.supported === null ? 'pending' : item.supported ? 'yes' : 'no';
        const Icon = state === 'yes' ? Check : state === 'no' ? X : Minus;
        return (
          <li
            key={item.id}
            data-support={state}
            data-testid={`${testId}-support-${item.id}`}
            className="m-0 inline-flex items-center gap-1 p-0 font-mono text-[11px] text-muted-foreground"
          >
            <Icon
              aria-hidden="true"
              className={cn(
                'h-3 w-3 shrink-0',
                state === 'yes' && 'text-emerald-600 dark:text-emerald-400',
                state === 'no' && 'text-amber-600 dark:text-amber-400',
              )}
            />
            <span>{item.label}</span>
            <span className="sr-only">{state}</span>
          </li>
        );
      })}
    </ul>
  );
}

function CssPanel({
  css,
  extra,
  testId,
  locale,
}: {
  css: string;
  extra?: ExtraCssConfig;
  testId: string;
  locale: LabLocale;
}) {
  const copy = CSS_LABS_COPY[locale].common;
  const [editing, setEditing] = useState(false);
  const textareaId = useId();
  const parsed = extra && editing ? parseDeclarations(extra.value) : null;

  return (
    <div className="border-t border-border">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-3.5">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground">
          {copy.cssTitle}
        </span>
        {extra && (
          <button
            type="button"
            aria-pressed={editing}
            data-testid={`${testId}-css-edit`}
            onClick={() => setEditing((value) => !value)}
            className={cn(
              'inline-flex h-7 touch-manipulation items-center gap-1 rounded-md border border-border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              editing ? 'bg-background text-foreground' : 'bg-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            {copy.edit}
          </button>
        )}
      </div>
      {extra && editing && (
        <div className="flex flex-col gap-1 px-3 pb-2 sm:px-3.5">
          <label htmlFor={textareaId} className="font-mono text-[11px] text-muted-foreground">
            {copy.extraLabel}
            {' '}
            <span className="text-foreground">{extra.target}</span>
          </label>
          <textarea
            id={textareaId}
            data-testid={`${testId}-css-extra`}
            value={extra.value}
            rows={3}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder={copy.extraPlaceholder}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) => extra.onChange(event.target.value)}
            className="w-full resize-y rounded-md border border-border bg-background px-2 py-1.5 font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {parsed && (
            <p data-testid={`${testId}-css-stats`} className="m-0 text-[11px] text-muted-foreground">
              {copy.extraStats(parsed.accepted.length, parsed.rejected.length)}
              {parsed.rejected.length > 0 && (
                <span className="ml-1 font-mono text-amber-600 dark:text-amber-400">
                  {parsed.rejected.join(' / ')}
                </span>
              )}
            </p>
          )}
        </div>
      )}
      <pre
        data-testid={`${testId}-css`}
        tabIndex={0}
        className="css-lab-code m-0 max-h-56 overflow-auto border-t border-border bg-muted/30 px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-foreground sm:px-3.5"
      >
        <code>{css.trim()}</code>
      </pre>
    </div>
  );
}

interface LabSegmentedProps<T extends string> {
  label: string;
  options: Array<OptionItem<T> & { disabled?: boolean }>;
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
              disabled={option.disabled}
              data-testid={`${testIdPrefix}-${option.value}`}
              onClick={() => onChange(option.value)}
              className={cn(
                'min-h-8 touch-manipulation rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-7 sm:py-0',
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

export function LabSlider({ id, label, value, min, max, step, displayValue, testId, onChange }: LabSliderProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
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
        data-testid={testId}
        onChange={(event) => onChange(Number(event.target.value))}
        className="css-lab-range"
      />
    </div>
  );
}

interface LabToggleProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  testId: string;
  disabled?: boolean;
}

export function LabToggle({ label, checked, onChange, testId, disabled }: LabToggleProps) {
  return (
    <label
      className={cn(
        'inline-flex min-h-8 cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground sm:min-h-7',
        disabled && 'cursor-not-allowed opacity-40',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        data-testid={testId}
        onChange={(event) => onChange(event.target.checked)}
        className="css-lab-check"
      />
      <span className={cn(checked && !disabled && 'text-foreground')}>{label}</span>
    </label>
  );
}

/** Row of toggle buttons for a set of independent flags (aria-pressed). */
interface LabChipsProps<T extends string> {
  label: string;
  options: Array<OptionItem<T>>;
  selected: readonly T[];
  onToggle: (value: T) => void;
  testIdPrefix: string;
}

export function LabChips<T extends string>({ label, options, selected, onToggle, testIdPrefix }: LabChipsProps<T>) {
  return (
    <div className="flex max-w-full flex-wrap items-center gap-1.5">
      <span className="shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
      <div role="group" aria-label={label} className="flex max-w-full flex-wrap items-center gap-1">
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              data-testid={`${testIdPrefix}-${option.value.replace(/\s+/g, '-')}`}
              onClick={() => onToggle(option.value)}
              className={cn(
                'min-h-8 touch-manipulation rounded-md border px-2 py-1 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7 sm:py-0',
                active
                  ? 'border-emerald-600/50 bg-emerald-600/10 text-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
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

export function ControlGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">{children}</div>;
}
