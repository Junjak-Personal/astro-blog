import type { RefObject } from 'react';
import type { ReactiveCore, Readable } from './reactiveCore';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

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

/** Subscribes to a media query. `serverValue` is what the server render and hydration assume. */
export function useMediaQuery(query: string, serverValue: boolean): boolean {
  const subscribe = useCallback((callback: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia)
      return () => {};
    const list = window.matchMedia(query);
    list.addEventListener('change', callback);
    return () => list.removeEventListener('change', callback);
  }, [query]);
  const getSnapshot = useCallback(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : serverValue), [query, serverValue]);
  return useSyncExternalStore(subscribe, getSnapshot, () => serverValue);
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

/**
 * Bridges a signal graph into React. An effect inside the graph re-reads the node and tells React
 * to read the snapshot again, which is how signal adapters for React work in general.
 */
export function useSignalValue<T>(core: ReactiveCore, node: Readable<T>): T {
  const subscribe = useCallback((onChange: () => void) => {
    let first = true;
    const handle = core.effect(() => {
      try {
        node.get();
      }
      catch {
        // The node caches its error; the snapshot read below rethrows or maps it.
      }
      if (first)
        first = false;
      else
        onChange();
    });
    return () => handle.dispose();
  }, [core, node]);
  const getSnapshot = useCallback(() => node.peek(), [node]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
