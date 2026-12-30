import { useEffect, useState } from 'react';

type Probe = () => boolean;

function supports(property: string, value: string): boolean {
  try {
    return typeof CSS !== 'undefined' && CSS.supports(property, value);
  }
  catch {
    return false;
  }
}

function supportsSelector(selector: string): boolean {
  try {
    return typeof CSS !== 'undefined' && CSS.supports(`selector(${selector})`);
  }
  catch {
    return false;
  }
}

/** `@container style(...)` has no CSS.supports() form, so apply it to a throwaway element. */
function probeStyleQuery(): boolean {
  if (typeof document === 'undefined')
    return false;
  const style = document.createElement('style');
  style.textContent = '@container style(--cn-probe: 1) { .cn-probe-child { --cn-hit: 1; } }';
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;--cn-probe:1';
  const child = document.createElement('span');
  child.className = 'cn-probe-child';
  host.append(child);
  document.head.append(style);
  document.body.append(host);
  const hit = getComputedStyle(child).getPropertyValue('--cn-hit').trim() === '1';
  host.remove();
  style.remove();
  return hit;
}

/**
 * Every probe used by the labs. Each one asks the running browser instead of trusting a table,
 * so the badges stay correct for versions that ship after this post.
 */
export const PROBES = {
  anchorName: () => supports('anchor-name', '--a'),
  positionArea: () => supports('position-area', 'block-end span-inline-end'),
  tryFallbacks: () => supports('position-try-fallbacks', 'flip-block, flip-inline'),
  anchorSize: () => supports('width', 'anchor-size(width)'),
  popover: () => typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype,
  popoverHint: () => {
    if (typeof document === 'undefined' || !('popover' in HTMLElement.prototype))
      return false;
    const el = document.createElement('div');
    el.setAttribute('popover', 'hint');
    return (el as HTMLElement & { popover?: string }).popover === 'hint';
  },
  interestFor: () => typeof HTMLButtonElement !== 'undefined' && 'interestForElement' in HTMLButtonElement.prototype,
  allowDiscrete: () => supports('transition-behavior', 'allow-discrete'),
  overlay: () => supports('overlay', 'auto'),
  startingStyle: () => typeof (globalThis as { CSSStartingStyleRule?: unknown }).CSSStartingStyleRule !== 'undefined',
  interpolateSize: () => supports('interpolate-size', 'allow-keywords'),
  calcSize: () => supports('width', 'calc-size(auto, size)'),
  detailsContent: () => supportsSelector('::details-content'),
  dialogClosedby: () => typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype,
  siblingIndex: () => supports('top', 'calc(sibling-index() * 1px)'),
  styleQuery: probeStyleQuery,
  ifFunction: () => supports('color', 'if(style(--x: 1): red; else: blue)'),
  attrType: () => supports('width', 'calc(attr(data-x type(<number>), 0) * 1px)'),
  scrollMarker: () => supportsSelector('::scroll-marker') && supports('scroll-marker-group', 'after'),
  scrollButton: () => supportsSelector('::scroll-button(inline-end)'),
  scrollState: () => supports('container-type', 'scroll-state'),
  cornerShape: () => supports('corner-shape', 'squircle'),
  superellipse: () => supports('corner-shape', 'superellipse(1.5)'),
  shapeFunction: () => supports('clip-path', 'shape(from 0px 0px, line to 10px 10px, close)'),
} satisfies Record<string, Probe>;

export type ProbeId = keyof typeof PROBES;

export type SupportMap<K extends ProbeId> = Record<K, boolean | null>;

/** Runs the probes after mount. Values are `null` during SSR and the first client render. */
export function useFeatureSupport<K extends ProbeId>(ids: readonly K[]): SupportMap<K> {
  const [map, setMap] = useState<SupportMap<K>>(() => Object.fromEntries(ids.map((id) => [id, null])) as SupportMap<K>);
  useEffect(() => {
    setMap(Object.fromEntries(ids.map((id) => [id, PROBES[id]()])) as SupportMap<K>);
    // The id list is a module-level constant in every lab.
  }, [ids]);
  return map;
}

export function allSupported(map: Record<string, boolean | null>, ids: readonly string[]): boolean | null {
  const values = ids.map((id) => map[id]);
  if (values.includes(null))
    return null;
  return values.every(Boolean);
}
