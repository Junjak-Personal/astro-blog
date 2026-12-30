import type { CSSProperties, MouseEvent } from 'react';
import type {
  CompareMode,
  GlassSettings,
  LensDimensions,
  LensShape,
  Point,
  SceneId,
  SurfaceProfile,
} from './types';
import {
  Check,
  Code2,
  Copy,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import {
  buildCodeSnippet,
  detectSvgBackdropSupport,
  generateDisplacementMap,
} from './displacementMap';
import { GlassLens } from './GlassLens';
import { StageScenes } from './StageScenes';
import { DEFAULT_SETTINGS, LENS_DIMENSIONS } from './types';
import './liquidGlass.css';

interface OptionItem<T extends string> {
  value: T;
  label: string;
}

const SCENE_OPTIONS: OptionItem<SceneId>[] = [
  { value: 'specimen', label: 'Typography' },
  { value: 'grid', label: 'Grid' },
  { value: 'cards', label: 'UI Cards' },
];

const SHAPE_OPTIONS: OptionItem<LensShape>[] = [
  { value: 'pill', label: 'Pill' },
  { value: 'circle', label: 'Circle' },
  { value: 'card', label: 'Card' },
  { value: 'squircle', label: 'Squircle' },
];

const MODE_OPTIONS: OptionItem<CompareMode>[] = [
  { value: 'liquid', label: 'Liquid' },
  { value: 'blur', label: 'Blur' },
  { value: 'split', label: 'Compare' },
];

const PROFILE_OPTIONS: OptionItem<SurfaceProfile>[] = [
  { value: 'bevel', label: 'Edge Bevel' },
  { value: 'convex', label: 'Convex' },
  { value: 'ripple', label: 'Ripple' },
];

interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  options: OptionItem<T>[];
  value: T;
  onChange: (next: T) => void;
  testIdPrefix: string;
}

function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  testIdPrefix,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex min-h-[40px] w-full items-center rounded-md border border-border bg-muted/60 p-0.5 sm:h-8 sm:min-h-0 sm:w-auto"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            data-testid={`${testIdPrefix}-${opt.value}`}
            onClick={() => onChange(opt.value)}
            className={cn(
              'min-h-[36px] flex-1 touch-manipulation rounded-[4px] px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7 sm:min-h-0 sm:flex-initial sm:px-2.5',
              active
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface SliderControlProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  testId: string;
  onChange: (next: number) => void;
}

function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  testId,
  onChange,
}: SliderControlProps) {
  const formatted = `${value}${unit}`;
  const sliderStyle = {
    '--attr-min': min,
    '--attr-max': max,
    '--control-value': value,
  } as CSSProperties;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-foreground">
          {label}
        </label>
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {formatted}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={formatted}
        data-testid={testId}
        style={sliderStyle}
        onChange={(e) => onChange(Number(e.target.value))}
        className="lg-range block w-full"
      />
    </div>
  );
}

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  }
  finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

function subscribeNoop() {
  return () => {};
}

export function LiquidGlassSimulator() {
  const controlId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef('');

  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const svgBackdropSupported = useSyncExternalStore(
    subscribeNoop,
    detectSvgBackdropSupport,
    () => true,
  );

  const [settings, setSettings] = useState<GlassSettings>(DEFAULT_SETTINGS);
  const [stageSize, setStageSize] = useState({ width: 720, height: 440 });
  const [userPosition, setUserPosition] = useState<Point | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [showSupportInfo, setShowSupportInfo] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [copyStatusText, setCopyStatusText] = useState('');
  const [moveAnnouncement, setMoveAnnouncement] = useState('');

  // Compute responsive lens dimensions so mobile & split view never overflow the stage.
  const lensDimensions: LensDimensions = useMemo(() => {
    const base = LENS_DIMENSIONS[settings.shape];
    const isSplit = settings.compareMode === 'split';
    const maxAllowedW = isSplit
      ? Math.max(96, Math.floor((stageSize.width - 44) / 2))
      : Math.max(120, stageSize.width - 32);
    const maxAllowedH = Math.max(80, stageSize.height - 32);
    const scaleFactor = Math.min(1, maxAllowedW / base.width, maxAllowedH / base.height);

    return {
      width: Math.round(base.width * scaleFactor),
      height: Math.round(base.height * scaleFactor),
      borderRadius: base.borderRadius,
    };
  }, [settings.shape, settings.compareMode, stageSize.width, stageSize.height]);

  const assemblyWidth = settings.compareMode === 'split'
    ? lensDimensions.width * 2 + 12
    : lensDimensions.width;
  const assemblyHeight = lensDimensions.height;

  const clampPosition = useCallback((raw: Point): Point => {
    const pad = 8;
    const maxX = Math.max(pad, stageSize.width - assemblyWidth - pad);
    const maxY = Math.max(pad, stageSize.height - assemblyHeight - pad);
    return {
      x: Math.round(Math.max(pad, Math.min(raw.x, maxX))),
      y: Math.round(Math.max(pad, Math.min(raw.y, maxY))),
    };
  }, [stageSize.width, stageSize.height, assemblyWidth, assemblyHeight]);

  // Track stage size so lens dimensions and clamped bounds respond to viewport changes.
  useEffect(() => {
    const el = stageRef.current;
    if (!el)
      return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const position = useMemo(() => {
    const raw = userPosition ?? {
      x: (stageSize.width - assemblyWidth) / 2,
      y: (stageSize.height - assemblyHeight) / 2,
    };
    return clampPosition(raw);
  }, [userPosition, stageSize.width, stageSize.height, assemblyWidth, assemblyHeight, clampPosition]);

  // Generate 2D RG displacement map texture on client whenever shape, profile, or lens size changes.
  const mapDataUrl = useMemo(() => {
    if (!isClient)
      return '';
    return generateDisplacementMap(
      settings.shape,
      settings.profile,
      lensDimensions.width,
      lensDimensions.height,
    ).dataUrl;
  }, [isClient, settings.shape, settings.profile, lensDimensions.width, lensDimensions.height]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const codeSnippet = useMemo(
    () => buildCodeSnippet(settings, { width: lensDimensions.width, height: lensDimensions.height }),
    [settings, lensDimensions.width, lensDimensions.height],
  );

  function updateSetting<K extends keyof GlassSettings>(key: K, value: GlassSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function handleMove(next: Point, announce?: string) {
    setUserPosition(next);
    if (announce) {
      setMoveAnnouncement(announce);
    }
  }

  function handleStageClick(event: MouseEvent<HTMLDivElement>) {
    const el = stageRef.current;
    if (!el)
      return;
    const rect = el.getBoundingClientRect();
    const targetX = event.clientX - rect.left - assemblyWidth / 2;
    const targetY = event.clientY - rect.top - assemblyHeight / 2;
    handleMove(clampPosition({ x: targetX, y: targetY }), 'Lens repositioned');
  }

  function handleReset() {
    setSettings(DEFAULT_SETTINGS);
    setUserPosition(null);
  }

  async function handleCopySnippet() {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeSnippet);
        ok = true;
      }
      else {
        ok = legacyCopyText(codeSnippet);
      }
    }
    catch {
      ok = legacyCopyText(codeSnippet);
    }

    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastAnnouncementRef.current) {
      message += '\u00A0';
    }
    lastAnnouncementRef.current = message;

    setCopyState(ok ? 'copied' : 'failed');
    setCopyStatusText(message);

    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      setCopyStatusText('');
    }, 2000);
  }

  return (
    <section className="liquid-glass-sim space-y-3" aria-label="Liquid Glass Refraction Simulator">
      {/* Compact responsive toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <SegmentedControl
            ariaLabel="Background scene"
            options={SCENE_OPTIONS}
            value={settings.scene}
            onChange={(v) => updateSetting('scene', v)}
            testIdPrefix="scene"
          />
          <SegmentedControl
            ariaLabel="Lens shape"
            options={SHAPE_OPTIONS}
            value={settings.shape}
            onChange={(v) => updateSetting('shape', v)}
            testIdPrefix="shape"
          />
          <SegmentedControl
            ariaLabel="Comparison mode"
            options={MODE_OPTIONS}
            value={settings.compareMode}
            onChange={(v) => updateSetting('compareMode', v)}
            testIdPrefix="mode"
          />
        </div>

        {/* Tappable browser support indicator (works on touch devices without hover) */}
        <button
          type="button"
          data-testid="browser-support-status"
          aria-expanded={showSupportInfo}
          onClick={() => setShowSupportInfo((prev) => !prev)}
          className="inline-flex min-h-[36px] max-w-full touch-manipulation items-center gap-1.5 self-start rounded-md border border-border bg-card px-2.5 py-1 text-left font-mono text-[11px] leading-snug text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:min-h-0 sm:self-auto"
        >
          <span
            aria-hidden="true"
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              svgBackdropSupported ? 'bg-emerald-500' : 'bg-amber-500',
            )}
          />
          <span className="min-w-0 break-words">
            {svgBackdropSupported ? 'SVG Refraction' : 'WebKit/CSS Glass Fallback'}
          </span>
        </button>
      </div>

      {showSupportInfo && (
        <div
          data-testid="browser-support-details"
          className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground"
        >
          {svgBackdropSupported
            ? 'SVG feDisplacementMap backdrop-filter is active on this browser engine. Drag the lens or tap anywhere on the stage to reposition.'
            : 'iOS Safari / WebKit and Firefox do not render SVG url(#id) filters inside backdrop-filter yet. Displaying a hardware-accelerated -webkit-backdrop-filter glass fallback with rim specular & prism highlights (use desktop/Android Chromium for true SVG pixel displacement).'}
        </div>
      )}

      {/* Main 2-column workspace: Stage + Compact Inspector */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_272px]">
        {/* Interactive stage */}
        <div
          ref={stageRef}
          data-testid="liquid-glass-stage"
          onClick={handleStageClick}
          className="relative h-[296px] w-full overflow-hidden rounded-xl border border-border bg-card sm:h-[416px]"
        >
          <StageScenes scene={settings.scene} />

          <GlassLens
            settings={settings}
            dimensions={lensDimensions}
            mapDataUrl={mapDataUrl}
            position={position}
            svgBackdropSupported={svgBackdropSupported}
            onMove={handleMove}
            clampPosition={clampPosition}
          />

          <div className="sr-only" aria-live="polite">
            {moveAnnouncement}
          </div>
        </div>

        {/* Compact inspector */}
        <aside
          aria-label="Refraction parameters"
          className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Optics
              </span>
              <button
                type="button"
                onClick={handleReset}
                data-testid="reset-settings"
                aria-label="Reset parameters"
                className="inline-flex min-h-[36px] touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7 sm:min-h-0 sm:px-2"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Surface profile selector */}
            <div className="space-y-1">
              <span className="text-xs font-medium text-foreground">Profile</span>
              <div
                role="group"
                aria-label="Surface bevel profile"
                className="grid grid-cols-3 gap-1 rounded-md border border-border bg-muted/60 p-0.5"
              >
                {PROFILE_OPTIONS.map((opt) => {
                  const active = opt.value === settings.profile;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      data-testid={`profile-${opt.value}`}
                      onClick={() => updateSetting('profile', opt.value)}
                      className={cn(
                        'min-h-[36px] touch-manipulation rounded-[4px] px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7 sm:min-h-0',
                        active
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <SliderControl
                id={`${controlId}-scale`}
                label="Refraction"
                value={settings.scale}
                min={0}
                max={80}
                testId="slider-scale"
                onChange={(v) => updateSetting('scale', v)}
              />
              <SliderControl
                id={`${controlId}-blur`}
                label="Blur"
                value={settings.blur}
                min={0}
                max={16}
                unit="px"
                testId="slider-blur"
                onChange={(v) => updateSetting('blur', v)}
              />
              <SliderControl
                id={`${controlId}-chromatic`}
                label="Chromatic"
                value={settings.chromatic}
                min={0}
                max={100}
                unit="%"
                testId="slider-chromatic"
                onChange={(v) => updateSetting('chromatic', v)}
              />
              <SliderControl
                id={`${controlId}-highlight`}
                label="Rim Highlight"
                value={settings.highlight}
                min={0}
                max={100}
                unit="%"
                testId="slider-highlight"
                onChange={(v) => updateSetting('highlight', v)}
              />
            </div>

            {/* Inline Displacement Map Preview when toggled */}
            {showMap && (
              <div
                data-testid="displacement-map-preview"
                className="space-y-1.5 border-t border-border pt-2.5"
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                  <span>RG Normal Map</span>
                  <span>
                    {lensDimensions.width}
                    ×
                    {lensDimensions.height}
                  </span>
                </div>
                <div className="flex items-center justify-center rounded-md border border-border bg-muted/40 p-2">
                  {mapDataUrl && (
                    <img
                      src={mapDataUrl}
                      alt={`Displacement map for ${settings.shape} ${settings.profile}`}
                      className="max-h-24 max-w-full w-auto object-contain"
                      style={{ borderRadius: lensDimensions.borderRadius }}
                    />
                  )}
                </div>
                <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
                  <span>R = ΔX</span>
                  <span>G = ΔY</span>
                  <span>128 = 0</span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom inspector actions */}
          <div className="space-y-2 border-t border-border pt-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={showMap}
                data-testid="toggle-displacement-map"
                onClick={() => setShowMap((v) => !v)}
                className={cn(
                  'inline-flex min-h-[40px] touch-manipulation items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:min-h-0',
                  showMap
                    ? 'border-foreground/40 bg-accent text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Map</span>
              </button>

              <button
                type="button"
                aria-pressed={showCode}
                data-testid="toggle-code-snippet"
                onClick={() => setShowCode((v) => !v)}
                className={cn(
                  'inline-flex min-h-[40px] touch-manipulation items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:min-h-0',
                  showCode
                    ? 'border-foreground/40 bg-accent text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Code</span>
              </button>
            </div>

            <div className="relative flex items-center gap-2">
              <button
                type="button"
                data-testid="copy-snippet-button"
                data-copied={copyState === 'copied' ? '' : undefined}
                data-failed={copyState === 'failed' ? '' : undefined}
                onClick={handleCopySnippet}
                className="inline-flex min-h-[40px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-md border border-border bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:min-h-0"
              >
                {copyState === 'copied'
                  ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  : <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>{copyState === 'copied' ? 'Copied SVG + CSS' : 'Copy SVG + CSS'}</span>
              </button>
              <span
                role="status"
                data-testid="copy-status"
                data-visible={copyState !== 'idle' ? 'true' : 'false'}
                className="lg-copy-status sr-only"
              >
                {copyStatusText}
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Expandable SVG + CSS snippet drawer */}
      {showCode && (
        <div
          data-testid="code-snippet-panel"
          className="min-w-0 max-w-full overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
            <span>SVG Filter + CSS</span>
            <span className="truncate">
              {settings.shape}
              {' · '}
              {settings.profile}
            </span>
          </div>
          <pre className="max-h-56 max-w-full overflow-x-auto overflow-y-auto p-3 font-mono text-xs leading-relaxed text-foreground">
            <code>{codeSnippet}</code>
          </pre>
        </div>
      )}
    </section>
  );
}
