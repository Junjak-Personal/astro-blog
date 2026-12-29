import type { CSSProperties } from 'react';
import type { ScaleStep, ScaleSwatch } from './colorEngine';
import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { copyToClipboard, makeDistinctAnnouncement } from './copyUtils';

type PaletteScaleProps = {
  swatches: ScaleSwatch[];
  selectedStep: ScaleStep;
  onSelectStep: (step: ScaleStep) => void;
};

type SwatchStyle = CSSProperties & {
  '--swatch-bg': string;
  '--swatch-fg-fallback': string;
};

function formatLc(lc: number): string {
  const rounded = Math.round(lc);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function PaletteScale({
  swatches,
  selectedStep,
  onSelectStep,
}: PaletteScaleProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null)
        window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy(key: string, value: string, label: string) {
    if (timerRef.current !== null)
      window.clearTimeout(timerRef.current);

    const ok = await copyToClipboard(value);
    setCopiedKey(ok ? key : null);
    setLiveStatus(makeDistinctAnnouncement(ok ? `${label} 복사됨` : '복사 실패'));

    timerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
      setLiveStatus('');
    }, 1800);
  }

  return (
    <section aria-label="50 to 950 color scale" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            50–950 스케일
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            W = #fff · B = #000 · Lc = APCA
          </span>
        </div>
        <span
          role="status"
          aria-live="polite"
          data-visible={Boolean(liveStatus)}
          data-testid="scale-copy-status"
          className="oklch-copy-status font-mono text-[11px] text-foreground"
        >
          {liveStatus}
        </span>
      </div>

      <div
        data-testid="palette-scale-grid"
        className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-11"
      >
        {swatches.map((swatch) => {
          const isSelected = swatch.step === selectedStep;
          const hexKey = `hex-${swatch.step}`;
          const oklchKey = `oklch-${swatch.step}`;
          const style: SwatchStyle = {
            '--swatch-bg': swatch.hex,
            '--swatch-fg-fallback': swatch.autoForeground,
          };

          return (
            <div
              key={swatch.step}
              data-testid={`swatch-${swatch.step}`}
              className={cn(
                'flex flex-col overflow-hidden rounded-md border bg-card transition-colors',
                isSelected ? 'border-foreground ring-1 ring-foreground/40' : 'border-border',
              )}
            >
              {/* Color chip with CSS contrast-color() progressive enhancement */}
              <button
                type="button"
                onClick={() => onSelectStep(swatch.step)}
                style={style}
                aria-pressed={isSelected}
                aria-label={`Select step ${swatch.step}, ${swatch.hex}, auto foreground ${swatch.autoForeground}`}
                className="oklch-lab-swatch oklch-auto-fg flex h-16 touch-manipulation flex-col justify-between p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[11px] font-semibold">
                  <span>{swatch.step}</span>
                  {swatch.isAnchor && (
                    <span
                      title="기준 색상 스텝"
                      className="inline-block size-1.5 rounded-full bg-current"
                      aria-label="anchor"
                    />
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-semibold leading-none">Aa</span>
                  <span className="font-mono text-[10px] leading-none opacity-85">
                    {swatch.autoForeground === '#ffffff' ? '#fff' : '#000'}
                  </span>
                </div>
              </button>

              {/* Compact copy actions & monochrome WCAG/APCA metrics */}
              <div className="flex flex-col gap-1 p-1.5 text-[10px]">
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(hexKey, swatch.hex, `${swatch.step} HEX`)}
                    aria-label={`Copy step ${swatch.step} HEX ${swatch.hex}`}
                    data-testid={`copy-hex-${swatch.step}`}
                    className="inline-flex min-h-[36px] min-w-0 flex-1 touch-manipulation items-center justify-between gap-1 rounded px-1.5 font-mono text-[11px] text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:min-h-6 sm:px-1 sm:text-[10px]"
                  >
                    <span className="truncate">{swatch.hex}</span>
                    {copiedKey === hexKey
                      ? <Check className="size-3 shrink-0" aria-hidden="true" />
                      : <Copy className="size-3 shrink-0 opacity-60 sm:size-2.5" aria-hidden="true" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(oklchKey, swatch.cssOklch, `${swatch.step} OKLCH`)}
                  aria-label={`Copy step ${swatch.step} OKLCH ${swatch.cssOklch}`}
                  data-testid={`copy-oklch-${swatch.step}`}
                  className="inline-flex min-h-[36px] w-full touch-manipulation items-center justify-between gap-1 rounded px-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:min-h-6 sm:px-1 sm:text-[10px]"
                >
                  <span className="truncate">
                    L
                    {Math.round(swatch.oklch.l * 100)}
                    {' '}
                    C
                    {swatch.oklch.c.toFixed(2)}
                  </span>
                  {copiedKey === oklchKey
                    ? <Check className="size-3 shrink-0 text-foreground" aria-hidden="true" />
                    : <Copy className="size-3 shrink-0 opacity-50 sm:size-2.5" aria-hidden="true" />}
                </button>

                <div className="mt-0.5 flex flex-col gap-0.5 border-t border-border pt-1 font-mono text-[10px] tabular-nums text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span title="WCAG & APCA against White (#ffffff)">W</span>
                    <span className="text-foreground">
                      {swatch.onWhite.wcag.toFixed(1)}
                      <span className="mx-0.5 text-muted-foreground">/</span>
                      {formatLc(swatch.onWhite.apca)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span title="WCAG & APCA against Black (#000000)">B</span>
                    <span className="text-foreground">
                      {swatch.onBlack.wcag.toFixed(1)}
                      <span className="mx-0.5 text-muted-foreground">/</span>
                      {formatLc(swatch.onBlack.apca)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
