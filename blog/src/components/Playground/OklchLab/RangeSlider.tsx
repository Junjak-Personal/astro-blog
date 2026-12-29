import type { CSSProperties } from 'react';
import { useId } from 'react';

type RangeSliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  valueLabel: string;
  trackBackground?: string;
  testId?: string;
  onChange: (value: number) => void;
};

type SliderStyle = CSSProperties & {
  '--attr-min': string;
  '--attr-max': string;
  '--control-value': string;
  '--slider-track-bg'?: string;
  '--slider-progress-bg'?: string;
};

export function RangeSlider({
  label,
  value,
  min,
  max,
  step,
  valueLabel,
  trackBackground,
  testId,
  onChange,
}: RangeSliderProps) {
  const id = useId();

  const style: SliderStyle = {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(value),
    ...(trackBackground
      ? {
          '--slider-track-bg': trackBackground,
          '--slider-progress-bg': 'transparent',
        }
      : {}),
  };

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-medium text-muted-foreground">
          {label}
        </label>
        <span className="font-mono text-[11px] tabular-nums text-foreground">
          {valueLabel}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueLabel}
        data-testid={testId}
        style={style}
        className="oklch-slider"
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
    </div>
  );
}
