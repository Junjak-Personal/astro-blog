import type { CarouselDemo, Engine, EngineChoice, LabComponentProps, SupportItem } from './types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { parseDeclarations } from './declarations';
import { useReducedMotion } from './hooks';
import { CSS_LABS_COPY } from './i18n';
import { CAROUSEL_EXTRA_TARGET, carouselCss } from './labCss';
import { ControlGrid, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import { allSupported, useFeatureSupport } from './support';

const PROBE_IDS = ['scrollMarker', 'scrollButton', 'scrollState'] as const;
const CAROUSEL_NATIVE_IDS = ['scrollMarker', 'scrollState'] as const;
const STICKY_ITEMS = 14;

const DEFAULTS = { demo: 'carousel' as CarouselDemo, slides: 5 };

export function ScrollCarouselLab({ locale = 'ko' }: LabComponentProps) {
  const copy = CSS_LABS_COPY[locale];
  const t = copy.carousel;
  const baseId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useReducedMotion();
  const support = useFeatureSupport(PROBE_IDS);

  const [demo, setDemo] = useState<CarouselDemo>(DEFAULTS.demo);
  const [engineChoice, setEngineChoice] = useState<EngineChoice>('auto');
  const [slides, setSlides] = useState(DEFAULTS.slides);
  const [current, setCurrent] = useState(1);
  const [edgeStart, setEdgeStart] = useState(false);
  const [edgeEnd, setEdgeEnd] = useState(true);
  const [stuck, setStuck] = useState(false);
  const [more, setMore] = useState(true);
  const [extraText, setExtraText] = useState('');

  const nativeSupport = demo === 'carousel' ? allSupported(support, CAROUSEL_NATIVE_IDS) : support.scrollState;
  const engine: Engine = engineChoice === 'fallback' || nativeSupport === false ? 'fallback' : 'native';
  const extra = useMemo(() => parseDeclarations(extraText).accepted, [extraText]);

  const css = carouselCss({ demo, engine, prevLabel: t.prev, nextLabel: t.next, extra });

  const measureTrack = useCallback(() => {
    const track = trackRef.current;
    if (!track)
      return;
    const slideEls = Array.from(track.querySelectorAll<HTMLElement>('.car-slide'));
    if (slideEls.length === 0)
      return;
    const trackRect = track.getBoundingClientRect();
    const center = trackRect.left + trackRect.width / 2;
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    slideEls.forEach((el, index) => {
      const rect = el.getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    setCurrent(best + 1);
    setEdgeStart(track.scrollLeft > 1);
    setEdgeEnd(track.scrollLeft + track.clientWidth < track.scrollWidth - 1);
  }, []);

  const measurePane = useCallback(() => {
    const pane = paneRef.current;
    if (!pane)
      return;
    setStuck(pane.scrollTop > 0);
    setMore(pane.scrollTop + pane.clientHeight < pane.scrollHeight - 1);
  }, []);

  // Rebuild measurements whenever the layout changes.
  useEffect(() => {
    if (demo === 'carousel')
      measureTrack();
    else
      measurePane();
    const onResize = () => (demo === 'carousel' ? measureTrack() : measurePane());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [demo, slides, engine, measureTrack, measurePane]);

  const frameRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);
  const onTrackScroll = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(measureTrack);
  };
  const onPaneScroll = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(measurePane);
  };

  const goTo = (index: number) => {
    const track = trackRef.current;
    if (!track)
      return;
    const target = track.querySelectorAll<HTMLElement>('.car-slide')[index - 1];
    if (!target)
      return;
    const targetLeft = target.offsetLeft - (track.clientWidth - target.clientWidth) / 2;
    track.scrollTo({ left: Math.max(0, targetLeft), behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const reset = () => {
    setDemo(DEFAULTS.demo);
    setEngineChoice('auto');
    setSlides(DEFAULTS.slides);
    setExtraText('');
    requestAnimationFrame(() => {
      trackRef.current?.scrollTo({ left: 0 });
      paneRef.current?.scrollTo({ top: 0 });
    });
  };

  const supportItems: SupportItem[] = [
    { id: 'scroll-marker', label: '::scroll-marker', supported: support.scrollMarker },
    { id: 'scroll-button', label: '::scroll-button()', supported: support.scrollButton },
    { id: 'scroll-state', label: 'scroll-state()', supported: support.scrollState },
  ];

  const slideItems = Array.from({ length: slides }, (_, i) => i + 1);

  return (
    <LabFrame
      locale={locale}
      lab="carousel"
      badge={t.badge}
      title={t.title}
      hint={t.hint}
      testId="lab-carousel"
      reducedMotion={reducedMotion}
      onReset={reset}
      support={supportItems}
      css={css}
      extra={{ target: CAROUSEL_EXTRA_TARGET, value: extraText, onChange: setExtraText }}
      stageClassName="bg-card"
      stage={(
        <div data-testid="lab-carousel-stage" data-demo={demo} data-engine={engine} className="p-3">
          {demo === 'carousel' && (
            <section aria-roledescription="carousel" aria-label={t.carouselAria} className="mx-auto max-w-[34rem]">
              <div
                ref={trackRef}
                tabIndex={0}
                data-testid="lab-carousel-track"
                data-edge-start={edgeStart}
                data-edge-end={edgeEnd}
                onScroll={onTrackScroll}
                className="car-track relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <span aria-hidden="true" className={edgeClass('start')} />
                {slideItems.map((n) => (
                  <div
                    key={n}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${n} / ${slides}`}
                    data-testid="lab-carousel-slide"
                    data-snapped={engine === 'fallback' ? current === n : undefined}
                    className="car-slide"
                  >
                    <div className="car-card flex min-h-36 scale-[0.92] flex-col justify-between gap-2 rounded-lg border border-border bg-muted/50 p-3 opacity-60 transition-[scale,opacity,box-shadow] duration-300 motion-reduce:transition-none">
                      <span className="font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-400">{String(n).padStart(2, '0')}</span>
                      <div>
                        <p className="m-0 text-sm font-semibold leading-snug text-foreground">{t.slideTitle(n)}</p>
                        <p className="m-0 mt-0.5 text-xs leading-snug text-muted-foreground">{t.slideBody}</p>
                      </div>
                    </div>
                  </div>
                ))}
                <span aria-hidden="true" className={edgeClass('end')} />
              </div>

              {engine === 'fallback' && (
                <div data-testid="lab-carousel-js-controls" className="mt-2 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    aria-label={t.prev}
                    data-testid="lab-carousel-prev"
                    disabled={current <= 1}
                    onClick={() => goTo(current - 1)}
                    className={navButtonClass}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div className="flex items-center" role="group" aria-label={t.carouselAria}>
                    {slideItems.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={t.markerAria(n)}
                        aria-current={current === n ? 'true' : undefined}
                        data-testid={`lab-carousel-marker-${n}`}
                        onClick={() => goTo(n)}
                        className="group flex h-6 w-6 touch-manipulation items-center justify-center focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            'block h-2.5 rounded-full bg-foreground transition-[width,opacity] group-focus-visible:ring-2 group-focus-visible:ring-ring motion-reduce:transition-none',
                            current === n ? 'w-6 opacity-100' : 'w-2.5 opacity-30',
                          )}
                        />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label={t.next}
                    data-testid="lab-carousel-next"
                    disabled={current >= slides}
                    onClick={() => goTo(current + 1)}
                    className={navButtonClass}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </section>
          )}

          {demo === 'sticky' && (
            <div
              ref={paneRef}
              tabIndex={0}
              data-testid="lab-carousel-pane"
              data-stuck={stuck}
              data-more={more}
              onScroll={onPaneScroll}
              className="st-pane relative h-52 overflow-y-auto rounded-md border border-border bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="st-head sticky top-0 z-10">
                <div className="st-head-inner flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2 text-xs transition-shadow duration-200 motion-reduce:transition-none">
                  <span className="font-semibold text-foreground">{t.headerTitle}</span>
                  <span data-testid="lab-carousel-stuck" className="font-mono text-[11px] text-muted-foreground">
                    {stuck ? t.stuck : t.notStuck}
                  </span>
                </div>
              </div>
              <ul className="m-0 list-none p-0">
                {Array.from({ length: STICKY_ITEMS }, (_, i) => i + 1).map((n) => (
                  <li key={n} className="m-0 border-b border-border/60 px-3 py-2.5 text-xs text-muted-foreground last:border-b-0">
                    {t.itemLabel(n)}
                  </li>
                ))}
              </ul>
              <div className="sticky bottom-0 h-0 overflow-visible" aria-hidden="true">
                <span className="st-more pointer-events-none absolute inset-x-0 bottom-0 flex h-9 items-end justify-center bg-linear-to-t from-background to-background/0 pb-1 font-mono text-[10px] text-muted-foreground opacity-0 transition-opacity duration-200 motion-reduce:transition-none">
                  {t.more}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
      controls={(
        <ControlGrid>
          <LabSegmented<CarouselDemo>
            label={t.demo}
            value={demo}
            onChange={setDemo}
            testIdPrefix="lab-carousel-demo"
            options={[
              { value: 'carousel', label: t.demos.carousel },
              { value: 'sticky', label: t.demos.sticky },
            ]}
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <LabSegmented<Engine>
              label={copy.common.engine}
              value={engine}
              onChange={setEngineChoice}
              testIdPrefix="lab-carousel-engine"
              options={[
                { value: 'native', label: copy.common.native, disabled: nativeSupport === false },
                { value: 'fallback', label: copy.common.fallback },
              ]}
            />
            {engine === 'fallback' && demo === 'carousel' && (
              <span data-testid="lab-carousel-fallback-tag" className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                {t.fallbackTag}
              </span>
            )}
          </div>
          {demo === 'carousel'
            ? (
                <>
                  <LabSlider
                    id={`${baseId}-slides`}
                    label={t.slides}
                    value={slides}
                    min={3}
                    max={8}
                    step={1}
                    displayValue={String(slides)}
                    testId="lab-carousel-slides"
                    onChange={setSlides}
                  />
                  <p className="m-0 self-end font-mono text-xs text-muted-foreground" data-testid="lab-carousel-current" aria-live="polite">
                    {t.current(Math.min(current, slides), slides)}
                  </p>
                </>
              )
            : (
                <p className="m-0 font-mono text-xs text-muted-foreground sm:col-span-2" aria-live="polite">
                  {stuck ? t.stuck : t.notStuck}
                  {' · '}
                  {more ? t.more : '-'}
                </p>
              )}
        </ControlGrid>
      )}
    />
  );
}

const navButtonClass = 'inline-flex h-8 w-8 touch-manipulation items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40';

function edgeClass(side: 'start' | 'end'): string {
  return cn(
    'car-edge pointer-events-none sticky z-10 w-0 flex-none self-stretch',
    side === 'start' ? 'car-edge-start left-0 -me-3' : 'car-edge-end right-0 -ms-3',
    'before:absolute before:inset-y-0 before:w-8 before:opacity-0 before:transition-opacity before:duration-200 before:content-[\'\']',
    side === 'start'
      ? 'before:left-0 before:bg-linear-to-r before:from-card before:to-card/0'
      : 'before:right-0 before:bg-linear-to-l before:from-card before:to-card/0',
  );
}
