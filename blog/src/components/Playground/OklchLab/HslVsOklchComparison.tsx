import { Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { generateHslVsOklchComparison } from './colorEngine';
import { RangeSlider } from './RangeSlider';

type HslVsOklchComparisonProps = {
  initialLightness?: number;
};

export function HslVsOklchComparison({ initialLightness = 0.65 }: HslVsOklchComparisonProps) {
  const [lightness, setLightness] = useState(initialLightness);
  const [grayscale, setGrayscale] = useState(false);

  const samples = useMemo(
    () => generateHslVsOklchComparison(lightness, 0.135, 0.8),
    [lightness],
  );

  const stats = useMemo(() => {
    const hslLs = samples.map((s) => s.hslOklabL);
    const oklchLs = samples.map((s) => s.oklchActualL);
    const hslMin = Math.min(...hslLs);
    const hslMax = Math.max(...hslLs);
    const oklchMin = Math.min(...oklchLs);
    const oklchMax = Math.max(...oklchLs);
    return {
      hslSpread: hslMax - hslMin,
      oklchSpread: oklchMax - oklchMin,
    };
  }, [samples]);

  return (
    <section
      aria-label="HSL vs OKLCH perceptual lightness comparison"
      data-testid="hsl-vs-oklch"
      className="flex flex-col gap-3 border-t border-border pt-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            HSL vs OKLCH 지각 밝기 비교
          </h2>
          <span className="text-xs text-muted-foreground">
            동일 명도에서 12색상 휘도 균일도 검증
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <div className="min-w-[140px] flex-1 sm:w-36 sm:flex-none">
            <RangeSlider
              label="기준 명도 L"
              value={lightness}
              min={0.35}
              max={0.82}
              step={0.01}
              valueLabel={`${Math.round(lightness * 100)}%`}
              testId="comparison-lightness-slider"
              onChange={setLightness}
            />
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={grayscale}
            data-testid="grayscale-toggle"
            onClick={() => setGrayscale((prev) => !prev)}
            className={cn(
              'inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8 sm:min-h-0 sm:px-2.5',
              grayscale
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-background text-foreground hover:bg-muted',
            )}
          >
            {grayscale
              ? <EyeOff className="size-3.5" aria-hidden="true" />
              : <Eye className="size-3.5" aria-hidden="true" />}
            <span>휘도 그레이스케일</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* HSL Strip */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-mono font-medium text-foreground">
              HSL (S 80%, L
              {' '}
              {Math.round(lightness * 100)}
              %)
            </span>
            <span
              data-testid="hsl-spread"
              className="font-mono text-[11px] tabular-nums text-muted-foreground"
            >
              실제 OKLab ΔL
              {' '}
              {(stats.hslSpread * 100).toFixed(1)}
              %
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
            {samples.map((sample) => {
              const fill = grayscale ? sample.hslGrayHex : sample.hslHex;
              const fg = sample.hslOklabL > 0.63 ? '#09090b' : '#ffffff';
              return (
                <div
                  key={`hsl-${sample.hue}`}
                  style={{ backgroundColor: fill, color: fg }}
                  title={`hsl(${sample.hue}, 80%, ${Math.round(lightness * 100)}%) → OKLab L ${(sample.hslOklabL * 100).toFixed(0)}%`}
                  className="oklch-lab-swatch flex h-12 flex-col items-center justify-between rounded border border-border/60 py-1 font-mono text-[10px] tabular-nums"
                >
                  <span>
                    {sample.hue}
                    °
                  </span>
                  <span className="opacity-90">
                    {Math.round(sample.hslOklabL * 100)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* OKLCH Strip */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-mono font-medium text-foreground">
              OKLCH (L
              {' '}
              {Math.round(lightness * 100)}
              %, C ≤ 0.135)
            </span>
            <span
              data-testid="oklch-spread"
              className="font-mono text-[11px] tabular-nums text-muted-foreground"
            >
              실제 OKLab ΔL
              {' '}
              {(stats.oklchSpread * 100).toFixed(1)}
              %
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
            {samples.map((sample) => {
              const fill = grayscale ? sample.oklchGrayHex : sample.oklchHex;
              const fg = sample.oklchActualL > 0.63 ? '#09090b' : '#ffffff';
              return (
                <div
                  key={`oklch-${sample.hue}`}
                  style={{ backgroundColor: fill, color: fg }}
                  title={`${sample.oklchCss} → OKLab L ${(sample.oklchActualL * 100).toFixed(0)}%`}
                  className="oklch-lab-swatch flex h-12 flex-col items-center justify-between rounded border border-border/60 py-1 font-mono text-[10px] tabular-nums"
                >
                  <span>
                    {sample.hue}
                    °
                  </span>
                  <span className="opacity-90">
                    {Math.round(sample.oklchActualL * 100)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
