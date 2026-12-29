import { Flame, Info, Play, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import { LabFrame } from './LabFrame';
import { labButtonClass } from './labStyles';
import './motion-labs.css';

const DECK_CARDS = [
  { id: 'c1', tag: '01', title: 'Scroll Timeline', detail: 'scroll(block) · 0% → 100%' },
  { id: 'c2', tag: '02', title: 'View Timeline', detail: 'view(block) · entry → exit' },
  { id: 'c3', tag: '03', title: 'Compositor Thread', detail: 'transform + opacity only' },
  { id: 'c4', tag: '04', title: 'Zero Main-Thread', detail: 'Survives 60ms JS stall' },
  { id: 'c5', tag: '05', title: 'Range Keyframes', detail: 'entry 0% / contain / exit 100%' },
  { id: 'c6', tag: '06', title: 'Feature Gate', detail: '@supports (animation-timeline)' },
] as const;

function burnMainThread(ms: number): void {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Intentional synchronous CPU spin to simulate heavy JS layout/render jank
  }
}

function subscribeNoop(): () => void {
  return () => {};
}

function getSdaSupportSnapshot(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function')
    return false;
  return CSS.supports('(animation-timeline: view()) and (animation-range: entry)')
    && CSS.supports('animation-timeline: scroll()');
}

function getSdaServerSnapshot(): boolean {
  return true;
}

export function ScrollChoreographyLab() {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const jsCardListRef = useRef<(HTMLDivElement | null)[]>([]);
  const cssCardListRef = useRef<(HTMLDivElement | null)[]>([]);
  const jsProgressRef = useRef<HTMLDivElement>(null);
  const cssProgressFallbackRef = useRef<HTMLDivElement>(null);
  const cssHeroFallbackRef = useRef<HTMLDivElement>(null);
  const jsHeroRef = useRef<HTMLDivElement>(null);

  const [jankEnabled, setJankEnabled] = useState(false);
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [forceMotion, setForceMotion] = useState(false);
  const supportsSda = useSyncExternalStore(subscribeNoop, getSdaSupportSnapshot, getSdaServerSnapshot);
  const [scrollPct, setScrollPct] = useState(0);
  const [jsFps, setJsFps] = useState(60);

  const jankRef = useRef(jankEnabled);
  jankRef.current = jankEnabled;
  const autoDirRef = useRef(1);

  // Measure live main-thread frame rate so users see JS thread drop under 60ms jank
  useEffect(() => {
    let rafId = 0;
    let frames = 0;
    let windowStart = performance.now();

    const loop = (now: number) => {
      if (document.visibilityState !== 'hidden') {
        frames += 1;
        if (now - windowStart >= 400) {
          const fps = Math.min(60, Math.round((frames * 1000) / (now - windowStart)));
          setJsFps(fps);
          frames = 0;
          windowStart = now;
        }

        if (jankRef.current && scrollerRef.current) {
          // Burn on RAF when jank is active so main-thread cadence drops to ~14fps
          burnMainThread(58);
        }
      }
      else {
        frames = 0;
        windowStart = now;
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Update JS-driven scroll track (right column) + fallback for unsupported browsers
  const syncJsTrack = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller)
      return;

    if (jankRef.current) {
      burnMainThread(60);
    }

    const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    const progress = Math.min(Math.max(scroller.scrollTop / maxScroll, 0), 1);
    setScrollPct(Math.round(progress * 100));

    if (jsProgressRef.current) {
      jsProgressRef.current.style.transform = `scaleX(${progress})`;
    }
    if (jsHeroRef.current) {
      const scale = 1 - progress * 0.16;
      const ty = -progress * 6;
      const opacity = 1 - progress * 0.28;
      jsHeroRef.current.style.transform = `scale(${scale.toFixed(3)}) translateY(${ty.toFixed(1)}px)`;
      jsHeroRef.current.style.opacity = opacity.toFixed(2);
    }

    const sr = scroller.getBoundingClientRect();
    const viewH = sr.height;

    jsCardListRef.current.forEach((card) => {
      if (!card)
        return;
      const cr = card.getBoundingClientRect();
      const centerRatio = (cr.top + cr.height * 0.5 - sr.top) / Math.max(1, viewH);
      const distFromMid = Math.abs(centerRatio - 0.52);
      const vis = Math.max(0, Math.min(1, 1 - Math.max(0, distFromMid - 0.18) * 2.2));
      const scale = 0.9 + vis * 0.1;
      const ty = centerRatio < 0.5 ? -(1 - vis) * 18 : (1 - vis) * 22;
      card.style.opacity = (0.18 + vis * 0.82).toFixed(2);
      card.style.transform = `translateY(${ty.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    });

    // Fallback when native CSS Scroll-Driven Animations are unsupported (e.g. older iOS Safari / WebKit)
    if (!supportsSda) {
      if (cssProgressFallbackRef.current) {
        cssProgressFallbackRef.current.style.transform = `scaleX(${progress})`;
      }
      if (cssHeroFallbackRef.current) {
        const scale = 1 - progress * 0.16;
        const ty = -progress * 6;
        const opacity = 1 - progress * 0.28;
        cssHeroFallbackRef.current.style.transform = `scale(${scale.toFixed(3)}) translateY(${ty.toFixed(1)}px)`;
        cssHeroFallbackRef.current.style.opacity = opacity.toFixed(2);
      }
      cssCardListRef.current.forEach((card) => {
        if (!card)
          return;
        const cr = card.getBoundingClientRect();
        const centerRatio = (cr.top + cr.height * 0.5 - sr.top) / Math.max(1, viewH);
        const distFromMid = Math.abs(centerRatio - 0.52);
        const vis = Math.max(0, Math.min(1, 1 - Math.max(0, distFromMid - 0.18) * 2.2));
        card.style.opacity = (0.2 + vis * 0.8).toFixed(2);
        card.style.transform = `scale(${(0.92 + vis * 0.08).toFixed(3)})`;
      });
    }
  }, [supportsSda]);

  useEffect(() => {
    syncJsTrack();
  }, [syncJsTrack]);

  // Auto-scroll demo for quick hands-free comparison
  useEffect(() => {
    if (!autoScrolling)
      return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const scroller = scrollerRef.current;
      if (!scroller)
        return;
      const dt = Math.min((now - lastTs) / 1000, 0.08);
      lastTs = now;
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const next = scroller.scrollTop + autoDirRef.current * 145 * dt;
      if (next >= maxScroll) {
        scroller.scrollTop = maxScroll;
        autoDirRef.current = -1;
      }
      else if (next <= 0) {
        scroller.scrollTop = 0;
        autoDirRef.current = 1;
      }
      else {
        scroller.scrollTop = next;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoScrolling]);

  return (
    <LabFrame
      index="LAB 05"
      title="Off-Main-Thread Scroll Choreography vs JS Scroll"
      testId="motion-lab-scroll"
      forceMotion={forceMotion}
      toolbar={(
        <>
          <button
            type="button"
            data-testid="scroll-jank-toggle"
            className={cn(
              labButtonClass(jankEnabled),
              jankEnabled && 'border-rose-500/70 bg-rose-500/15 text-rose-600 dark:text-rose-400',
            )}
            onClick={() => {
              setForceMotion(true);
              setJankEnabled((v) => !v);
            }}
          >
            <Flame className="size-3.5" />
            <span>{`60ms Jank ${jankEnabled ? 'ON' : 'OFF'}`}</span>
          </button>
          <button
            type="button"
            data-testid="scroll-auto-toggle"
            className={labButtonClass(autoScrolling)}
            onClick={() => {
              setForceMotion(true);
              setAutoScrolling((v) => !v);
            }}
          >
            {autoScrolling ? <Square className="size-3" /> : <Play className="size-3" />}
            <span>{autoScrolling ? 'Stop' : 'Auto-Scroll'}</span>
          </button>
        </>
      )}
      footer={(
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              CSS SDA:
              {' '}
              <strong className={supportsSda ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                {supportsSda ? 'native compositor' : 'fallback (unsupported)'}
              </strong>
            </span>
            <span>
              scroll:
              {' '}
              <strong className="text-foreground">{`${scrollPct}%`}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              data-testid="scroll-fps-readout"
              className={jankEnabled ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}
            >
              {`main-thread: ~${jsFps} fps`}
            </span>
          </div>
        </>
      )}
    >
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>
            60ms Jank를 켠 상태로 아래 영역을 직접 휠/터치 스크롤해 좌(Compositor)·우(JS) 스레드 차이를 비교하세요.
          </span>
        </div>

        {!supportsSda && (
          <div
            role="status"
            data-testid="scroll-sda-fallback-notice"
            className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-snug text-amber-800 dark:text-amber-200"
          >
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              현재 브라우저는 CSS
              {' '}
              <code>animation-timeline: scroll()/view()</code>
              {' '}
              를 완전 지원하지 않아(예: 구버전 iOS Safari)
              좌측 트랙도 점진적 폴백으로 동작합니다. 최신 Chromium·Safari 26+에서 컴포지터 스레드 차이를 직접 확인할 수 있습니다.
            </span>
          </div>
        )}

        {/* Single shared scrollport driving BOTH columns simultaneously */}
        <div
          ref={scrollerRef}
          data-testid="scroll-stage"
          onScroll={() => {
            if (!forceMotion)
              setForceMotion(true);
            syncJsTrack();
          }}
          className="ml-sda-scroller relative h-[280px] w-full overflow-y-auto overscroll-contain rounded-md border border-border bg-muted/20 sm:h-[320px]"
        >
          {/* Sticky dual headers & scroll-linked progress bars */}
          <div className="sticky top-0 z-10 grid grid-cols-2 border-b border-border bg-card/95 backdrop-blur-sm">
            {/* Left: CSS scroll() */}
            <div className="min-w-0 border-r border-border px-2 py-2 sm:px-2.5">
              <div ref={cssHeroFallbackRef} className="ml-sda-hero flex items-center justify-between gap-1">
                <span className="truncate font-mono text-[10px] font-semibold text-emerald-600 sm:text-[11px] dark:text-emerald-400">
                  CSS scroll() / view()
                </span>
                <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                  compositor
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  ref={cssProgressFallbackRef}
                  data-testid="scroll-css-progress"
                  aria-hidden="true"
                  className="ml-sda-progress-bar h-full w-full origin-left bg-emerald-500"
                />
              </div>
            </div>

            {/* Right: JS scroll listener */}
            <div className="min-w-0 px-2 py-2 sm:px-2.5">
              <div ref={jsHeroRef} className="flex origin-left items-center justify-between gap-1">
                <span className="truncate font-mono text-[10px] font-semibold text-amber-600 sm:text-[11px] dark:text-amber-400">
                  JS scroll listener
                </span>
                <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                  main thread
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  ref={jsProgressRef}
                  data-testid="scroll-js-progress"
                  aria-hidden="true"
                  style={{ transform: 'scaleX(0)' }}
                  className="h-full w-full origin-left bg-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Synchronized card decks */}
          <div className="grid grid-cols-2">
            {/* Left column: Pure CSS view() timeline cards */}
            <div className="min-w-0 space-y-2.5 border-r border-border p-2 pb-12 pt-3 sm:space-y-3 sm:p-2.5 sm:pt-4">
              {DECK_CARDS.map((card, idx) => (
                <div
                  key={`css-${card.id}`}
                  ref={(el) => {
                    cssCardListRef.current[idx] = el;
                  }}
                  className="ml-sda-card rounded-md border border-emerald-500/35 bg-card p-2 shadow-sm sm:p-2.5"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                    <span>{card.tag}</span>
                    <span>CSS</span>
                  </div>
                  <div className="mt-1 break-words text-[11px] font-semibold leading-snug text-foreground sm:text-xs">{card.title}</div>
                  <div className="mt-0.5 break-words font-mono text-[9px] leading-tight text-muted-foreground sm:text-[10px]">{card.detail}</div>
                </div>
              ))}
            </div>

            {/* Right column: JS scroll-driven cards */}
            <div className="min-w-0 space-y-2.5 p-2 pb-12 pt-3 sm:space-y-3 sm:p-2.5 sm:pt-4">
              {DECK_CARDS.map((card, idx) => (
                <div
                  key={`js-${card.id}`}
                  ref={(el) => {
                    jsCardListRef.current[idx] = el;
                  }}
                  className="rounded-md border border-amber-500/35 bg-card p-2 shadow-sm sm:p-2.5"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-amber-600 dark:text-amber-400">
                    <span>{card.tag}</span>
                    <span>JS</span>
                  </div>
                  <div className="mt-1 break-words text-[11px] font-semibold leading-snug text-foreground sm:text-xs">{card.title}</div>
                  <div className="mt-0.5 break-words font-mono text-[9px] leading-tight text-muted-foreground sm:text-[10px]">{card.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </LabFrame>
  );
}
