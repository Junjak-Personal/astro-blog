import type { RefObject } from 'react';
import type { DetailsEngine, DiscreteTarget, DiscreteVariant, EngineChoice, LabComponentProps, SupportItem } from './types';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { parseDeclarations } from './declarations';
import { useLabVisibility, useReducedMotion } from './hooks';
import { CSS_LABS_COPY } from './i18n';
import { DISCRETE_EXTRA_TARGET, discreteCss } from './labCss';
import { ControlGrid, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import { allSupported, useFeatureSupport } from './support';

const PROBE_IDS = ['allowDiscrete', 'overlay', 'startingStyle', 'interpolateSize', 'calcSize', 'detailsContent', 'dialogClosedby'] as const;
const DISCRETE_IDS = ['allowDiscrete', 'overlay'] as const;

const DEFAULTS = { target: 'popover' as DiscreteTarget, exponent: 0 };

type TopLayerElement = HTMLElement & { hidePopover?: () => void; close?: () => void };

/** Exit animation helper for engines without discrete `display`/`overlay` transitions. */
async function closeWithExit(el: TopLayerElement, kind: 'popover' | 'dialog') {
  el.setAttribute('data-closing', '');
  const animations = el.getAnimations({ subtree: true });
  if (animations.length > 0) {
    await Promise.race([
      Promise.allSettled(animations.map((animation) => animation.finished)),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  }
  if (!el.hasAttribute('data-closing'))
    return;
  el.removeAttribute('data-closing');
  try {
    if (kind === 'popover')
      el.hidePopover?.();
    else
      el.close?.();
  }
  catch {
    // already closed by something else
  }
}

/** Lists the transitions that are currently running below `ref` (pseudo-elements included). */
function useTransitionTracker(ref: RefObject<HTMLElement | null>) {
  const [running, setRunning] = useState<string[]>([]);

  useEffect(() => {
    const el = ref.current;
    if (!el)
      return;
    const counts = new Map<string, number>();
    const publish = () => setRunning([...counts.entries()].filter(([, count]) => count > 0).map(([name]) => name));
    const key = (event: TransitionEvent) => `${event.propertyName}${event.pseudoElement ?? ''}`;
    const onRun = (event: TransitionEvent) => {
      const name = key(event);
      counts.set(name, (counts.get(name) ?? 0) + 1);
      publish();
    };
    const onDone = (event: TransitionEvent) => {
      const name = key(event);
      counts.set(name, Math.max(0, (counts.get(name) ?? 0) - 1));
      publish();
    };
    el.addEventListener('transitionrun', onRun);
    el.addEventListener('transitionend', onDone);
    el.addEventListener('transitioncancel', onDone);
    return () => {
      el.removeEventListener('transitionrun', onRun);
      el.removeEventListener('transitionend', onDone);
      el.removeEventListener('transitioncancel', onDone);
    };
  }, [ref]);

  return running;
}

interface PaneProps {
  side: 'before' | 'after';
  label: string;
  runningLabel: string;
  idleLabel: string;
  target: DiscreteTarget;
  variant: DiscreteVariant;
  popoverRef: (el: HTMLElement | null) => void;
  copy: (typeof CSS_LABS_COPY)['ko']['discrete'];
  detailsSupported: boolean;
}

function Pane({ side, label, runningLabel, idleLabel, target, variant, popoverRef, copy, detailsSupported }: PaneProps) {
  const baseId = useId();
  const popoverId = `${baseId}-popover`;
  const paneRef = useRef<HTMLDivElement>(null);
  const running = useTransitionTracker(paneRef);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const popoverElRef = useRef<HTMLDivElement>(null);
  const customExit = side === 'after' && variant === 'fallback';

  const setPopover = useCallback((el: HTMLDivElement | null) => {
    popoverElRef.current = el;
    popoverRef(el);
  }, [popoverRef]);

  const openDialog = () => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open)
      dialog.showModal();
  };

  const closeDialog = () => {
    const dialog = dialogRef.current;
    if (!dialog)
      return;
    if (customExit)
      void closeWithExit(dialog, 'dialog');
    else
      dialog.close();
  };

  const closePopover = () => {
    const el = popoverElRef.current as TopLayerElement | null;
    if (!el)
      return;
    if (customExit)
      void closeWithExit(el, 'popover');
    else
      el.hidePopover?.();
  };

  const buttonClass = 'inline-flex h-8 touch-manipulation items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <div
      ref={paneRef}
      data-variant={side}
      data-testid={`lab-discrete-pane-${side}`}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-card/70 p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground">{label}</span>
        <span
          data-testid={`lab-discrete-running-${side}`}
          className="min-w-0 truncate font-mono text-[10.5px] text-muted-foreground"
          aria-live="off"
        >
          {runningLabel}
          :
          {' '}
          {running.length > 0 ? running.join(' · ') : idleLabel}
        </span>
      </div>

      <div className="flex min-h-48 items-start justify-center pt-3">
        {target === 'popover' && (
          <>
            <button
              type="button"
              className={cn('demo-trigger', buttonClass)}
              data-testid={`lab-discrete-open-${side}`}
              popoverTarget={popoverId}
              popoverTargetAction={customExit ? 'show' : 'toggle'}
            >
              {copy.open}
            </button>
            <div
              ref={setPopover}
              id={popoverId}
              popover="manual"
              data-testid={`lab-discrete-popover-${side}`}
              className="demo-popover demo-surface w-60 max-w-[calc(100vw-2rem)] rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
            >
              <p className="m-0">{copy.popoverText}</p>
              <button
                type="button"
                className={cn('mt-2', buttonClass)}
                data-testid={`lab-discrete-close-${side}`}
                {...(customExit ? { onClick: closePopover } : { popoverTarget: popoverId, popoverTargetAction: 'hide' as const })}
              >
                {copy.close}
              </button>
            </div>
          </>
        )}

        {target === 'dialog' && (
          <>
            <button type="button" className={cn('demo-trigger', buttonClass)} data-testid={`lab-discrete-open-${side}`} onClick={openDialog}>
              {copy.open}
            </button>
            <dialog
              ref={dialogRef}
              data-testid={`lab-discrete-dialog-${side}`}
              onCancel={customExit
                ? (event) => {
                    event.preventDefault();
                    closeDialog();
                  }
                : undefined}
              {...({ closedby: 'any' } as object)}
              className="demo-dialog demo-surface w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-card p-4 text-card-foreground shadow-xl"
            >
              <p className="m-0 text-sm font-semibold">{copy.dialogTitle}</p>
              <p className="m-0 mt-1 text-xs text-muted-foreground">{copy.dialogText}</p>
              <button type="button" className={cn('mt-3', buttonClass)} data-testid={`lab-discrete-close-${side}`} onClick={closeDialog}>
                {copy.close}
              </button>
            </dialog>
          </>
        )}

        {target === 'details' && (
          <div className="w-full">
            <details
              data-testid={`lab-discrete-details-${side}`}
              className="demo-surface w-full rounded-md border border-border bg-background text-xs"
            >
              <summary className="cursor-pointer select-none px-3 py-2 font-medium">{copy.summary}</summary>
              <div className="demo-body px-3 pb-3 leading-relaxed text-muted-foreground">{copy.detailsText}</div>
            </details>
            {!detailsSupported && side === 'after' && (
              <p className="m-0 mt-1.5 text-[11px] text-muted-foreground">{copy.unsupportedDetails}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function DiscreteTransitionLab({ locale = 'ko' }: LabComponentProps) {
  const copy = CSS_LABS_COPY[locale];
  const t = copy.discrete;
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverElsRef = useRef(new Set<HTMLElement>());

  const reducedMotion = useReducedMotion();
  const { isActive } = useLabVisibility(rootRef);
  const support = useFeatureSupport(PROBE_IDS);
  const discreteOk = allSupported(support, DISCRETE_IDS);

  const [target, setTarget] = useState<DiscreteTarget>(DEFAULTS.target);
  const [variantChoice, setVariantChoice] = useState<EngineChoice>('auto');
  const [detailsChoice, setDetailsChoice] = useState<DetailsEngine | 'auto'>('auto');
  const [exponent, setExponent] = useState(DEFAULTS.exponent);
  const [extraText, setExtraText] = useState('');

  const speed = 2 ** exponent;

  const variant: DiscreteVariant = variantChoice === 'fallback' || discreteOk === false ? 'fallback' : 'native';

  const detailsEngine: DetailsEngine = useMemo(() => {
    if (detailsChoice !== 'auto')
      return detailsChoice;
    if (support.interpolateSize === false)
      return 'grid';
    return 'interpolate';
  }, [detailsChoice, support.interpolateSize]);

  const extra = useMemo(() => parseDeclarations(extraText).accepted, [extraText]);
  const css = discreteCss({ target, variant, detailsEngine, speed, reducedMotion, extra });

  // Top layer elements outlive the page position, so close them when the lab leaves the viewport.
  useEffect(() => {
    if (isActive)
      return;
    for (const el of popoverElsRef.current) {
      try {
        if (el.matches(':popover-open'))
          (el as TopLayerElement).hidePopover?.();
      }
      catch {
        // ignore
      }
    }
  }, [isActive]);

  const registerPopover = useCallback((el: HTMLElement | null) => {
    if (el)
      popoverElsRef.current.add(el);
  }, []);

  const reset = () => {
    setTarget(DEFAULTS.target);
    setVariantChoice('auto');
    setDetailsChoice('auto');
    setExponent(DEFAULTS.exponent);
    setExtraText('');
  };

  const supportItems: SupportItem[] = [
    { id: 'starting-style', label: '@starting-style', supported: support.startingStyle },
    { id: 'allow-discrete', label: 'transition-behavior', supported: support.allowDiscrete },
    { id: 'overlay', label: 'overlay', supported: support.overlay },
    { id: 'interpolate-size', label: 'interpolate-size', supported: support.interpolateSize },
    { id: 'calc-size', label: 'calc-size()', supported: support.calcSize },
    { id: 'details-content', label: '::details-content', supported: support.detailsContent },
  ];

  return (
    <div ref={rootRef}>
      <LabFrame
        locale={locale}
        lab="discrete"
        badge={t.badge}
        title={t.title}
        hint={t.hint}
        testId="lab-discrete"
        reducedMotion={reducedMotion}
        onReset={reset}
        support={supportItems}
        css={css}
        extra={{ target: DISCRETE_EXTRA_TARGET, value: extraText, onChange: setExtraText }}
        stage={(
          <div
            data-testid="lab-discrete-stage"
            data-target={target}
            data-variant-mode={variant}
            data-details-engine={detailsEngine}
            className="grid gap-3 p-3 sm:grid-cols-2"
          >
            <Pane
              side="before"
              label={t.before}
              runningLabel={t.running}
              idleLabel={t.idle}
              target={target}
              variant={variant}
              popoverRef={registerPopover}
              copy={t}
              detailsSupported={support.detailsContent !== false}
            />
            <Pane
              side="after"
              label={t.after}
              runningLabel={t.running}
              idleLabel={t.idle}
              target={target}
              variant={variant}
              popoverRef={registerPopover}
              copy={t}
              detailsSupported={support.detailsContent !== false}
            />
          </div>
        )}
        controls={(
          <ControlGrid>
            <LabSegmented<DiscreteTarget>
              label={t.target}
              value={target}
              onChange={setTarget}
              testIdPrefix="lab-discrete-target"
              options={[
                { value: 'popover', label: t.targets.popover },
                { value: 'dialog', label: t.targets.dialog },
                { value: 'details', label: t.targets.details },
              ]}
            />
            {target === 'details'
              ? (
                  <LabSegmented<DetailsEngine>
                    label={t.detailsEngine}
                    value={detailsEngine}
                    onChange={setDetailsChoice}
                    testIdPrefix="lab-discrete-details-engine"
                    options={[
                      { value: 'interpolate', label: t.detailsEngines.interpolate, disabled: support.interpolateSize === false },
                      { value: 'calc-size', label: t.detailsEngines['calc-size'], disabled: support.calcSize === false },
                      { value: 'grid', label: t.detailsEngines.grid },
                    ]}
                  />
                )
              : (
                  <LabSegmented<DiscreteVariant>
                    label={t.variant}
                    value={variant}
                    onChange={setVariantChoice}
                    testIdPrefix="lab-discrete-variant"
                    options={[
                      { value: 'native', label: t.variants.native, disabled: discreteOk === false },
                      { value: 'fallback', label: t.variants.fallback },
                    ]}
                  />
                )}
            <LabSlider
              id={`${baseId}-speed`}
              label={t.speed}
              value={exponent}
              min={-2}
              max={2}
              step={0.25}
              displayValue={`×${speed.toFixed(2)}`}
              testId="lab-discrete-speed"
              onChange={setExponent}
            />
          </ControlGrid>
        )}
      />
    </div>
  );
}
