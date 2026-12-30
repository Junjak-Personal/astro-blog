import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { AppliedTactic, Box } from './placement';
import type { Engine, EngineChoice, LabComponentProps, PlacementMode, SupportItem, TryTactic } from './types';
import { GripVertical } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseDeclarations } from './declarations';
import { safeReleasePointerCapture, safeSetPointerCapture, useElementSize, useLabVisibility, useReducedMotion } from './hooks';
import { CSS_LABS_COPY } from './i18n';
import { ANCHOR_EXTRA_TARGET, anchorCss } from './labCss';
import { ControlGrid, LabChips, LabFrame, LabSegmented, LabSlider, LabToggle } from './LabFrame';
import { ALL_TACTICS, clampToBox, computeFlipPlacement, detectAppliedTactic, fitsInside } from './placement';
import { allSupported, useFeatureSupport } from './support';

const PROBE_IDS = ['anchorName', 'positionArea', 'tryFallbacks', 'anchorSize', 'popoverHint', 'interestFor'] as const;
const NATIVE_IDS = ['anchorName', 'positionArea', 'tryFallbacks'] as const;
const GAP = 8;
const DEFAULT_WIDTH = 112;
const FALLBACK_PANEL_WIDTH = 176;

interface Readout {
  applied: AppliedTactic;
  fits: boolean;
}

export function AnchorTetherLab({ locale = 'ko' }: LabComponentProps) {
  const copy = CSS_LABS_COPY[locale];
  const t = copy.anchor;
  const baseId = useId();
  const panelId = `${baseId}-panel`;
  const hintId = `${baseId}-hint`;

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; dx: number; dy: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  const reducedMotion = useReducedMotion();
  const { isActive } = useLabVisibility(rootRef);
  const support = useFeatureSupport(PROBE_IDS);
  const nativeOk = allSupported(support, NATIVE_IDS);

  const [engineChoice, setEngineChoice] = useState<EngineChoice>('auto');
  const [mode, setMode] = useState<PlacementMode>('stage');
  const [tactics, setTactics] = useState<TryTactic[]>([...ALL_TACTICS]);
  const [matchWidth, setMatchWidth] = useState(false);
  const [anchorWidth, setAnchorWidth] = useState(DEFAULT_WIDTH);
  const [hintOn, setHintOn] = useState(true);
  const [open, setOpen] = useState(true);
  const [position, setPosition] = useState({ x: 28, y: 30 });
  const [extraText, setExtraText] = useState('');
  const [readout, setReadout] = useState<Readout>({ applied: 'none', fits: true });
  const [fallbackPosition, setFallbackPosition] = useState({ x: 0, y: 0 });
  const [viewportTick, setViewportTick] = useState(0);

  const stageSize = useElementSize(stageRef);

  const engine: Engine = engineChoice === 'native'
    ? (nativeOk === false ? 'fallback' : 'native')
    : engineChoice === 'fallback'
      ? 'fallback'
      : nativeOk === false ? 'fallback' : 'native';

  const hintAvailable = engine === 'native' && support.popoverHint === true && support.interestFor === true;
  const showHint = hintOn && hintAvailable;
  const matchWidthAvailable = engine === 'fallback' || support.anchorSize !== false;

  const extra = useMemo(() => parseDeclarations(extraText).accepted, [extraText]);

  const css = anchorCss({
    engine,
    mode,
    tactics,
    matchWidth: matchWidth && matchWidthAvailable,
    hint: showHint,
    anchorWidth,
    fallbackPosition,
    extra,
  });

  const measureAnchor = useCallback((): Box | null => {
    const stage = stageRef.current;
    const anchor = anchorRef.current;
    if (!stage || !anchor)
      return null;
    const a = anchor.getBoundingClientRect();
    if (mode === 'popover')
      return { x: a.left, y: a.top, width: a.width, height: a.height };
    const s = stage.getBoundingClientRect();
    return { x: a.left - s.left, y: a.top - s.top, width: a.width, height: a.height };
  }, [mode]);

  const measureBoundary = useCallback((): Box | null => {
    const stage = stageRef.current;
    if (!stage)
      return null;
    if (mode === 'popover')
      return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    return { x: 0, y: 0, width: stage.clientWidth, height: stage.clientHeight };
  }, [mode]);

  // Popover panels live in the top layer; show and hide them with the lab state.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || mode !== 'popover' || !('showPopover' in panel))
      return;
    try {
      const shouldShow = open && isActive;
      const isOpen = panel.matches(':popover-open');
      if (shouldShow && !isOpen)
        panel.showPopover();
      else if (!shouldShow && isOpen)
        panel.hidePopover();
    }
    catch {
      // showPopover throws while disconnected; the next commit retries.
    }
  }, [mode, open, isActive, engine]);

  useEffect(() => () => {
    const panel = panelRef.current;
    try {
      if (panel?.matches(':popover-open'))
        panel.hidePopover();
    }
    catch {
      // already gone
    }
  }, []);

  // Keep the anchor inside the stage when it is resized.
  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || stageSize.width === 0)
      return;
    setPosition((prev) => {
      const next = clampToBox(prev, { width: anchor.offsetWidth, height: anchor.offsetHeight }, { x: 0, y: 0, width: stageSize.width, height: stageSize.height });
      return next.x === prev.x && next.y === prev.y ? prev : next;
    });
  }, [stageSize.width, stageSize.height, anchorWidth]);

  // Viewport mode depends on scroll and resize.
  useEffect(() => {
    if (mode !== 'popover' || !open || !isActive)
      return;
    let frame = 0;
    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setViewportTick((n) => n + 1));
    };
    window.addEventListener('scroll', bump, { passive: true });
    window.addEventListener('resize', bump);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', bump);
      window.removeEventListener('resize', bump);
    };
  }, [mode, open, isActive]);

  // JS fallback: compute the coordinates ourselves.
  useLayoutEffect(() => {
    if (engine !== 'fallback' || !open)
      return;
    const panel = panelRef.current;
    const anchorBox = measureAnchor();
    const boundary = measureBoundary();
    if (!panel || !anchorBox || !boundary)
      return;
    const width = matchWidth ? anchorBox.width : FALLBACK_PANEL_WIDTH;
    const placement = computeFlipPlacement(anchorBox, { width, height: panel.offsetHeight }, boundary, tactics, GAP);
    setFallbackPosition((prev) => (prev.x === placement.x && prev.y === placement.y ? prev : { x: placement.x, y: placement.y }));
    setReadout((prev) => (prev.applied === placement.applied && prev.fits === placement.fits ? prev : { applied: placement.applied, fits: placement.fits }));
  }, [engine, open, position, anchorWidth, tactics, matchWidth, mode, viewportTick, stageSize.width, stageSize.height, measureAnchor, measureBoundary]);

  // Native: read back which fallback the browser picked.
  useLayoutEffect(() => {
    if (engine !== 'native' || !open)
      return;
    const panel = panelRef.current;
    const anchorBox = measureAnchor();
    const boundary = measureBoundary();
    if (!panel || !anchorBox || !boundary || panel.getClientRects().length === 0)
      return;
    const rect = panel.getBoundingClientRect();
    const stage = stageRef.current?.getBoundingClientRect();
    const panelBox: Box = mode === 'popover' || !stage
      ? { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
      : { x: rect.left - stage.left, y: rect.top - stage.top, width: rect.width, height: rect.height };
    const detected = detectAppliedTactic(anchorBox, panelBox);
    const fits = fitsInside({ x: panelBox.x, y: panelBox.y - GAP, width: panelBox.width, height: panelBox.height + GAP * 2 }, boundary);
    setReadout((prev) => (prev.applied === detected.applied && prev.fits === fits ? prev : { applied: detected.applied, fits }));
  }, [engine, open, position, anchorWidth, tactics, matchWidth, mode, viewportTick, stageSize.width, stageSize.height, extraText, measureAnchor, measureBoundary]);

  const moveTo = useCallback((x: number, y: number) => {
    const anchor = anchorRef.current;
    const stage = stageRef.current;
    if (!anchor || !stage)
      return;
    const next = clampToBox({ x, y }, { width: anchor.offsetWidth, height: anchor.offsetHeight }, { x: 0, y: 0, width: stage.clientWidth, height: stage.clientHeight });
    setPosition((prev) => (prev.x === next.x && prev.y === next.y ? prev : next));
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0)
      return;
    const stage = stageRef.current;
    if (!stage)
      return;
    const rect = stage.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      dx: event.clientX - rect.left - position.x,
      dy: event.clientY - rect.top - position.y,
      moved: false,
    };
    suppressClickRef.current = false;
    safeSetPointerCapture(event.currentTarget, event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !stage)
      return;
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - rect.left - drag.dx;
    const y = event.clientY - rect.top - drag.dy;
    if (!drag.moved && Math.hypot(x - position.x, y - position.y) > 3)
      drag.moved = true;
    if (drag.moved)
      moveTo(x, y);
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId)
      return;
    suppressClickRef.current = drag.moved;
    dragRef.current = null;
    safeReleasePointerCapture(event.currentTarget, event.pointerId);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 24 : 8;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = delta[event.key];
    if (!move)
      return;
    event.preventDefault();
    moveTo(position.x + move[0], position.y + move[1]);
  };

  const onAnchorClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setOpen((value) => !value);
  };

  const toggleTactic = (tactic: TryTactic) => {
    setTactics((prev) => ALL_TACTICS.filter((item) => (item === tactic ? !prev.includes(item) : prev.includes(item))));
  };

  const reset = () => {
    setEngineChoice('auto');
    setMode('stage');
    setTactics([...ALL_TACTICS]);
    setMatchWidth(false);
    setAnchorWidth(DEFAULT_WIDTH);
    setHintOn(true);
    setOpen(true);
    setPosition({ x: 28, y: 30 });
    setExtraText('');
  };

  const supportItems: SupportItem[] = [
    { id: 'anchor-name', label: 'anchor-name', supported: support.anchorName },
    { id: 'position-area', label: 'position-area', supported: support.positionArea },
    { id: 'try-fallbacks', label: 'position-try-fallbacks', supported: support.tryFallbacks },
    { id: 'anchor-size', label: 'anchor-size()', supported: support.anchorSize },
    { id: 'popover-hint', label: 'popover=hint', supported: support.popoverHint },
    { id: 'interestfor', label: 'interestfor', supported: support.interestFor },
  ];

  const appliedLabel = readout.fits ? t.appliedLabels[readout.applied] : `${t.appliedLabels.none} (${t.noFit})`;

  return (
    <div ref={rootRef}>
      <LabFrame
        locale={locale}
        lab="anchor"
        badge={t.badge}
        title={t.title}
        hint={t.hint}
        testId="lab-anchor"
        reducedMotion={reducedMotion}
        onReset={reset}
        support={supportItems}
        css={css}
        extra={{ target: ANCHOR_EXTRA_TARGET, value: extraText, onChange: setExtraText }}
        stageClassName="h-64 sm:h-72"
        stage={(
          <div
            ref={stageRef}
            data-testid="lab-anchor-stage"
            data-engine={engine}
            data-mode={mode}
            className="absolute inset-0 overflow-hidden"
          >
            <button
              ref={anchorRef}
              type="button"
              data-testid="lab-anchor-anchor"
              aria-label={t.anchorAria}
              aria-expanded={open}
              aria-controls={panelId}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onKeyDown}
              onClick={onAnchorClick}
              {...(showHint ? ({ interestfor: hintId } as object) : {})}
              style={{ left: position.x, top: position.y, width: anchorWidth, touchAction: 'none' }}
              className="tether-anchor absolute z-10 inline-flex h-8 cursor-grab select-none items-center gap-1 overflow-hidden rounded-md border border-emerald-600/60 bg-background px-1.5 text-xs font-semibold text-foreground shadow-xs active:cursor-grabbing"
            >
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">Anchor</span>
            </button>

            <div
              ref={panelRef}
              id={panelId}
              role="region"
              aria-label={t.panelTitle}
              data-testid="lab-anchor-panel"
              data-applied={readout.applied}
              hidden={mode === 'stage' && !open}
              {...(mode === 'popover' ? { popover: 'manual' as const } : {})}
              className="tether-panel z-20 overflow-hidden rounded-md border border-border bg-popover p-2.5 text-xs leading-relaxed text-popover-foreground shadow-md"
            >
              <p className="m-0 font-semibold">{t.panelTitle}</p>
              <p className="m-0 mt-1 text-muted-foreground">{t.panelBody}</p>
            </div>

            {showHint && (
              <div
                id={hintId}
                popover="hint"
                data-testid="lab-anchor-hint"
                className="tether-hint rounded border border-border bg-foreground px-2 py-1 text-[11px] text-background shadow-sm"
              >
                {t.hintText}
              </div>
            )}

            <span className="pointer-events-none absolute right-2 top-1.5 font-mono text-[10px] text-muted-foreground">
              {t.boundary[mode]}
            </span>
          </div>
        )}
        controls={(
          <ControlGrid>
            <LabSegmented<Engine>
              label={copy.common.engine}
              value={engine}
              onChange={(next) => setEngineChoice(next)}
              testIdPrefix="lab-anchor-engine"
              options={[
                { value: 'native', label: copy.common.native, disabled: nativeOk === false },
                { value: 'fallback', label: copy.common.fallback },
              ]}
            />
            <LabSegmented
              label={t.mode}
              value={mode}
              onChange={setMode}
              testIdPrefix="lab-anchor-mode"
              options={[
                { value: 'stage', label: t.modes.stage },
                { value: 'popover', label: t.modes.popover },
              ]}
            />
            <div className="sm:col-span-2">
              <LabChips<TryTactic>
                label={t.tactics}
                selected={tactics}
                onToggle={toggleTactic}
                testIdPrefix="lab-anchor-tactic"
                options={ALL_TACTICS.map((value) => ({ value, label: value }))}
              />
            </div>
            <LabSlider
              id={`${baseId}-width`}
              label={t.anchorWidth}
              value={anchorWidth}
              min={72}
              max={200}
              step={4}
              displayValue={`${anchorWidth}px`}
              testId="lab-anchor-width"
              onChange={setAnchorWidth}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <LabToggle
                label={t.matchWidth}
                checked={matchWidth && matchWidthAvailable}
                disabled={!matchWidthAvailable}
                onChange={setMatchWidth}
                testId="lab-anchor-match-width"
              />
              <LabToggle
                label={hintAvailable || support.interestFor === null ? t.interest : `${t.interest} (${t.interestUnsupported})`}
                checked={showHint}
                disabled={!hintAvailable}
                onChange={setHintOn}
                testId="lab-anchor-interest"
              />
            </div>
            <p className="m-0 text-xs text-muted-foreground sm:col-span-2" data-testid="lab-anchor-readout" aria-live="polite">
              <span className="font-medium text-foreground">{t.applied}</span>
              {' '}
              <span data-testid="lab-anchor-applied" data-applied={readout.applied} data-fits={readout.fits}>
                {open ? appliedLabel : '-'}
              </span>
              {engine === 'fallback' && open && (
                <span className="ml-2 font-mono text-[11px]">{t.engineFallback}</span>
              )}
            </p>
          </ControlGrid>
        )}
      />
    </div>
  );
}
