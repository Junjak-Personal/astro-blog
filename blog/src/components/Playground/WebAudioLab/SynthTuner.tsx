import type React from 'react';
import type { FilterKind, OscWaveform, PresetId, SynthParams } from './types';
import { Check, Code2, Copy, Play, RotateCcw } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { PARAM_SPECS, SYNTH_PRESETS } from './presets';
import { generateWebAudioSnippet } from './snippetGenerator';

const WAVEFORMS: readonly { id: OscWaveform; label: string }[] = [
  { id: 'sine', label: 'Sine' },
  { id: 'triangle', label: 'Tri' },
  { id: 'square', label: 'Sqr' },
];

const FILTERS: readonly { id: FilterKind; label: string }[] = [
  { id: 'bandpass', label: 'BP' },
  { id: 'lowpass', label: 'LP' },
  { id: 'highpass', label: 'HP' },
];

type SynthTunerProps = {
  activePreset: PresetId;
  params: SynthParams;
  onSelectPreset: (id: PresetId) => void;
  onChangeParam: <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => void;
  onReset: () => void;
  onAudition: () => void;
};

export function SynthTuner({
  activePreset,
  params,
  onSelectPreset,
  onChangeParam,
  onReset,
  onAudition,
}: SynthTunerProps) {
  const baseId = useId();
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const lastAuditionRef = useRef(0);

  const snippet = useMemo(() => generateWebAudioSnippet(params), [params]);

  function handleSliderChange(key: keyof SynthParams, value: number) {
    onChangeParam(key, value as SynthParams[typeof key]);
    const now = performance.now();
    if (now - lastAuditionRef.current > 130) {
      lastAuditionRef.current = now;
      onAudition();
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
    }
    catch {
      // Fallback for restricted clipboard environments
      const textarea = document.createElement('textarea');
      textarea.value = snippet;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
    }
    window.setTimeout(setCopied, 1600, false);
  }

  return (
    <div className="space-y-3">
      {/* Presets */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Presets
        </span>
        <div
          role="group"
          aria-label="Synth sound presets"
          className="flex flex-wrap gap-1.5"
        >
          {SYNTH_PRESETS.map((preset) => {
            const isActive = preset.id === activePreset;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`preset-${preset.id}`}
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset.id)}
                className={cn(
                  'min-h-[36px] touch-manipulation rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-500 sm:h-7 sm:min-h-0 sm:px-2',
                  isActive
                    ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Waveform & Filter Type */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Osc</span>
          <div
            role="group"
            aria-label="Oscillator waveform"
            className="inline-flex min-h-[36px] rounded-md border border-border bg-muted/40 p-0.5 sm:h-7 sm:min-h-0"
          >
            {WAVEFORMS.map((wf) => (
              <button
                key={wf.id}
                type="button"
                data-testid={`wave-${wf.id}`}
                aria-pressed={params.waveform === wf.id}
                onClick={() => {
                  onChangeParam('waveform', wf.id);
                  onAudition();
                }}
                className={cn(
                  'min-w-[38px] touch-manipulation rounded-[4px] px-2 font-mono text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-500 sm:min-w-0',
                  params.waveform === wf.id
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {wf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Filter</span>
          <div
            role="group"
            aria-label="Biquad filter mode"
            className="inline-flex min-h-[36px] rounded-md border border-border bg-muted/40 p-0.5 sm:h-7 sm:min-h-0"
          >
            {FILTERS.map((fl) => (
              <button
                key={fl.id}
                type="button"
                data-testid={`filter-${fl.id}`}
                aria-pressed={params.filterType === fl.id}
                onClick={() => {
                  onChangeParam('filterType', fl.id);
                  onAudition();
                }}
                className={cn(
                  'min-w-[38px] touch-manipulation rounded-[4px] px-2 font-mono text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-500 sm:min-w-0',
                  params.filterType === fl.id
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {fl.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 6 Synth Parameter Sliders */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {PARAM_SPECS.map((spec) => {
          const inputId = `${baseId}-${spec.key}`;
          const value = params[spec.key];
          const formatted = spec.format(value);
          const sliderVars = {
            '--attr-min': spec.min,
            '--attr-max': spec.max,
            '--control-value': value,
          } as React.CSSProperties;

          return (
            <div key={spec.key} className="min-w-0">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={inputId} className="text-muted-foreground">
                  {spec.label}
                </label>
                <span
                  data-testid={`param-value-${spec.key}`}
                  className="font-mono tabular-nums text-foreground"
                >
                  {formatted}
                </span>
              </div>
              <input
                id={inputId}
                data-testid={`param-${spec.key}`}
                type="range"
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={value}
                aria-valuetext={formatted}
                onChange={(e) => handleSliderChange(spec.key, Number(e.target.value))}
                style={sliderVars}
                className="wal-slider"
              />
            </div>
          );
        })}
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="audition-btn"
            onClick={onAudition}
            className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-8 sm:min-h-0 sm:px-2.5"
          >
            <Play className="size-3.5" aria-hidden="true" />
            Test
          </button>
          <button
            type="button"
            data-testid="reset-btn"
            onClick={onReset}
            className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-8 sm:min-h-0 sm:px-2.5"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="toggle-code-btn"
            aria-expanded={showCode}
            onClick={() => setShowCode((v) => !v)}
            className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-8 sm:min-h-0 sm:px-2.5"
          >
            <Code2 className="size-3.5" aria-hidden="true" />
            TS
          </button>
          <button
            type="button"
            data-testid="copy-snippet-btn"
            onClick={() => void handleCopy()}
            className={cn(
              'inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-8 sm:min-h-0 sm:px-2.5',
              copied
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-border bg-primary text-primary-foreground hover:bg-primary/90',
            )}
          >
            {copied
              ? <Check className="size-3.5" aria-hidden="true" />
              : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy snippet'}
          </button>
        </div>
      </div>

      {showCode && (
        <pre
          data-testid="snippet-preview"
          className="max-h-56 max-w-full overflow-x-auto overflow-y-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-foreground"
        >
          <code>{snippet}</code>
        </pre>
      )}
    </div>
  );
}
