import type { CSSProperties } from 'react';
import type { Engine, EngineChoice, LabComponentProps, LogicDemo, SupportItem, VariantId } from './types';
import { Minus, Plus } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { clampItemCount, inlineSiblingVars, MAX_ITEMS, MIN_ITEMS, VARIANT_IDS } from './cssLogic';
import { parseDeclarations } from './declarations';
import { useReducedMotion } from './hooks';
import { CSS_LABS_COPY } from './i18n';
import { LOGIC_EXTRA_TARGET, logicCss } from './labCss';
import { ControlGrid, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import { useFeatureSupport } from './support';

const PROBE_IDS = ['siblingIndex', 'styleQuery', 'ifFunction', 'attrType'] as const;

const DEFAULTS = { demo: 'radial' as LogicDemo, radius: 84, step: 45, variant: 'info' as VariantId, value: 72, hue: 160, ids: [1, 2, 3, 4, 5, 6] };

type CustomStyle = CSSProperties & Record<`--${string}`, string | number>;

export function CssLogicLab({ locale = 'ko' }: LabComponentProps) {
  const copy = CSS_LABS_COPY[locale];
  const t = copy.logic;
  const baseId = useId();
  const nextIdRef = useRef(DEFAULTS.ids.length + 1);

  const reducedMotion = useReducedMotion();
  const support = useFeatureSupport(PROBE_IDS);

  const [demo, setDemo] = useState<LogicDemo>(DEFAULTS.demo);
  const [engineChoice, setEngineChoice] = useState<EngineChoice>('auto');
  const [ids, setIds] = useState<number[]>(DEFAULTS.ids);
  const [open, setOpen] = useState(true);
  const [radius, setRadius] = useState(DEFAULTS.radius);
  const [step, setStep] = useState(DEFAULTS.step);
  const [variant, setVariant] = useState<VariantId>(DEFAULTS.variant);
  const [value, setValue] = useState(DEFAULTS.value);
  const [hue, setHue] = useState(DEFAULTS.hue);
  const [extraText, setExtraText] = useState('');

  const nativeSupport: boolean | null = demo === 'radial'
    ? support.siblingIndex
    : demo === 'variant'
      ? (support.ifFunction === null || support.styleQuery === null ? null : support.ifFunction && support.styleQuery)
      : support.attrType;

  const engine: Engine = engineChoice === 'fallback' || nativeSupport === false ? 'fallback' : 'native';
  const extra = useMemo(() => parseDeclarations(extraText).accepted, [extraText]);

  const css = logicCss({ demo, engine, radius, step, extra });
  const count = ids.length;
  const size = radius * 2 + 64;

  const addItem = () => {
    setIds((prev) => (prev.length >= MAX_ITEMS ? prev : [...prev, nextIdRef.current++]));
  };

  const removeItem = (id?: number) => {
    setIds((prev) => {
      if (prev.length <= MIN_ITEMS)
        return prev;
      return id === undefined ? prev.slice(0, -1) : prev.filter((item) => item !== id);
    });
  };

  const reset = () => {
    setDemo(DEFAULTS.demo);
    setEngineChoice('auto');
    nextIdRef.current = DEFAULTS.ids.length + 1;
    setIds(DEFAULTS.ids);
    setOpen(true);
    setRadius(DEFAULTS.radius);
    setStep(DEFAULTS.step);
    setVariant(DEFAULTS.variant);
    setValue(DEFAULTS.value);
    setHue(DEFAULTS.hue);
    setExtraText('');
  };

  const supportItems: SupportItem[] = [
    { id: 'sibling-index', label: 'sibling-index()', supported: support.siblingIndex },
    { id: 'style-query', label: '@container style()', supported: support.styleQuery },
    { id: 'if', label: 'if()', supported: support.ifFunction },
    { id: 'attr', label: 'attr(type())', supported: support.attrType },
  ];

  const fallbackTag = demo === 'radial' ? t.fallbackTag : demo === 'variant' ? t.ifFallbackTag : t.attrFallbackTag;

  const accentStyle: CSSProperties = {
    borderLeftColor: 'var(--tone, #71717a)',
    background: 'color-mix(in oklab, var(--tone, #71717a) 12%, transparent)',
  };

  return (
    <LabFrame
      locale={locale}
      lab="logic"
      badge={t.badge}
      title={t.title}
      hint={t.hint}
      testId="lab-logic"
      reducedMotion={reducedMotion}
      onReset={reset}
      support={supportItems}
      css={css}
      extra={{ target: LOGIC_EXTRA_TARGET, value: extraText, onChange: setExtraText }}
      stage={(
        <div data-testid="lab-logic-stage" data-demo={demo} data-engine={engine} className="flex min-h-60 items-center justify-center p-3">
          {demo === 'radial' && (
            <div
              className="radial relative"
              data-open={open}
              data-testid="lab-logic-radial"
              style={{ width: size, height: size }}
            >
              <ul className="m-0 list-none p-0" data-testid="lab-logic-items">
                {ids.map((id, index) => (
                  <li
                    key={id}
                    data-testid="lab-logic-item"
                    data-id={id}
                    className="radial-item logic-subject absolute left-1/2 top-1/2 m-0 h-9 w-9 list-none p-0"
                    style={(engine === 'fallback' ? inlineSiblingVars(index + 1, count) : undefined) as CustomStyle | undefined}
                  >
                    <button
                      type="button"
                      aria-label={t.itemAria(id)}
                      onClick={() => removeItem(id)}
                      className="flex h-full w-full touch-manipulation items-center justify-center rounded-full border border-emerald-600/50 bg-background font-mono text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {id}
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                aria-label={t.centerAria}
                aria-expanded={open}
                data-testid="lab-logic-toggle"
                onClick={() => setOpen((prev) => !prev)}
                className="absolute left-1/2 top-1/2 z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border border-border bg-foreground text-background shadow-sm transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
              >
                <span className="font-mono text-xs font-semibold">{count}</span>
              </button>
            </div>
          )}

          {demo === 'variant' && (
            <div
              className="variant-host grid w-full gap-3 sm:grid-cols-2"
              data-testid="lab-logic-variant-host"
              style={{ '--variant': variant } as CustomStyle}
            >
              <div
                className="variant-container logic-subject rounded-md border border-border border-l-4 p-3 text-xs"
                data-testid="lab-logic-variant-container"
                data-variant-attr={variant}
                style={accentStyle}
              >
                <p className="m-0 font-mono text-[11px] font-semibold text-muted-foreground">{t.containerCard}</p>
                <p className="m-0 mt-1 font-semibold text-foreground">{variant}</p>
                <p className="m-0 mt-1 text-muted-foreground">{t.variantSample}</p>
              </div>
              <div
                className="variant-if logic-subject rounded-md border border-border border-l-4 p-3 text-xs"
                data-testid="lab-logic-variant-if"
                data-variant-attr={variant}
                style={accentStyle}
              >
                <p className="m-0 font-mono text-[11px] font-semibold text-muted-foreground">{t.ifCard}</p>
                <p className="m-0 mt-1 font-semibold text-foreground">{variant}</p>
                <p className="m-0 mt-1 text-muted-foreground">{t.variantSample}</p>
              </div>
            </div>
          )}

          {demo === 'attr' && (
            <div className="flex w-full max-w-md flex-col gap-3">
              <div className="h-7 overflow-hidden rounded-md border border-border bg-muted">
                <div
                  className="meter-fill logic-subject h-full"
                  data-testid="lab-logic-meter"
                  data-value={value}
                  data-hue={hue}
                  style={(engine === 'fallback' ? { '--value': value, '--hue': hue } : undefined) as CustomStyle | undefined}
                />
              </div>
              <p className="m-0 font-mono text-xs text-muted-foreground" data-testid="lab-logic-meter-readout">
                data-value=
                {value}
                {' '}
                data-hue=
                {hue}
              </p>
              <p className="m-0 text-xs text-muted-foreground">{t.attrNative}</p>
            </div>
          )}
        </div>
      )}
      controls={(
        <ControlGrid>
          <LabSegmented<LogicDemo>
            label={t.demo}
            value={demo}
            onChange={setDemo}
            testIdPrefix="lab-logic-demo"
            options={[
              { value: 'radial', label: t.demos.radial },
              { value: 'variant', label: t.demos.variant },
              { value: 'attr', label: t.demos.attr },
            ]}
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <LabSegmented<Engine>
              label={copy.common.engine}
              value={engine}
              onChange={setEngineChoice}
              testIdPrefix="lab-logic-engine"
              options={[
                { value: 'native', label: copy.common.native, disabled: nativeSupport === false },
                { value: 'fallback', label: copy.common.fallback },
              ]}
            />
            {engine === 'fallback' && (
              <span data-testid="lab-logic-fallback-tag" className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                {fallbackTag}
              </span>
            )}
          </div>

          {demo === 'radial' && (
            <>
              <LabSlider
                id={`${baseId}-radius`}
                label={t.radius}
                value={radius}
                min={48}
                max={112}
                step={2}
                displayValue={`${radius}px`}
                testId="lab-logic-radius"
                onChange={setRadius}
              />
              <LabSlider
                id={`${baseId}-step`}
                label={t.step}
                value={step}
                min={0}
                max={140}
                step={5}
                displayValue={`${step}ms`}
                testId="lab-logic-step"
                onChange={setStep}
              />
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button
                  type="button"
                  data-testid="lab-logic-add"
                  onClick={addItem}
                  disabled={count >= MAX_ITEMS}
                  className={countButtonClass}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.add}
                </button>
                <button
                  type="button"
                  data-testid="lab-logic-remove"
                  onClick={() => removeItem()}
                  disabled={count <= MIN_ITEMS}
                  className={countButtonClass}
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.remove}
                </button>
                <span className="font-mono text-xs text-muted-foreground" data-testid="lab-logic-count" aria-live="polite">
                  {t.count(clampItemCount(count))}
                </span>
              </div>
            </>
          )}

          {demo === 'variant' && (
            <LabSegmented<VariantId>
              label={t.variant}
              value={variant}
              onChange={setVariant}
              testIdPrefix="lab-logic-variant"
              options={VARIANT_IDS.map((id) => ({ value: id, label: t.variants[id] }))}
            />
          )}

          {demo === 'attr' && (
            <>
              <LabSlider
                id={`${baseId}-value`}
                label={t.value}
                value={value}
                min={0}
                max={100}
                step={1}
                displayValue={String(value)}
                testId="lab-logic-value"
                onChange={setValue}
              />
              <LabSlider
                id={`${baseId}-hue`}
                label={t.hue}
                value={hue}
                min={0}
                max={360}
                step={5}
                displayValue={`${hue}°`}
                testId="lab-logic-hue"
                onChange={setHue}
              />
            </>
          )}
        </ControlGrid>
      )}
    />
  );
}

const countButtonClass = cn(
  'inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 sm:h-7',
);
