import type { OklchColor, ScaleOptions, ScaleStep } from './colorEngine';
import { RotateCcw } from 'lucide-react';
import { useCallback, useId, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  clamp,
  clipOklchToGamut,
  formatOklchCss,
  generateColorScale,
  getGamutStatus,
  hexToOklch,
  maxChromaInGamut,
  oklchToHex,
  sanitizeTokenName,
} from './colorEngine';
import { CANVAS_MAX_CHROMA, GamutCanvas } from './GamutCanvas';
import { HslVsOklchComparison } from './HslVsOklchComparison';
import { PaletteScale } from './PaletteScale';
import { RangeSlider } from './RangeSlider';
import { SpecimenPreview } from './SpecimenPreview';
import { TokenExporter } from './TokenExporter';
import './OklchLab.css';

type SeedPreset = {
  id: string;
  label: string;
  hex: string;
  token: string;
};

const SEED_PRESETS: readonly SeedPreset[] = [
  { id: 'emerald', label: 'Emerald', hex: '#10b981', token: 'emerald' },
  { id: 'cobalt', label: 'Cobalt', hex: '#2563eb', token: 'cobalt' },
  { id: 'amber', label: 'Amber', hex: '#d97706', token: 'amber' },
  { id: 'crimson', label: 'Crimson', hex: '#e11d48', token: 'crimson' },
  { id: 'violet', label: 'Violet', hex: '#7c3aed', token: 'violet' },
  { id: 'slate', label: 'Slate', hex: '#475569', token: 'slate' },
] as const;

const DEFAULT_COLOR: OklchColor = hexToOklch('#10b981') ?? { l: 0.696, c: 0.149, h: 162.5 };
const DEFAULT_OPTIONS: ScaleOptions = {
  chromaCurve: 0.45,
  lightHueShift: -6,
  darkHueShift: 8,
};

const HUE_GRADIENT = 'linear-gradient(to right, oklch(68% 0.15 0), oklch(68% 0.15 60), oklch(68% 0.15 120), oklch(68% 0.15 180), oklch(68% 0.15 240), oklch(68% 0.15 300), oklch(68% 0.15 360))';

function formatLcSigned(lc: number): string {
  const rounded = Math.round(lc);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function OklchLab() {
  const [color, setColor] = useState<OklchColor>(DEFAULT_COLOR);
  const [hexDraft, setHexDraft] = useState<string>(() => oklchToHex(DEFAULT_COLOR));
  const [options, setOptions] = useState<ScaleOptions>(DEFAULT_OPTIONS);
  const [tokenName, setTokenName] = useState<string>('emerald');
  const [selectedStep, setSelectedStep] = useState<ScaleStep>(400);

  const hexInputId = useId();

  const gamutStatus = useMemo(() => getGamutStatus(color), [color]);
  const srgbClipped = useMemo(() => clipOklchToGamut(color, 'srgb'), [color]);
  const activeHex = useMemo(() => oklchToHex(color), [color]);
  const srgbMaxChroma = useMemo(() => maxChromaInGamut(color.l, color.h, 'srgb'), [color.l, color.h]);
  const p3MaxChroma = useMemo(() => maxChromaInGamut(color.l, color.h, 'p3'), [color.l, color.h]);

  const swatches = useMemo(
    () => generateColorScale(color, options),
    [color, options],
  );

  const selectedSwatch = useMemo(
    () => swatches.find((s) => s.step === selectedStep) ?? swatches[5],
    [swatches, selectedStep],
  );

  const sanitizedName = useMemo(() => sanitizeTokenName(tokenName), [tokenName]);

  const applyColor = useCallback((next: OklchColor) => {
    const normalized: OklchColor = {
      l: clamp(next.l, 0.08, 0.96),
      c: clamp(next.c, 0, CANVAS_MAX_CHROMA),
      h: ((next.h % 360) + 360) % 360,
    };
    setColor(normalized);
    setHexDraft(oklchToHex(normalized));
  }, []);

  const handleCanvasPick = useCallback((nextL: number, nextC: number) => {
    setColor((prev) => {
      const next = { l: nextL, c: nextC, h: prev.h };
      setHexDraft(oklchToHex(next));
      return next;
    });
  }, []);

  function handlePresetSelect(preset: SeedPreset) {
    const parsed = hexToOklch(preset.hex);
    if (!parsed)
      return;
    setColor(parsed);
    setHexDraft(preset.hex);
    setTokenName(preset.token);
  }

  function handleHexChange(raw: string) {
    setHexDraft(raw);
    const parsed = hexToOklch(raw);
    if (parsed)
      setColor(parsed);
  }

  function handleReset() {
    setColor(DEFAULT_COLOR);
    setHexDraft(oklchToHex(DEFAULT_COLOR));
    setOptions(DEFAULT_OPTIONS);
    setTokenName('emerald');
    setSelectedStep(400);
  }

  const gamutLabel = gamutStatus === 'srgb'
    ? 'sRGB'
    : gamutStatus === 'p3'
      ? 'Display-P3 (sRGB 클리핑 적용)'
      : 'Out of P3';

  return (
    <div className="oklch-lab flex flex-col gap-5 py-2 text-foreground">
      {/* Compact Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            OKLCH 컬러 스케일 & APCA 대비 랩
          </h1>
          <p className="text-xs text-muted-foreground">
            sRGB · Display-P3 가멋 탐색, 50–950 디자인 토큰 생성, WCAG 2.1 · APCA(Lc) 실시간 검증
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SEED_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetSelect(preset)}
              data-testid={`preset-${preset.id}`}
              className="inline-flex min-h-[38px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:h-8 sm:min-h-0 sm:px-2"
            >
              <span
                style={{ backgroundColor: preset.hex }}
                className="oklch-lab-swatch inline-block size-3 rounded-full border border-foreground/20"
                aria-hidden="true"
              />
              <span>{preset.label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={handleReset}
            aria-label="초기화"
            data-testid="reset-button"
            className="inline-flex min-h-[38px] touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:h-8 sm:min-h-0"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>초기화</span>
          </button>
        </div>
      </header>

      {/* Primary Workbench: 2D Gamut Picker + Compact Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <GamutCanvas
            hue={color.h}
            lightness={color.l}
            chroma={color.c}
            onChange={handleCanvasPick}
          />
        </div>

        <div className="flex flex-col justify-between gap-3.5 lg:col-span-6">
          {/* Active Seed Readout + Hex Input */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-border bg-card p-2.5">
            <div
              style={{ backgroundColor: activeHex }}
              className="oklch-lab-swatch size-10 shrink-0 rounded-md border border-border"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="active-oklch"
                  className="font-mono text-xs font-semibold tabular-nums text-foreground"
                >
                  {formatOklchCss(color)}
                </span>
                <span
                  data-testid="gamut-status"
                  className={cn(
                    'rounded border px-1.5 py-0.5 font-mono text-[10px]',
                    gamutStatus === 'srgb'
                      ? 'border-border text-muted-foreground'
                      : 'border-foreground/50 text-foreground',
                  )}
                >
                  {gamutLabel}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                sRGB max C
                {' '}
                {srgbMaxChroma.toFixed(3)}
                {' '}
                · P3 max C
                {' '}
                {p3MaxChroma.toFixed(3)}
                {gamutStatus !== 'srgb' && ` · clipped ${srgbClipped.c.toFixed(3)}`}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor={hexInputId} className="font-mono text-[11px] text-muted-foreground">
                HEX
              </label>
              <input
                id={hexInputId}
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.currentTarget.value)}
                spellCheck={false}
                data-testid="hex-input"
                className="h-10 w-28 rounded-md border border-border bg-background px-2 font-mono text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:h-8 sm:w-24 sm:text-xs"
              />
            </div>
          </div>

          {/* Base Color Sliders */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <RangeSlider
              label="Hue (H)"
              value={Number(color.h.toFixed(1))}
              min={0}
              max={360}
              step={1}
              valueLabel={`${Math.round(color.h)}°`}
              trackBackground={HUE_GRADIENT}
              testId="slider-hue"
              onChange={(h) => applyColor({ ...color, h })}
            />
            <RangeSlider
              label="Lightness (L)"
              value={Number((color.l * 100).toFixed(1))}
              min={8}
              max={96}
              step={0.5}
              valueLabel={`${(color.l * 100).toFixed(1)}%`}
              testId="slider-lightness"
              onChange={(lPct) => applyColor({ ...color, l: lPct / 100 })}
            />
            <RangeSlider
              label="Chroma (C)"
              value={Number(color.c.toFixed(3))}
              min={0}
              max={CANVAS_MAX_CHROMA}
              step={0.002}
              valueLabel={color.c.toFixed(3)}
              testId="slider-chroma"
              onChange={(c) => applyColor({ ...color, c })}
            />
          </div>

          {/* Scale Shaping Sliders */}
          <div className="grid grid-cols-1 gap-2.5 border-t border-border pt-3 sm:grid-cols-3">
            <RangeSlider
              label="Chroma 커브"
              value={Math.round(options.chromaCurve * 100)}
              min={0}
              max={100}
              step={1}
              valueLabel={`${Math.round(options.chromaCurve * 100)}%`}
              testId="slider-chroma-curve"
              onChange={(v) => setOptions((prev) => ({ ...prev, chromaCurve: v / 100 }))}
            />
            <RangeSlider
              label="밝은 끝 Hue Shift"
              value={options.lightHueShift}
              min={-30}
              max={30}
              step={1}
              valueLabel={`${options.lightHueShift > 0 ? '+' : ''}${options.lightHueShift}°`}
              testId="slider-light-shift"
              onChange={(v) => setOptions((prev) => ({ ...prev, lightHueShift: v }))}
            />
            <RangeSlider
              label="어두운 끝 Hue Shift"
              value={options.darkHueShift}
              min={-30}
              max={30}
              step={1}
              valueLabel={`${options.darkHueShift > 0 ? '+' : ''}${options.darkHueShift}°`}
              testId="slider-dark-shift"
              onChange={(v) => setOptions((prev) => ({ ...prev, darkHueShift: v }))}
            />
          </div>

          {/* Compact Selected Step Contrast Summary */}
          <div
            data-testid="selected-swatch-inspector"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-[11px] tabular-nums"
          >
            <span className="font-semibold text-foreground">
              {sanitizedName}
              -
              {selectedSwatch.step}
              {' '}
              (
              {selectedSwatch.hex}
              )
            </span>
            <span className="text-muted-foreground">
              on #fff:
              {' '}
              <strong className="text-foreground">
                {selectedSwatch.onWhite.wcag.toFixed(2)}
                :1 (
                {selectedSwatch.onWhite.wcagGrade}
                )
              </strong>
              {' · '}
              Lc
              {' '}
              <strong className="text-foreground">
                {formatLcSigned(selectedSwatch.onWhite.apca)}
              </strong>
              {' '}
              (
              {selectedSwatch.onWhite.apcaTier}
              )
            </span>
            <span className="text-muted-foreground">
              on #000:
              {' '}
              <strong className="text-foreground">
                {selectedSwatch.onBlack.wcag.toFixed(2)}
                :1 (
                {selectedSwatch.onBlack.wcagGrade}
                )
              </strong>
              {' · '}
              Lc
              {' '}
              <strong className="text-foreground">
                {formatLcSigned(selectedSwatch.onBlack.apca)}
              </strong>
              {' '}
              (
              {selectedSwatch.onBlack.apcaTier}
              )
            </span>
          </div>
        </div>
      </div>

      {/* 50-950 Palette Strip */}
      <PaletteScale
        swatches={swatches}
        selectedStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      {/* HSL vs OKLCH Perceptual Lightness Comparison */}
      <HslVsOklchComparison initialLightness={0.65} />

      {/* Bottom Row: Real-world UI Specimen + Token Exporter */}
      <div className="grid grid-cols-1 gap-5 border-t border-border pt-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <SpecimenPreview swatches={swatches} tokenName={sanitizedName} />
        </div>
        <div className="flex min-w-0 flex-col lg:col-span-6">
          <TokenExporter
            swatches={swatches}
            tokenName={tokenName}
            onTokenNameChange={setTokenName}
          />
        </div>
      </div>
    </div>
  );
}
