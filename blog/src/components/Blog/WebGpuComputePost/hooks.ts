import type { RefObject } from 'react';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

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

function emptySubscribe() {
  return () => {};
}

export function useIsHydrated(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
}

export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback((callback: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia)
      return () => {};
    const mq = window.matchMedia(query);
    mq.addEventListener('change', callback);
    return () => mq.removeEventListener('change', callback);
  }, [query]);
  const getSnapshot = useCallback(
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : serverValue),
    [query, serverValue],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => serverValue);
}

function subscribeTheme(callback: () => void) {
  if (typeof document === 'undefined')
    return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  });
  return () => observer.disconnect();
}

function getThemeSnapshot(): 'dark' | 'light' {
  if (typeof document === 'undefined')
    return 'dark';
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark'
    ? 'dark'
    : 'light';
}

export function useSiteTheme(): 'dark' | 'light' {
  return useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => 'dark');
}

export interface LabVisibilityState {
  hasEntered: boolean;
  isActive: boolean;
}

/**
 * Tracks whether a lab container has approached the viewport and is currently visible
 * in a foreground tab so rAF loops and GPU command submissions pause off-screen.
 */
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

    const mountObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEntered(true);
          mountObserver.disconnect();
        }
      },
      { rootMargin: '240px 0px', threshold: 0 },
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setInView(visible);
        if (visible)
          setHasEntered(true);
      },
      { rootMargin: '60px 0px', threshold: 0.01 },
    );

    mountObserver.observe(el);
    activeObserver.observe(el);

    const onVisibility = () => {
      setTabVisible(document.visibilityState !== 'hidden');
    };
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountObserver.disconnect();
      activeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ref]);

  return {
    hasEntered,
    isActive: inView && tabVisible,
  };
}

export function isMobileOrCoarseDevice(): boolean {
  if (typeof window === 'undefined')
    return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const narrow = window.innerWidth < 768;
  return coarse || narrow;
}

export function safeSetPointerCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  }
  catch {
    // Ignore synthetic pointers or iOS Safari capture races
  }
}

export function safeReleasePointerCapture(el: Element, pointerId: number): void {
  try {
    if (el.hasPointerCapture(pointerId))
      el.releasePointerCapture(pointerId);
  }
  catch {
    // Ignore release race
  }
}
