import type { CornerKeyword, LabComponentProps, SupportItem } from './types';
import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { parseDeclarations } from './declarations';
import { useElementSize, useReducedMotion } from './hooks';
import { CSS_LABS_COPY } from './i18n';
import { SHAPE_EXTRA_TARGET, shapeCss } from './labCss';
import { ControlGrid, LabFrame, LabSlider, LabToggle } from './LabFrame';
import { cornerShapeValue, formatK, K_LIMIT, KEYWORD_K, kForKeyword, lameExponent, superellipsePath, superellipseShape } from './superellipse';
import { useFeatureSupport } from './support';

const PROBE_IDS = ['cornerShape', 'superellipse', 'shapeFunction'] as const;
const KEYWORDS: CornerKeyword[] = ['round', 'squircle', 'scoop', 'notch', 'bevel', 'superellipse'];
const DEFAULTS = { keyword: 'squircle' as CornerKeyword, k: 2, radius: 36, overlay: true };
const FALLBACK_SIZE = { width: 160, height: 120 };

function sliderK(k: number): number {
  return Math.round(Math.min(Math.max(k, -5), 5) * 10) / 10;
}

export function ShapeCornerLab({ locale = 'ko' }: LabComponentProps) {
  const copy = CSS_LABS_COPY[locale];
  const t = copy.shape;
  const baseId = useId();
  const nativeRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useReducedMotion();
  const support = useFeatureSupport(PROBE_IDS);

  const [keyword, setKeyword] = useState<CornerKeyword>(DEFAULTS.keyword);
  const [k, setK] = useState(DEFAULTS.k);
  const [radius, setRadius] = useState(DEFAULTS.radius);
  const [overlay, setOverlay] = useState(DEFAULTS.overlay);
  const [extraText, setExtraText] = useState('');

  const measured = useElementSize(nativeRef);
  const width = measured.width || FALLBACK_SIZE.width;
  const height = measured.height || FALLBACK_SIZE.height;

  const kUsed = kForKeyword(keyword, k);
  const extra = useMemo(() => parseDeclarations(extraText).accepted, [extraText]);

  const clipShape = useMemo(() => superellipseShape(width, height, radius, kUsed), [width, height, radius, kUsed]);
  const svgPath = useMemo(() => superellipsePath(width, height, radius, kUsed), [width, height, radius, kUsed]);
  const curvePath = useMemo(() => superellipsePath(100, 100, 50, kUsed, 48), [kUsed]);

  const css = shapeCss({ keyword, k, radius, clipShape, extra });
  const exponent = Number.isFinite(kUsed) ? lameExponent(kUsed).toFixed(2) : (kUsed > 0 ? '∞' : '∞');

  const pickKeyword = (next: CornerKeyword) => {
    setKeyword(next);
    if (next !== 'superellipse' && Number.isFinite(KEYWORD_K[next]))
      setK(KEYWORD_K[next]);
  };

  const reset = () => {
    setKeyword(DEFAULTS.keyword);
    setK(DEFAULTS.k);
    setRadius(DEFAULTS.radius);
    setOverlay(DEFAULTS.overlay);
    setExtraText('');
  };

  const supportItems: SupportItem[] = [
    { id: 'corner-shape', label: 'corner-shape', supported: support.cornerShape },
    { id: 'superellipse', label: 'superellipse()', supported: support.superellipse },
    { id: 'shape-fn', label: 'clip-path: shape()', supported: support.shapeFunction },
  ];

  const outline = (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      data-testid="lab-shape-overlay"
    >
      <path d={svgPath} fill="none" stroke="currentColor" strokeWidth={1.25} vectorEffect="non-scaling-stroke" className="text-foreground" />
    </svg>
  );

  return (
    <LabFrame
      locale={locale}
      lab="shape"
      badge={t.badge}
      title={t.title}
      hint={t.hint}
      testId="lab-shape"
      reducedMotion={reducedMotion}
      onReset={reset}
      support={supportItems}
      css={css}
      extra={{ target: SHAPE_EXTRA_TARGET, value: extraText, onChange: setExtraText }}
      stage={(
        <div data-testid="lab-shape-stage" data-keyword={keyword} className="flex flex-col gap-3 p-3">
          <div role="group" aria-label={t.keyword} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {KEYWORDS.map((item) => {
              const active = item === keyword;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  data-testid={`lab-shape-keyword-${item}`}
                  onClick={() => pickKeyword(item)}
                  className={cn(
                    'flex min-w-0 touch-manipulation flex-col gap-1.5 rounded-md border bg-background p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'border-emerald-600/60' : 'border-border hover:border-foreground/30',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="shape-tile block h-11 border-2 border-emerald-600/70 bg-emerald-600/15"
                    style={{ '--shape': cornerShapeValue(item, k) } as React.CSSProperties}
                  />
                  <span className={cn('truncate font-mono text-[10.5px]', active ? 'text-foreground' : 'text-muted-foreground')}>
                    {t.keywords[item]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <figure className="m-0 flex min-w-0 flex-col gap-1">
              <div className="relative">
                <div
                  ref={nativeRef}
                  data-testid="lab-shape-native"
                  className="shape-native aspect-[4/3] w-full bg-emerald-600/25"
                />
                {overlay && outline}
              </div>
              <figcaption className="truncate font-mono text-[10.5px] text-muted-foreground">{t.viewNative}</figcaption>
            </figure>

            <figure className="m-0 flex min-w-0 flex-col gap-1">
              <div className="relative">
                <div
                  data-testid="lab-shape-clip"
                  className="shape-clip aspect-[4/3] w-full bg-emerald-600/25"
                />
                {overlay && outline}
              </div>
              <figcaption className="truncate font-mono text-[10.5px] text-muted-foreground">{t.viewClip}</figcaption>
            </figure>

            <figure className="m-0 flex min-w-0 flex-col gap-1">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                preserveAspectRatio="none"
                role="img"
                aria-label={t.viewSvg}
                data-testid="lab-shape-svg"
                className="aspect-[4/3] w-full"
              >
                <path d={svgPath} className="fill-emerald-600/25 stroke-emerald-600" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
              </svg>
              <figcaption className="truncate font-mono text-[10.5px] text-muted-foreground">{t.viewSvg}</figcaption>
            </figure>

            <figure className="m-0 flex min-w-0 flex-col gap-1">
              <svg
                viewBox="-6 -6 112 112"
                role="img"
                aria-label={t.viewCurve}
                data-testid="lab-shape-curve"
                className="aspect-[4/3] w-full"
              >
                <path d="M50 -4V104M-4 50H104" className="stroke-border" strokeWidth={0.6} fill="none" />
                <rect x={0} y={0} width={100} height={100} fill="none" className="stroke-border" strokeWidth={0.6} strokeDasharray="2 2" />
                <path d={curvePath} className="fill-emerald-600/20 stroke-emerald-600" strokeWidth={1.4} />
              </svg>
              <figcaption className="truncate font-mono text-[10.5px] text-muted-foreground">
                {t.viewCurve}
                {' '}
                <span data-testid="lab-shape-exponent">{t.exponent(exponent)}</span>
              </figcaption>
            </figure>
          </div>

          {support.cornerShape === false && (
            <p data-testid="lab-shape-missing" className="m-0 font-mono text-[11px] text-amber-700 dark:text-amber-400">
              {t.nativeMissing}
            </p>
          )}
          {support.shapeFunction === false && (
            <p className="m-0 font-mono text-[11px] text-amber-700 dark:text-amber-400">{t.clipMissing}</p>
          )}
        </div>
      )}
      controls={(
        <ControlGrid>
          <LabSlider
            id={`${baseId}-k`}
            label={t.k}
            value={sliderK(kUsed)}
            min={-5}
            max={5}
            step={0.1}
            displayValue={Number.isFinite(kUsed) ? formatK(sliderK(kUsed)) : (kUsed < 0 ? '-∞' : '∞')}
            testId="lab-shape-k"
            onChange={(next) => {
              setKeyword('superellipse');
              setK(next);
            }}
          />
          <LabSlider
            id={`${baseId}-radius`}
            label={t.radius}
            value={radius}
            min={0}
            max={70}
            step={1}
            displayValue={`${radius}px`}
            testId="lab-shape-radius"
            onChange={setRadius}
          />
          <LabToggle label={t.overlay} checked={overlay} onChange={setOverlay} testId="lab-shape-overlay-toggle" />
          <p className="m-0 self-center font-mono text-xs text-muted-foreground" data-testid="lab-shape-value">
            corner-shape:
            {' '}
            {cornerShapeValue(keyword, k)}
            {Math.abs(kUsed) >= K_LIMIT ? '' : ''}
          </p>
        </ControlGrid>
      )}
    />
  );
}
