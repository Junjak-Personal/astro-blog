import type { RefObject } from 'react';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/** False on the server and during hydration, true on the client after mount. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

function subscribeMedia(query: string, callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia)
    return () => {};
  const list = window.matchMedia(query);
  list.addEventListener('change', callback);
  return () => list.removeEventListener('change', callback);
}

export function useIsMobile(): boolean {
  const subscribe = useCallback((callback: () => void) => subscribeMedia('(max-width: 639px)', callback), []);
  return useSyncExternalStore(
    subscribe,
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 639px)').matches : false),
    () => false,
  );
}

function subscribeResize(callback: () => void) {
  if (typeof window === 'undefined')
    return () => {};
  window.addEventListener('resize', callback);
  return () => window.removeEventListener('resize', callback);
}

export function useDevicePixelRatio(): number {
  return useSyncExternalStore(
    subscribeResize,
    () => (typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1),
    () => 1,
  );
}

export function useReducedMotion(): boolean {
  const subscribe = useCallback((callback: () => void) => subscribeMedia('(prefers-reduced-motion: reduce)', callback), []);
  return useSyncExternalStore(
    subscribe,
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false),
    () => false,
  );
}

function subscribeDark(callback: () => void) {
  if (typeof document === 'undefined')
    return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  return () => observer.disconnect();
}

/** Follows the `.dark` class the site toggles on the root element. */
export function useDarkMode(): boolean {
  return useSyncExternalStore(
    subscribeDark,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );
}

/** True only while the element is on screen and the tab is visible, so animation loops can pause. */
export function useLabVisibility(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined')
      return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '80px 0px', threshold: 0.01 },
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

/** Width of an element in CSS pixels, rounded down, updated with a ResizeObserver. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element)
      return;
    const measure = () => setWidth(Math.floor(element.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
