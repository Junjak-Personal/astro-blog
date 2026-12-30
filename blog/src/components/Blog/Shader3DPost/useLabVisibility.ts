import type { RefObject } from 'react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';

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

function getReducedMotionServerSnapshot() {
  return false;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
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

function getThemeServerSnapshot(): 'dark' | 'light' {
  return 'dark';
}

export function useSiteTheme(): 'dark' | 'light' {
  return useSyncExternalStore(subscribeTheme, getThemeSnapshot, getThemeServerSnapshot);
}

export interface LabVisibilityState {
  /** True once the container approaches the viewport; keeps WebGL mounted cleanly. */
  hasEntered: boolean;
  /** True only while intersecting viewport and document is visible. */
  isActive: boolean;
}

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
      { rootMargin: '260px 0px', threshold: 0 },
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

export function getOptimalWebGLDpr(desktopCap = 2, mobileCap = 1.5): number {
  if (typeof window === 'undefined')
    return 1;
  const raw = window.devicePixelRatio || 1;
  const cap = isMobileOrCoarseDevice() ? mobileCap : desktopCap;
  return Math.min(raw, cap);
}

export function safeSetPointerCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  }
  catch {
    // Ignore when pointer is synthetic or already released (iOS Safari quirk)
  }
}

export function safeReleasePointerCapture(el: Element, pointerId: number): void {
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  }
  catch {
    // Ignore release race
  }
}

export function createSafeWebGLRenderer(
  canvas: HTMLCanvasElement,
  options?: {
    antialias?: boolean;
    alpha?: boolean;
    preserveDrawingBuffer?: boolean;
    desktopDprCap?: number;
    mobileDprCap?: number;
  },
): THREE.WebGLRenderer | null {
  try {
    const mobile = isMobileOrCoarseDevice();
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: options?.antialias ?? true,
      alpha: options?.alpha ?? false,
      powerPreference: mobile ? 'default' : 'high-performance',
      preserveDrawingBuffer: options?.preserveDrawingBuffer ?? false,
    });
    renderer.setPixelRatio(
      getOptimalWebGLDpr(options?.desktopDprCap ?? 2, options?.mobileDprCap ?? 1.5),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    return renderer;
  }
  catch {
    return null;
  }
}
