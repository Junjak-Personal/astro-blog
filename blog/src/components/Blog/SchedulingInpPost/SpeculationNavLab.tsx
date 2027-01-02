import type {
  NavAbortMode,
  NavRequestRecord,
  NavRouteId,
  SpeculationAction,
  SpeculationEagerness,
  SpeculationSupportInfo,
} from './speculationNavModel';
import type { LabLocale, OptionItem } from './types';
import { Check, Copy, Link2, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from './hooks';
import { SCHED_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented, LabTabs } from './LabFrame';
import {
  buildSpeculationRulesJson,
  detectSpeculationAndNavSupport,
  evaluateSpeculation,
  NAV_ROUTES,
  simulateAbortableRouteFetch,
} from './speculationNavModel';

type SpecNavTab = 'speculation' | 'navigation';

let cachedSupport: SpeculationSupportInfo | null = null;
function subscribeNoop() {
  return () => {};
}
function getClientSupport(): SpeculationSupportInfo {
  if (!cachedSupport)
    cachedSupport = detectSpeculationAndNavSupport();
  return cachedSupport;
}
function getServerSupport(): SpeculationSupportInfo | null {
  return null;
}
function useSpecNavSupport(): SpeculationSupportInfo | null {
  return useSyncExternalStore(subscribeNoop, getClientSupport, getServerSupport);
}

interface SpeculationNavLabProps {
  locale: LabLocale;
}

const DEMO_LINKS = [
  { id: 'scheduling', path: '/docs/scheduling', label: '/docs/scheduling' },
  { id: 'workers', path: '/docs/workers', label: '/docs/workers' },
  { id: 'inp-field', path: '/docs/inp-field', label: '/docs/inp-field' },
] as const;

export function SpeculationNavLab({ locale }: SpeculationNavLabProps) {
  const copy = SCHED_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const baseId = useId();
  const support = useSpecNavSupport();

  const [tab, setTab] = useState<SpecNavTab>('speculation');

  // Part A: Speculation Rules state
  const [eagerness, setEagerness] = useState<SpeculationEagerness>('moderate');
  const [action, setAction] = useState<SpeculationAction>('prerender');
  const [selectedLink, setSelectedLink] = useState<string>(DEMO_LINKS[0].path);
  const [hoverMs, setHoverMs] = useState(280);
  const [copied, setCopied] = useState(false);
  const hoverStartRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Part B: Navigation API & AbortSignal state
  const [abortMode, setAbortMode] = useState<NavAbortMode>('no-abort');
  const [intendedRoute, setIntendedRoute] = useState<NavRouteId | null>(null);
  const [renderedRoute, setRenderedRoute] = useState<NavRouteId | null>(null);
  const [requestLogs, setRequestLogs] = useState<readonly NavRequestRecord[]>([]);
  const [staleBugDetected, setStaleBugDetected] = useState(false);

  const reqSeqRef = useRef(0);
  const raceOriginRef = useRef<number | null>(null);
  const intendedRouteRef = useRef<NavRouteId | null>(null);
  const activeControllerRef = useRef<AbortController | null>(null);
  const allControllersRef = useRef<Set<AbortController>>(new Set());
  const raceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const controllers = allControllersRef.current;
    return () => {
      if (copyTimerRef.current !== null)
        window.clearTimeout(copyTimerRef.current);
      if (raceTimerRef.current !== null)
        window.clearTimeout(raceTimerRef.current);
      for (const ctrl of controllers)
        ctrl.abort();
      controllers.clear();
    };
  }, []);

  const tabOptions = useMemo<readonly OptionItem<SpecNavTab>[]>(
    () => [
      { value: 'speculation', label: copy.speculationNav.tabSpeculation },
      { value: 'navigation', label: copy.speculationNav.tabNavigation },
    ],
    [copy.speculationNav.tabSpeculation, copy.speculationNav.tabNavigation],
  );

  const eagernessOptions = useMemo<readonly OptionItem<SpeculationEagerness>[]>(
    () => [
      { value: 'conservative', label: 'conservative' },
      { value: 'moderate', label: 'moderate' },
      { value: 'eager', label: 'eager' },
      { value: 'immediate', label: 'immediate' },
    ],
    [],
  );

  const actionOptions = useMemo<readonly OptionItem<SpeculationAction>[]>(
    () => [
      { value: 'prefetch', label: copy.speculationNav.actions.prefetch },
      { value: 'prerender', label: copy.speculationNav.actions.prerender },
    ],
    [copy.speculationNav.actions],
  );

  const abortModeOptions = useMemo<readonly OptionItem<NavAbortMode>[]>(
    () => [
      { value: 'no-abort', label: copy.speculationNav.modeNoAbort },
      { value: 'abort-signal', label: copy.speculationNav.modeAbortSignal },
    ],
    [copy.speculationNav.modeNoAbort, copy.speculationNav.modeAbortSignal],
  );

  const evaluation = useMemo(
    () => evaluateSpeculation(eagerness, action, hoverMs),
    [eagerness, action, hoverMs],
  );

  const rulesJson = useMemo(
    () => buildSpeculationRulesJson(eagerness, action),
    [eagerness, action],
  );

  function handleLinkPointerEnter(path: string) {
    hoverStartRef.current = performance.now();
    setSelectedLink(path);
  }

  function handleLinkClick(path: string) {
    const elapsed = hoverStartRef.current !== null
      ? Math.min(600, Math.round(performance.now() - hoverStartRef.current))
      : 40;
    hoverStartRef.current = null;
    setSelectedLink(path);
    setHoverMs(elapsed);
  }

  function handleSimulateHoverClick() {
    setHoverMs(280);
  }

  async function handleCopyJson() {
    try {
      await navigator.clipboard.writeText(rulesJson);
      setCopied(true);
      if (copyTimerRef.current !== null)
        window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(setCopied, 1500, false);
    }
    catch {
      setCopied(false);
    }
  }

  function cancelAllNavRequests() {
    if (raceTimerRef.current !== null) {
      window.clearTimeout(raceTimerRef.current);
      raceTimerRef.current = null;
    }
    for (const ctrl of allControllersRef.current)
      ctrl.abort();
    allControllersRef.current.clear();
    activeControllerRef.current = null;
  }

  function triggerNavigation(routeId: NavRouteId, modeOverride?: NavAbortMode) {
    const effectiveMode = modeOverride ?? abortMode;
    const now = performance.now();
    if (raceOriginRef.current === null)
      raceOriginRef.current = now;

    const startedAtMs = Math.round(now - raceOriginRef.current);
    const requestId = ++reqSeqRef.current;
    const route = NAV_ROUTES[routeId];

    intendedRouteRef.current = routeId;
    setIntendedRoute(routeId);

    if (effectiveMode === 'abort-signal' && activeControllerRef.current) {
      activeControllerRef.current.abort();
    }

    const controller = new AbortController();
    allControllersRef.current.add(controller);
    if (effectiveMode === 'abort-signal')
      activeControllerRef.current = controller;

    setRequestLogs((prev) => [
      {
        requestId,
        routeId,
        path: route.path,
        latencyMs: route.latencyMs,
        startedAtMs,
        status: 'pending',
        finishedAtMs: null,
      },
      ...prev.slice(0, 7),
    ]);

    const signalToPass = effectiveMode === 'abort-signal' ? controller.signal : undefined;

    void simulateAbortableRouteFetch(routeId, signalToPass)
      .then((resolved) => {
        allControllersRef.current.delete(controller);
        const finishedAtMs = raceOriginRef.current !== null
          ? Math.round(performance.now() - raceOriginRef.current)
          : resolved.latencyMs;

        const isStaleOverwrite = intendedRouteRef.current !== resolved.id;
        setRenderedRoute(resolved.id);
        if (isStaleOverwrite)
          setStaleBugDetected(true);
        else if (effectiveMode === 'abort-signal')
          setStaleBugDetected(false);

        setRequestLogs((prev) =>
          prev.map((rec) =>
            rec.requestId === requestId
              ? {
                  ...rec,
                  status: isStaleOverwrite ? 'stale-overwrite' : 'committed',
                  finishedAtMs,
                }
              : rec,
          ),
        );
      })
      .catch((err) => {
        allControllersRef.current.delete(controller);
        if (err instanceof DOMException && err.name === 'AbortError') {
          const finishedAtMs = raceOriginRef.current !== null
            ? Math.round(performance.now() - raceOriginRef.current)
            : 0;
          setRequestLogs((prev) =>
            prev.map((rec) =>
              rec.requestId === requestId
                ? { ...rec, status: 'aborted', finishedAtMs }
                : rec,
            ),
          );
        }
      });
  }

  function handleRunRace() {
    cancelAllNavRequests();
    raceOriginRef.current = performance.now();
    setStaleBugDetected(false);
    setRenderedRoute(null);
    setRequestLogs([]);

    triggerNavigation('route-a', abortMode);
    raceTimerRef.current = window.setTimeout(() => {
      triggerNavigation('route-b', abortMode);
    }, 120);
  }

  function handleReset() {
    cancelAllNavRequests();
    setEagerness('moderate');
    setAction('prerender');
    setHoverMs(280);
    setSelectedLink(DEMO_LINKS[0].path);
    raceOriginRef.current = null;
    intendedRouteRef.current = null;
    setIntendedRoute(null);
    setRenderedRoute(null);
    setRequestLogs([]);
    setStaleBugDetected(false);
  }

  const headerBadgeText = support
    ? tab === 'speculation'
      ? (support.supportsSpeculationRules ? copy.speculationNav.specSupported : copy.speculationNav.specFallback)
      : (support.supportsNavigationApi ? copy.speculationNav.navSupported : copy.speculationNav.navFallback)
    : null;

  const headerBadgeSupported = support
    ? (tab === 'speculation' ? support.supportsSpeculationRules : support.supportsNavigationApi)
    : false;

  return (
    <LabFrame
      locale={locale}
      badge={copy.speculationNav.badge}
      title={copy.speculationNav.title}
      hint={copy.speculationNav.hint}
      testId="sched-lab-speculation-nav"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      headerExtra={headerBadgeText && (
        <span
          data-testid="sched-specnav-support"
          className={cn(
            'rounded border px-2 py-0.5 font-mono text-[11px]',
            headerBadgeSupported
              ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-border bg-background text-muted-foreground',
          )}
        >
          {headerBadgeText}
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          <LabTabs
            label={copy.speculationNav.title}
            options={tabOptions}
            value={tab}
            onChange={setTab}
            testIdPrefix="sched-specnav-tab"
            idPrefix={baseId}
          />

          {tab === 'speculation'
            ? (
                <div
                  role="tabpanel"
                  aria-labelledby={`${baseId}-tab-speculation`}
                  data-testid="sched-spec-panel"
                  className="flex flex-col gap-3"
                >
                  {/* Interactive Hover/Click Mock Links */}
                  <div className="flex flex-col gap-2 rounded-md border border-border bg-card px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">{copy.speculationNav.linksLabel}</span>
                      <LabButton
                        testId="sched-spec-sim-hover"
                        onClick={handleSimulateHoverClick}
                        icon={<Play className="h-3 w-3" aria-hidden="true" />}
                      >
                        {copy.speculationNav.simulateHoverClick}
                      </LabButton>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DEMO_LINKS.map((link) => {
                        const active = selectedLink === link.path;
                        return (
                          <button
                            key={link.id}
                            type="button"
                            data-testid={`sched-spec-link-${link.id}`}
                            onPointerEnter={() => handleLinkPointerEnter(link.path)}
                            onFocus={() => handleLinkPointerEnter(link.path)}
                            onClick={() => handleLinkClick(link.path)}
                            className={cn(
                              'sched-ctl inline-flex items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs transition-colors',
                              active
                                ? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-border bg-background text-foreground hover:bg-accent',
                            )}
                          >
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{link.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-md border border-border bg-card px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">{copy.speculationNav.hoverElapsed}</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                        {hoverMs}
                        ms
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-card px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">{copy.speculationNav.clickWait}</div>
                      <div
                        data-testid="sched-spec-click-wait"
                        className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                      >
                        {evaluation.clickWaitMs}
                        ms
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-card px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">{copy.speculationNav.memoryCost}</div>
                      <div data-testid="sched-spec-memory" className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                        {evaluation.memoryMb.toFixed(1)}
                        {' '}
                        MB
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-card px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">{copy.speculationNav.wasteRisk}</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold">
                        {copy.speculationNav.wasteLevels[evaluation.wasteRisk]}
                      </div>
                    </div>
                  </div>

                  {/* Network / Render Waterfall */}
                  <div className="flex flex-col gap-2 rounded-md border border-border bg-card px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-foreground">{copy.speculationNav.waterfallTitle}</span>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-2 rounded-xs bg-emerald-500" aria-hidden="true" />
                          {copy.speculationNav.preloaded}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-2 rounded-xs bg-amber-500" aria-hidden="true" />
                          {copy.speculationNav.onClickWait}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      {evaluation.phases.map((phase) => {
                        const coveredMs = phase.durationMs - phase.remainingAtClickMs;
                        const coveredPct = Math.round((coveredMs / evaluation.coldTotalMs) * 100);
                        const remainPct = Math.round((phase.remainingAtClickMs / evaluation.coldTotalMs) * 100);
                        return (
                          <div key={phase.id} className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center gap-2 text-xs">
                            <span className="font-mono text-muted-foreground">{copy.speculationNav.phases[phase.id]}</span>
                            <div className="flex h-3.5 w-full overflow-hidden rounded bg-muted/50">
                              {coveredMs > 0 && (
                                <div
                                  style={{ width: `${Math.max(3, coveredPct)}%` }}
                                  className="h-full bg-emerald-500/85"
                                />
                              )}
                              {phase.remainingAtClickMs > 0 && (
                                <div
                                  style={{ width: `${Math.max(3, remainPct)}%` }}
                                  className="h-full bg-amber-500/80"
                                />
                              )}
                            </div>
                            <span className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                              {phase.remainingAtClickMs > 0 ? `+${phase.remainingAtClickMs}ms` : '0ms'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Generated Speculation Rules JSON */}
                  <div className="rounded-md border border-border bg-card">
                    <div className="flex items-center justify-between border-b border-border bg-muted/35 px-3 py-1.5 text-xs">
                      <span className="font-mono text-muted-foreground">{copy.speculationNav.rulesSnippetTitle}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyJson()}
                        data-testid="sched-spec-copy-json"
                        className="sched-ctl-sm inline-flex items-center gap-1 rounded border border-border bg-background px-2 text-xs text-foreground hover:bg-accent"
                      >
                        {copied ? <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                        <span>{copied ? copy.speculationNav.copiedJson : copy.speculationNav.copyJson}</span>
                      </button>
                    </div>
                    <pre
                      data-testid="sched-spec-json"
                      className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-foreground"
                    >
                      <code>{rulesJson}</code>
                    </pre>
                  </div>
                </div>
              )
            : (
                <div
                  role="tabpanel"
                  aria-labelledby={`${baseId}-tab-navigation`}
                  data-testid="sched-nav-panel"
                  className="flex flex-col gap-3"
                >
                  {/* Intended vs Rendered Status */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-md border border-border bg-card px-3 py-2.5">
                      <div className="text-[11px] text-muted-foreground">{copy.speculationNav.intendedRoute}</div>
                      <div data-testid="sched-nav-intended" className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                        {intendedRoute ? NAV_ROUTES[intendedRoute].path : '—'}
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-card px-3 py-2.5">
                      <div className="text-[11px] text-muted-foreground">{copy.speculationNav.renderedView}</div>
                      <div
                        data-testid="sched-nav-rendered"
                        className={cn(
                          'mt-0.5 font-mono text-sm font-semibold',
                          staleBugDetected
                            ? 'text-rose-600 dark:text-rose-400'
                            : renderedRoute
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-foreground',
                        )}
                      >
                        {renderedRoute ? NAV_ROUTES[renderedRoute].path : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Race Outcome Banner */}
                  {intendedRoute && renderedRoute && (
                    <div
                      data-testid="sched-nav-outcome"
                      className={cn(
                        'flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium',
                        staleBugDetected
                          ? 'border-rose-500/45 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                          : 'border-emerald-600/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
                      )}
                    >
                      {staleBugDetected
                        ? <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                        : <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      <span>
                        {staleBugDetected
                          ? copy.speculationNav.staleBugBadge
                          : copy.speculationNav.protectedBadge}
                      </span>
                    </div>
                  )}

                  {/* Request Log */}
                  <div className="sched-table-wrap rounded-md border border-border bg-card">
                    <table data-testid="sched-nav-log" className="text-left text-xs">
                      <thead className="bg-muted/35 text-muted-foreground">
                        <tr>
                          <th>#</th>
                          <th>{copy.speculationNav.requestLogTitle}</th>
                          <th className="text-right">t0</th>
                          <th className="text-right">t1</th>
                          <th className="text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requestLogs.length > 0
                          ? requestLogs.map((rec) => {
                              const statusText = rec.status === 'pending'
                                ? copy.speculationNav.statusPending
                                : rec.status === 'committed'
                                  ? copy.speculationNav.statusCommitted
                                  : rec.status === 'aborted'
                                    ? copy.speculationNav.statusAborted
                                    : copy.speculationNav.statusStale;

                              return (
                                <tr key={rec.requestId}>
                                  <td className="font-mono text-muted-foreground">
                                    #
                                    {rec.requestId}
                                  </td>
                                  <td className="font-mono">{rec.path}</td>
                                  <td className="text-right font-mono tabular-nums">
                                    +
                                    {rec.startedAtMs}
                                    ms
                                  </td>
                                  <td className="text-right font-mono tabular-nums">
                                    {rec.finishedAtMs !== null ? `+${rec.finishedAtMs}ms` : '…'}
                                  </td>
                                  <td
                                    className={cn(
                                      'text-right font-mono font-medium',
                                      rec.status === 'stale-overwrite' && 'text-rose-600 dark:text-rose-400',
                                      rec.status === 'aborted' && 'text-amber-600 dark:text-amber-400',
                                      rec.status === 'committed' && 'text-emerald-600 dark:text-emerald-400',
                                    )}
                                  >
                                    {statusText}
                                  </td>
                                </tr>
                              );
                            })
                          : (
                              <tr>
                                <td colSpan={5} className="py-4 text-center text-muted-foreground">
                                  {copy.speculationNav.noNavLogYet}
                                </td>
                              </tr>
                            )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
        </div>
      )}
      controls={tab === 'speculation'
        ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <LabSegmented
                label={copy.speculationNav.eagernessLabel}
                options={eagernessOptions}
                value={eagerness}
                onChange={setEagerness}
                testIdPrefix="sched-spec-eagerness"
              />
              <LabSegmented
                label={copy.speculationNav.actionLabel}
                options={actionOptions}
                value={action}
                onChange={setAction}
                testIdPrefix="sched-spec-action"
              />
            </div>
          )
        : (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <LabSegmented
                  label={copy.speculationNav.abortModeLabel}
                  options={abortModeOptions}
                  value={abortMode}
                  onChange={(next) => {
                    cancelAllNavRequests();
                    setAbortMode(next);
                    setStaleBugDetected(false);
                  }}
                  testIdPrefix="sched-nav-mode"
                />
                <LabButton
                  testId="sched-nav-run-race"
                  variant="primary"
                  onClick={handleRunRace}
                  icon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {copy.speculationNav.runRaceButton}
                </LabButton>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <LabButton
                  testId="sched-nav-route-a"
                  onClick={() => triggerNavigation('route-a')}
                >
                  {copy.speculationNav.routeAButton}
                </LabButton>
                <LabButton
                  testId="sched-nav-route-b"
                  onClick={() => triggerNavigation('route-b')}
                >
                  {copy.speculationNav.routeBButton}
                </LabButton>
              </div>
            </div>
          )}
    />
  );
}
