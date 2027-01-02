export type SpeculationEagerness = 'conservative' | 'moderate' | 'eager' | 'immediate';
export type SpeculationAction = 'prefetch' | 'prerender';

export interface WaterfallPhase {
  readonly id: 'dns' | 'tls' | 'html' | 'render';
  readonly durationMs: number;
  readonly completedBeforeClick: boolean;
  readonly remainingAtClickMs: number;
}

export interface SpeculationEvaluation {
  readonly eagerness: SpeculationEagerness;
  readonly action: SpeculationAction;
  readonly triggerDelayMs: number;
  readonly headStartMs: number;
  readonly coldTotalMs: number;
  readonly clickWaitMs: number;
  readonly savedMs: number;
  readonly memoryMb: number;
  readonly wasteRisk: 'low' | 'medium' | 'high';
  readonly phases: readonly WaterfallPhase[];
}

export interface SpeculationSupportInfo {
  readonly supportsSpeculationRules: boolean;
  readonly supportsNavigationApi: boolean;
}

const COLD_PHASES: readonly { readonly id: WaterfallPhase['id']; readonly durationMs: number }[] = [
  { id: 'dns', durationMs: 35 },
  { id: 'tls', durationMs: 45 },
  { id: 'html', durationMs: 180 },
  { id: 'render', durationMs: 220 },
];

export const COLD_NAVIGATION_TOTAL_MS = COLD_PHASES.reduce((acc, p) => acc + p.durationMs, 0);

/**
 * Computes waterfall progress and perceived click-to-render latency for a given
 * Speculation Rules eagerness level and user interaction timing.
 *
 * `hoverDurationMs`: how long the pointer hovered over the link before pointerdown.
 * `pointerDownToClickMs`: typical ~75ms gap between pointerdown and click release.
 */
export function evaluateSpeculation(
  eagerness: SpeculationEagerness,
  action: SpeculationAction,
  hoverDurationMs: number,
  pointerDownToClickMs = 75,
): SpeculationEvaluation {
  const clampedHover = Math.max(0, hoverDurationMs);
  const clampedDown = Math.max(0, pointerDownToClickMs);

  let triggerDelayMs = 0;
  let availableSpeculationMs = 0;

  if (eagerness === 'immediate') {
    triggerDelayMs = 0;
    // Speculated right after page load (plenty of lead time before click)
    availableSpeculationMs = COLD_NAVIGATION_TOTAL_MS + 100;
  }
  else if (eagerness === 'eager') {
    triggerDelayMs = 10;
    availableSpeculationMs = Math.max(0, clampedHover - triggerDelayMs) + clampedDown;
  }
  else if (eagerness === 'moderate') {
    triggerDelayMs = 200;
    availableSpeculationMs = Math.max(0, clampedHover - triggerDelayMs) + clampedDown;
  }
  else {
    // conservative starts only at pointerdown
    triggerDelayMs = clampedHover;
    availableSpeculationMs = clampedDown;
  }

  // Prefetch only prepares DNS + TLS + HTML response; rendering still happens at click time.
  const maxSpeculatableMs = action === 'prerender'
    ? COLD_NAVIGATION_TOTAL_MS
    : COLD_PHASES.filter((p) => p.id !== 'render').reduce((acc, p) => acc + p.durationMs, 0);

  const effectiveHeadStartMs = Math.min(availableSpeculationMs, maxSpeculatableMs);

  let budgetLeft = effectiveHeadStartMs;
  const phases: WaterfallPhase[] = COLD_PHASES.map((phase) => {
    if (action === 'prefetch' && phase.id === 'render') {
      return {
        id: phase.id,
        durationMs: phase.durationMs,
        completedBeforeClick: false,
        remainingAtClickMs: phase.durationMs,
      };
    }

    const covered = Math.min(phase.durationMs, Math.max(0, budgetLeft));
    budgetLeft -= covered;
    const remaining = Math.round(phase.durationMs - covered);
    return {
      id: phase.id,
      durationMs: phase.durationMs,
      completedBeforeClick: remaining === 0,
      remainingAtClickMs: remaining,
    };
  });

  const clickWaitMs = phases.reduce((acc, p) => acc + p.remainingAtClickMs, 0);
  const savedMs = COLD_NAVIGATION_TOTAL_MS - clickWaitMs;

  const baseMemory = action === 'prerender' ? 28 : 2.4;
  const concurrencyMultiplier: Record<SpeculationEagerness, number> = {
    conservative: 1,
    moderate: 1.4,
    eager: 2,
    immediate: 3.5,
  };
  const memoryMb = Math.round(baseMemory * concurrencyMultiplier[eagerness] * 10) / 10;

  const wasteRisk: SpeculationEvaluation['wasteRisk'] = eagerness === 'immediate'
    ? 'high'
    : eagerness === 'eager'
      ? 'medium'
      : 'low';

  return {
    eagerness,
    action,
    triggerDelayMs,
    headStartMs: Math.round(effectiveHeadStartMs),
    coldTotalMs: COLD_NAVIGATION_TOTAL_MS,
    clickWaitMs,
    savedMs,
    memoryMb,
    wasteRisk,
    phases,
  };
}

/**
 * Generates a standards-compliant `<script type="speculationrules">` document rule JSON snippet.
 * Excludes both bare and wildcard paths (`/logout` and `/logout/*`) so mutating endpoints
 * are never speculated.
 */
export function buildSpeculationRulesJson(
  eagerness: SpeculationEagerness,
  action: SpeculationAction,
): string {
  const rule = {
    tag: `docs-${action}-${eagerness}`,
    where: {
      and: [
        { href_matches: '/docs/*' },
        { not: { href_matches: '/logout' } },
        { not: { href_matches: '/logout/*' } },
        { not: { href_matches: '/admin' } },
        { not: { href_matches: '/admin/*' } },
        { not: { selector_matches: '.no-speculate' } },
      ],
    },
    eagerness,
  };

  return JSON.stringify({ [action]: [rule] }, null, 2);
}

export function detectSpeculationAndNavSupport(): SpeculationSupportInfo {
  const supportsSpeculationRules
    = typeof HTMLScriptElement !== 'undefined'
      && typeof HTMLScriptElement.supports === 'function'
      && HTMLScriptElement.supports('speculationrules');
  const supportsNavigationApi = typeof window !== 'undefined' && 'navigation' in window;
  return {
    supportsSpeculationRules,
    supportsNavigationApi,
  };
}

export type NavAbortMode = 'no-abort' | 'abort-signal';
export type NavRouteId = 'route-a' | 'route-b';

export interface NavRouteConfig {
  readonly id: NavRouteId;
  readonly path: string;
  readonly latencyMs: number;
  readonly payloadTag: string;
}

export const NAV_ROUTES: Record<NavRouteId, NavRouteConfig> = {
  'route-a': {
    id: 'route-a',
    path: '/reports/heavy-query',
    latencyMs: 1200,
    payloadTag: 'A (1200ms)',
  },
  'route-b': {
    id: 'route-b',
    path: '/profile/quick',
    latencyMs: 250,
    payloadTag: 'B (250ms)',
  },
};

export interface NavRequestRecord {
  readonly requestId: number;
  readonly routeId: NavRouteId;
  readonly path: string;
  readonly latencyMs: number;
  readonly startedAtMs: number;
  readonly status: 'pending' | 'committed' | 'aborted' | 'stale-overwrite';
  readonly finishedAtMs: number | null;
}

/**
 * Resolves an abortable simulated route fetch using a real `AbortSignal`.
 * When `signal` is provided and aborted before `latencyMs`, rejects immediately
 * with a `DOMException('Navigation aborted', 'AbortError')`.
 */
export function simulateAbortableRouteFetch(
  routeId: NavRouteId,
  signal?: AbortSignal,
): Promise<NavRouteConfig> {
  const route = NAV_ROUTES[routeId];
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Navigation aborted', 'AbortError'));
      return;
    }

    const onAbort = () => {
      clearTimeout(timerId);
      reject(new DOMException('Navigation aborted', 'AbortError'));
    };

    const timerId = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(route);
    }, route.latencyMs);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
