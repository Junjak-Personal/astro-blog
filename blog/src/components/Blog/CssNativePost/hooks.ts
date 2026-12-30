import type { RefObject } from 'react';
import { useEffect, useState, useSyncExternalStore } from 'react';

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia)
    return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === 'undefined' || !window.matchMedia)
    return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
}

export interface LabVisibilityState {
  /** True once the container approached the viewport. */
  hasEntered: boolean;
  /** True only while the lab intersects the viewport and the tab is visible. */
  isActive: boolean;
}

/** Same contract as the Shader3DPost hook: pause work while the lab is off screen. */
export function useLabVisibility(ref: RefObject<HTMLElement | null>): LabVisibilityState {
  const [hasEntered, setHasEntered] = useState(false);
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEntered(true);
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setInView(visible);
        if (visible)
          setHasEntered(true);
      },
      { rootMargin: '60px 0px', threshold: 0.01 },
    );
    observer.observe(el);

    const onVisibility = () => setTabVisible(document.visibilityState !== 'hidden');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ref]);

  return { hasEntered, isActive: inView && tabVisible };
}

export function safeSetPointerCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  }
  catch {
    // Synthetic pointers and already released pointers throw on some engines.
  }
}

export function safeReleasePointerCapture(el: Element, pointerId: number): void {
  try {
    if (el.hasPointerCapture(pointerId))
      el.releasePointerCapture(pointerId);
  }
  catch {
    // Release race.
  }
}

export interface ElementSize {
  width: number;
  height: number;
}

/** Tracks the content box of an element. Returns zeros until the first measurement. */
export function useElementSize(ref: RefObject<HTMLElement | SVGElement | null>): ElementSize {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined')
      return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((prev) => (Math.round(prev.width) === Math.round(width) && Math.round(prev.height) === Math.round(height)
        ? prev
        : { width: Math.round(width), height: Math.round(height) }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
