import type { RefObject } from 'react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia)
    return () => {};
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === 'undefined' || !window.matchMedia)
    return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
}

/** True only while the element intersects the viewport and the tab is visible. Loops pause otherwise. */
export function useLabVisibility(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '60px 0px', threshold: 0.01 },
    );
    observer.observe(element);
    const onVisibility = () => setTabVisible(document.visibilityState !== 'hidden');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ref]);

  return inView && tabVisible;
}

/** Width of an element in CSS pixels, or `fallback` until it has been measured. */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined')
      return;
    const measure = () => setWidth(Math.round(element.getBoundingClientRect().width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/* -------------------------------------------------------------------------------------------------
 * Canvas colours follow the page theme. The tokens are `h s l` triples, so they are read once and
 * re-read when the `dark` class on <html> flips.
 * ---------------------------------------------------------------------------------------------- */

export interface Palette {
  dark: boolean;
  fg: (alpha: number) => string;
  muted: (alpha: number) => string;
  accent: (alpha: number) => string;
  /** A second hue used to set the target apart from the reconstruction. */
  warm: (alpha: number) => string;
  font: string;
}

export function readPalette(element: HTMLElement): Palette {
  const style = getComputedStyle(element);
  const fg = style.getPropertyValue('--foreground').trim() || '240 10% 3.9%';
  const muted = style.getPropertyValue('--muted-foreground').trim() || '240 3.8% 46.1%';
  const dark = document.documentElement.classList.contains('dark');
  const accent = dark ? '52 211 153' : '5 150 105';
  const warm = dark ? '251 191 36' : '217 119 6';
  return {
    dark,
    fg: (a) => `hsl(${fg} / ${a})`,
    muted: (a) => `hsl(${muted} / ${a})`,
    accent: (a) => `rgb(${accent} / ${a})`,
    warm: (a) => `rgb(${warm} / ${a})`,
    font: style.fontFamily || 'sans-serif',
  };
}

export function useCanvasPalette(ref: RefObject<HTMLElement | null>, onChange: () => void): RefObject<Palette | null> {
  const paletteRef = useRef<Palette | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element)
      return;
    paletteRef.current = readPalette(element);
    const observer = new MutationObserver(() => {
      paletteRef.current = readPalette(element);
      onChangeRef.current();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => observer.disconnect();
  }, [ref]);

  return paletteRef;
}

/* -------------------------------------------------------------------------------------------------
 * A canvas that only runs its animation loop while something needs to move.
 * ---------------------------------------------------------------------------------------------- */

interface StageLoopOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** The loop runs only while this is true (on screen, tab in front). */
  active: boolean;
  /** Advances the simulation by `dt` seconds and answers whether another frame is needed. */
  step: (dt: number) => boolean;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

const MAX_DPR = 2;
const MAX_STEP_SECONDS = 0.05;

/** Returns `requestFrame`, which paints once (and keeps going while `step` asks for more). */
export function useStageLoop({ canvasRef, active, step, draw }: StageLoopOptions): () => void {
  const stepRef = useRef(step);
  const drawRef = useRef(draw);
  const activeRef = useRef(active);
  const loopRef = useRef({ raf: 0, last: 0, width: 0, height: 0, dpr: 1 });

  useEffect(() => {
    stepRef.current = step;
    drawRef.current = draw;
  });

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const state = loopRef.current;
    if (!canvas || state.width === 0 || state.height === 0)
      return;
    const ctx = canvas.getContext('2d');
    if (!ctx)
      return;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, state.width, state.height);
    drawRef.current(ctx, state.width, state.height);
  }, [canvasRef]);

  const tick = useCallback((now: number) => {
    const state = loopRef.current;
    state.raf = 0;
    const dt = state.last ? Math.min((now - state.last) / 1000, MAX_STEP_SECONDS) : 0;
    state.last = now;
    const more = stepRef.current(dt);
    paint();
    if (more && activeRef.current)
      state.raf = requestAnimationFrame(tick);
    else
      state.last = 0;
  }, [paint]);

  const requestFrame = useCallback(() => {
    const state = loopRef.current;
    if (state.raf || !activeRef.current)
      return;
    state.raf = requestAnimationFrame(tick);
  }, [tick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas)
      return;
    const state = loopRef.current;
    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      if (width === state.width && height === state.height && dpr === state.dpr)
        return;
      state.width = width;
      state.height = height;
      state.dpr = dpr;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      requestFrame();
    };
    resize();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      state.last = 0;
    };
  }, [canvasRef, requestFrame]);

  useEffect(() => {
    activeRef.current = active;
    const state = loopRef.current;
    if (active) {
      requestFrame();
    }
    else {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      state.last = 0;
    }
  }, [active, requestFrame]);

  return requestFrame;
}
