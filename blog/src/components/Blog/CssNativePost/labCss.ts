import type { CornerKeyword, DetailsEngine, DiscreteTarget, DiscreteVariant, Engine, LogicDemo, PlacementMode, TryTactic } from './types';
import { extraRule } from './declarations';
import { cornerShapeValue } from './superellipse';

/**
 * Every experimental rule is a plain string. They are injected through a <style> element and shown
 * verbatim in the code panel, so what the reader sees is exactly what runs. Nothing in this file goes
 * through Tailwind or Lightning CSS, which would rewrite or drop syntax such as sibling-index(),
 * if(), ::scroll-marker or corner-shape.
 */

/* ------------------------------------------------------------------ 1. anchor tether */

export interface AnchorCssOptions {
  engine: Engine;
  mode: PlacementMode;
  tactics: readonly TryTactic[];
  matchWidth: boolean;
  hint: boolean;
  anchorWidth: number;
  fallbackPosition: { x: number; y: number };
  extra: string[];
}

export const ANCHOR_SCOPE = '[data-lab="anchor"]';
export const ANCHOR_EXTRA_TARGET = '.tether-panel';

export function anchorCss(o: AnchorCssOptions): string {
  const S = ANCHOR_SCOPE;
  const position = o.mode === 'popover' ? 'fixed' : 'absolute';
  const extra = extraRule(`${S} ${ANCHOR_EXTRA_TARGET}`, o.extra);

  if (o.engine === 'fallback') {
    return `${S} .tether-panel {
  position: ${position};
  inset: ${Math.round(o.fallbackPosition.y)}px auto auto ${Math.round(o.fallbackPosition.x)}px;
  margin: 0;
  width: ${o.matchWidth ? `${Math.round(o.anchorWidth)}px` : '11rem'};
}${extra}`;
  }

  const tactics = o.tactics.length > 0 ? o.tactics.join(', ') : 'none';
  const interest = o.hint ? '\n  interest-delay: 150ms 80ms;' : '';
  const hint = o.hint
    ? `

${S} .tether-hint {
  position-anchor: --tether;
  position-area: block-start;
  position-try-fallbacks: flip-block;
  inset: auto;
  margin: 6px 0;
}`
    : '';

  return `${S} .tether-anchor {
  anchor-name: --tether;${interest}
}

${S} .tether-panel {
  position: ${position};
  position-anchor: --tether;
  position-area: block-end span-inline-end;
  position-try-fallbacks: ${tactics};
  inset: auto;
  margin: 8px 0;
  width: ${o.matchWidth ? 'anchor-size(width)' : '11rem'};
}${hint}${extra}`;
}

/* ------------------------------------------------------------------ 2. discrete transitions */

export interface DiscreteCssOptions {
  target: DiscreteTarget;
  variant: DiscreteVariant;
  detailsEngine: DetailsEngine;
  /** Duration multiplier. */
  speed: number;
  reducedMotion: boolean;
  extra: string[];
}

export const DISCRETE_SCOPE = '[data-lab="discrete"]';
export const DISCRETE_EXTRA_TARGET = '[data-variant="after"] .demo-surface';

function formatSpeed(speed: number): string {
  return String(Math.round(speed * 100) / 100);
}

export function discreteCss(o: DiscreteCssOptions): string {
  const S = DISCRETE_SCOPE;
  const A = `${S} [data-variant="after"]`;
  const extra = extraRule(`${S} ${DISCRETE_EXTRA_TARGET}`, o.extra);
  const speed = `${S} {\n  --t: ${formatSpeed(o.speed)};\n}\n\n`;
  const move = !o.reducedMotion;
  const closedMotion = move ? '\n  translate: 0 -10px;\n  scale: 0.96;' : '';
  const openMotion = move ? '\n  translate: 0 0;\n  scale: 1;' : '';
  const startMotion = move ? '\n    translate: 0 -10px;\n    scale: 0.96;' : '';
  const motionProps = move ? 'opacity, translate, scale' : 'opacity';

  if (o.target === 'popover') {
    const placement = `@supports (position-area: block-end) {
  ${S} .demo-popover {
    position-area: block-end;
    inset: auto;
    margin: 8px 0 0;
  }
}

`;
    if (o.variant === 'native') {
      return `${speed}${placement}${A} .demo-popover {
  opacity: 0;${closedMotion}
  transition-property: ${motionProps}, display, overlay;
  transition-duration: calc(0.28s * var(--t));
  transition-timing-function: ease-out;
  transition-behavior: allow-discrete;
}

${A} .demo-popover:popover-open {
  opacity: 1;${openMotion}
}

@starting-style {
  ${A} .demo-popover:popover-open {
    opacity: 0;${startMotion}
  }
}${extra}`;
    }
    return `${speed}${placement}${A} .demo-popover {
  opacity: 0;${closedMotion}
  transition-property: ${motionProps};
  transition-duration: calc(0.28s * var(--t));
  transition-timing-function: ease-out;
}

${A} .demo-popover:popover-open:not([data-closing]) {
  opacity: 1;${openMotion}
}

@starting-style {
  ${A} .demo-popover:popover-open:not([data-closing]) {
    opacity: 0;${startMotion}
  }
}${extra}`;
  }

  if (o.target === 'dialog') {
    const dialogScale = move ? '\n  scale: 0.94;' : '';
    const dialogOpenScale = move ? '\n  scale: 1;' : '';
    const dialogStartScale = move ? '\n    scale: 0.94;' : '';
    const dialogProps = move ? 'opacity, scale' : 'opacity';
    if (o.variant === 'native') {
      return `${speed}${A} .demo-dialog {
  opacity: 0;${dialogScale}
  transition-property: ${dialogProps}, display, overlay;
  transition-duration: calc(0.28s * var(--t));
  transition-timing-function: ease-out;
  transition-behavior: allow-discrete;
}

${A} .demo-dialog[open] {
  opacity: 1;${dialogOpenScale}
}

@starting-style {
  ${A} .demo-dialog[open] {
    opacity: 0;${dialogStartScale}
  }
}

${A} .demo-dialog::backdrop {
  background-color: rgb(0 0 0 / 0);
  transition-property: background-color, display, overlay;
  transition-duration: calc(0.28s * var(--t));
  transition-behavior: allow-discrete;
}

${A} .demo-dialog[open]::backdrop {
  background-color: rgb(0 0 0 / 0.45);
}

@starting-style {
  ${A} .demo-dialog[open]::backdrop {
    background-color: rgb(0 0 0 / 0);
  }
}${extra}`;
    }
    return `${speed}${A} .demo-dialog {
  opacity: 0;${dialogScale}
  transition-property: ${dialogProps};
  transition-duration: calc(0.28s * var(--t));
  transition-timing-function: ease-out;
}

${A} .demo-dialog[open]:not([data-closing]) {
  opacity: 1;${dialogOpenScale}
}

@starting-style {
  ${A} .demo-dialog[open]:not([data-closing]) {
    opacity: 0;${dialogStartScale}
  }
}

${A} .demo-dialog::backdrop {
  background-color: rgb(0 0 0 / 0.45);
}${extra}`;
  }

  // <details>
  const detailsDuration = o.reducedMotion ? '0.01s' : 'calc(0.3s * var(--t))';
  if (o.detailsEngine === 'grid') {
    return `${speed}${A} details::details-content {
  display: grid;
  grid-template-rows: 0fr;
  transition-property: grid-template-rows, content-visibility;
  transition-duration: ${detailsDuration};
  transition-timing-function: ease;
  transition-behavior: allow-discrete;
}

${A} details[open]::details-content {
  grid-template-rows: 1fr;
}

${A} details .demo-body {
  min-height: 0;
  overflow: hidden;
}${extra}`;
  }

  if (o.detailsEngine === 'calc-size') {
    return `${speed}${A} details::details-content {
  block-size: 0;
  overflow: clip;
  transition-property: block-size, content-visibility;
  transition-duration: ${detailsDuration};
  transition-timing-function: ease;
  transition-behavior: allow-discrete;
}

${A} details[open]::details-content {
  block-size: calc-size(auto, size);
}${extra}`;
  }

  return `${speed}${S} {
  interpolate-size: allow-keywords;
}

${A} details::details-content {
  block-size: 0;
  overflow: clip;
  transition-property: block-size, content-visibility;
  transition-duration: ${detailsDuration};
  transition-timing-function: ease;
  transition-behavior: allow-discrete;
}

${A} details[open]::details-content {
  block-size: auto;
}${extra}`;
}

/* ------------------------------------------------------------------ 3. logic without JS */

export interface LogicCssOptions {
  demo: LogicDemo;
  engine: Engine;
  radius: number;
  step: number;
  extra: string[];
}

export const LOGIC_SCOPE = '[data-lab="logic"]';
export const LOGIC_EXTRA_TARGET = '.logic-subject';

export function logicCss(o: LogicCssOptions): string {
  const S = LOGIC_SCOPE;
  const extra = extraRule(`${S} ${LOGIC_EXTRA_TARGET}`, o.extra);

  if (o.demo === 'radial') {
    const native = o.engine === 'native';
    const index = native ? 'sibling-index()' : 'var(--idx)';
    const count = native ? 'sibling-count()' : 'var(--cnt)';
    const vars = native
      ? ''
      : `  --idx: var(--i);
  --cnt: var(--n);
`;
    const supportsBlock = native
      ? ''
      : `

/* Browsers with sibling-index() could replace the variables with the real functions: */
@supports (top: calc(sibling-index() * 1px)) {
  ${S} .radial-item {
    --idx: sibling-index();
    --cnt: sibling-count();
  }
}`;
    return `${S} .radial {
  --ring-r: ${o.radius}px;
  --delay-step: ${o.step}ms;
}

${S} .radial-item {
${vars}  --angle: calc(360deg / ${count} * (${index} - 1) - 90deg);
  translate:
    calc(cos(var(--angle)) * var(--ring-r) - 50%)
    calc(sin(var(--angle)) * var(--ring-r) - 50%);
  transition-property: translate, opacity, scale;
  transition-duration: 0.45s, 0.25s, 0.45s;
  transition-delay: calc((${index} - 1) * var(--delay-step));
  transition-timing-function: cubic-bezier(0.2, 0.9, 0.3, 1.15);
}

${S} .radial[data-open='false'] .radial-item {
  translate: -50% -50%;
  opacity: 0;
  scale: 0.4;
  transition-delay: calc((${count} - ${index}) * var(--delay-step));
}

@starting-style {
  ${S} .radial-item {
    translate: -50% -50%;
    opacity: 0;
    scale: 0.4;
  }
}${supportsBlock}${extra}`;
  }

  if (o.demo === 'variant') {
    const tokens = `${S} .variant-host {
  --c-neutral: #71717a;
  --c-info: #0ea5e9;
  --c-success: #10b981;
  --c-danger: #f43f5e;
}

${S} .variant-container,
${S} .variant-if {
  --tone: var(--c-neutral);
}`;
    if (o.engine === 'fallback') {
      const rule = (id: string) => `${S} .variant-container[data-variant-attr='${id}'],
${S} .variant-if[data-variant-attr='${id}'] {
  --tone: var(--c-${id});
}`;
      return `${tokens}

${rule('info')}

${rule('success')}

${rule('danger')}${extra}`;
    }
    return `${tokens}

@container style(--variant: info) {
  ${S} .variant-container { --tone: var(--c-info); }
}

@container style(--variant: success) {
  ${S} .variant-container { --tone: var(--c-success); }
}

@container style(--variant: danger) {
  ${S} .variant-container { --tone: var(--c-danger); }
}

${S} .variant-if {
  --tone: if(
    style(--variant: info): var(--c-info);
    style(--variant: success): var(--c-success);
    style(--variant: danger): var(--c-danger);
    else: var(--c-neutral)
  );
}${extra}`;
  }

  // attr()
  if (o.engine === 'native') {
    return `${S} .meter-fill {
  width: calc(attr(data-value type(<number>), 0) * 1%);
  background: hsl(calc(attr(data-hue type(<number>), 160) * 1deg) 70% 45%);
}
${extra}`;
  }
  return `${S} .meter-fill {
  width: calc(var(--value) * 1%);
  background: hsl(calc(var(--hue) * 1deg) 70% 45%);
}${extra}`;
}

/* ------------------------------------------------------------------ 4. scroll carousel */

export interface CarouselCssOptions {
  demo: 'carousel' | 'sticky';
  engine: Engine;
  prevLabel: string;
  nextLabel: string;
  extra: string[];
}

export const CAROUSEL_SCOPE = '[data-lab="carousel"]';
export const CAROUSEL_EXTRA_TARGET = '.car-card';

export function carouselCss(o: CarouselCssOptions): string {
  const S = CAROUSEL_SCOPE;
  const extra = extraRule(`${S} ${CAROUSEL_EXTRA_TARGET}`, o.extra);

  if (o.demo === 'sticky') {
    if (o.engine === 'fallback') {
      return `${S} .st-pane[data-more='true'] .st-more {
  opacity: 1;
}

${S} .st-pane[data-stuck='true'] .st-head-inner {
  box-shadow: 0 8px 14px -8px rgb(0 0 0 / 0.4);
}${extra}`;
    }
    return `${S} .st-pane {
  container: st-pane / scroll-state;
}

${S} .st-head {
  container: st-head / scroll-state;
}

@container st-head scroll-state(stuck: top) {
  ${S} .st-head-inner {
    box-shadow: 0 8px 14px -8px rgb(0 0 0 / 0.4);
  }
}

@container st-pane scroll-state(scrollable: bottom) {
  ${S} .st-more {
    opacity: 1;
  }
}${extra}`;
  }

  const base = `${S} .car-track {
  position: relative;
  display: flex;
  gap: 12px;
  padding-inline: 12%;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
}

${S} .car-slide {
  flex: 0 0 76%;
  scroll-snap-align: center;
}`;

  if (o.engine === 'fallback') {
    return `${base}

/* The highlight and the controls come from JS: data-snapped, data-edge and real buttons. */
${S} .car-slide[data-snapped='true'] .car-card {
  scale: 1;
  opacity: 1;
  box-shadow: 0 10px 24px -12px rgb(0 0 0 / 0.45);
}

${S} .car-track[data-edge-start='true'] .car-edge-start::before,
${S} .car-track[data-edge-end='true'] .car-edge-end::before {
  opacity: 1;
}${extra}`;
  }

  return `${base}

${S} .car-track {
  container: car-track / scroll-state;
  anchor-name: --car-track;
  scroll-marker-group: after;
}

${S} .car-track::scroll-marker-group {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding-block: 10px;
}

${S} .car-slide {
  container: car-slide / scroll-state;
}

${S} .car-slide::scroll-marker {
  content: '';
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: hsl(var(--foreground));
  opacity: 0.3;
  transition: width 0.2s, opacity 0.2s;
}

${S} .car-slide::scroll-marker:target-current {
  width: 24px;
  opacity: 1;
}

${S} .car-track::scroll-button(*) {
  position: absolute;
  position-anchor: --car-track;
  top: anchor(center);
  translate: 0 -50%;
  z-index: 20;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid hsl(var(--border));
  border-radius: 999px;
  background: hsl(var(--background));
  color: hsl(var(--foreground));
  cursor: pointer;
}

${S} .car-track::scroll-button(*):disabled {
  opacity: 0.3;
  cursor: default;
}

${S} .car-track::scroll-button(inline-start) {
  content: '←' / '${o.prevLabel}';
  left: calc(anchor(left) + 4px);
}

${S} .car-track::scroll-button(inline-end) {
  content: '→' / '${o.nextLabel}';
  right: calc(anchor(right) + 4px);
}

@container car-slide scroll-state(snapped: x) {
  ${S} .car-card {
    scale: 1;
    opacity: 1;
    box-shadow: 0 10px 24px -12px rgb(0 0 0 / 0.45);
  }
}

@container car-track scroll-state(scrollable: left) {
  ${S} .car-edge-start::before {
    opacity: 1;
  }
}

@container car-track scroll-state(scrollable: right) {
  ${S} .car-edge-end::before {
    opacity: 1;
  }
}${extra}`;
}

/* ------------------------------------------------------------------ 5. corner shape */

export interface ShapeCssOptions {
  keyword: CornerKeyword;
  k: number;
  radius: number;
  clipShape: string;
  extra: string[];
}

export const SHAPE_SCOPE = '[data-lab="shape"]';
export const SHAPE_EXTRA_TARGET = '.shape-native';

export function shapeCss(o: ShapeCssOptions): string {
  const S = SHAPE_SCOPE;
  const extra = extraRule(`${S} ${SHAPE_EXTRA_TARGET}`, o.extra);
  return `${S} .shape-native {
  border-radius: ${o.radius}px;
  corner-shape: ${cornerShapeValue(o.keyword, o.k)};
}

${S} .shape-clip {
  clip-path: ${o.clipShape};
}

${S} .shape-tile {
  border-radius: ${Math.min(14, Math.round(o.radius * 0.42))}px;
  corner-shape: var(--shape);
}${extra}`;
}
