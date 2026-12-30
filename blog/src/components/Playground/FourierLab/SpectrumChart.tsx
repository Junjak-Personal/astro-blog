import type { CSSProperties, KeyboardEvent } from 'react';
import type { LabCopy } from './i18n';
import type { FourierTerm } from './types';
import { useId, useMemo, useRef, useState } from 'react';
import { formatAmplitude, formatFrequency } from './format';
import { useElementWidth } from './hooks';

/** Narrowest a column may get, in CSS pixels, so a fingertip can still hit one. */
const MIN_COLUMN = 10;
const MIN_COLUMNS = 9;
/** The log axis spans four decades below the strongest term. */
const LOG_FLOOR = 1e-4;

export interface SpectrumChartProps {
  copy: LabCopy;
  /** Every term, strongest first. */
  terms: readonly FourierTerm[];
  activeFreqs: ReadonlySet<number>;
  overrides: ReadonlyMap<number, boolean>;
  logScale: boolean;
  onToggle: (freq: number, nextActive: boolean) => void;
}

function barHeight(amp: number, max: number, logScale: boolean): number {
  if (max <= 0 || amp <= 0)
    return 0;
  if (!logScale)
    return amp / max;
  const floor = max * LOG_FLOOR;
  if (amp <= floor)
    return 0;
  return Math.log(amp / floor) / Math.log(max / floor);
}

export function SpectrumChart({ copy, terms, activeFreqs, overrides, logScale, onToggle }: SpectrumChartProps) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(listRef, 320);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  const byFreq = useMemo(() => {
    const map = new Map<number, { term: FourierTerm; rank: number }>();
    terms.forEach((term, rank) => map.set(term.freq, { term, rank }));
    return map;
  }, [terms]);

  const maxAmp = terms.length > 0 ? terms[0].amp : 0;
  const maxHalf = Math.max(1, Math.floor((terms.length - 1) / 2));
  const wantedColumns = Math.floor(width / MIN_COLUMN);
  const half = Math.max(
    Math.floor((MIN_COLUMNS - 1) / 2),
    Math.min(maxHalf, Math.floor((wantedColumns - 1) / 2)),
  );
  const freqs = useMemo(() => Array.from({ length: 2 * half + 1 }, (_, i) => i - half), [half]);

  // The strongest term inside the window is where the keyboard starts and what the readout shows at rest.
  const strongest = useMemo(() => {
    let best: number | null = null;
    for (const term of terms) {
      if (Math.abs(term.freq) <= half) {
        best = term.freq;
        break;
      }
    }
    return best;
  }, [terms, half]);

  const focusFreq = cursor !== null && Math.abs(cursor) <= half ? cursor : strongest;
  const shownFreq = hover ?? focusFreq;
  const shown = shownFreq === null ? undefined : byFreq.get(shownFreq);

  function toggle(freq: number) {
    const entry = byFreq.get(freq);
    if (!entry)
      return;
    onToggle(freq, !activeFreqs.has(freq));
    setCursor(freq);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = focusFreq ?? 0;
    let next: number | null = null;
    if (event.key === 'ArrowRight')
      next = Math.min(half, current + 1);
    else if (event.key === 'ArrowLeft')
      next = Math.max(-half, current - 1);
    else if (event.key === 'Home')
      next = -half;
    else if (event.key === 'End')
      next = half;
    if (next !== null) {
      event.preventDefault();
      setCursor(next);
      setHover(null);
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      toggle(current);
    }
  }

  const readout = shown
    ? shownFreq === focusFreq && hover === null && !keyboardFocus && cursor === null
      ? copy.strongest(formatFrequency(shown.term.freq), formatAmplitude(shown.term.amp))
      : copy.barLabel(
          formatFrequency(shown.term.freq),
          formatAmplitude(shown.term.amp),
          shown.rank + 1,
          activeFreqs.has(shown.term.freq),
        )
    : '';

  return (
    <div className="fl-spectrum">
      <div
        ref={listRef}
        className="fl-bars"
        role="listbox"
        aria-multiselectable="true"
        aria-label={copy.spectrumAria}
        aria-activedescendant={focusFreq === null ? undefined : `${baseId}-f${focusFreq}`}
        tabIndex={0}
        data-testid="spectrum-chart"
        data-scale={logScale ? 'log' : 'linear'}
        onKeyDown={handleKeyDown}
        onFocus={(event) => setKeyboardFocus(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => {
          setKeyboardFocus(false);
          setHover(null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {freqs.map((freq) => {
          const entry = byFreq.get(freq);
          const on = activeFreqs.has(freq);
          const forced = overrides.get(freq);
          const height = entry ? barHeight(entry.term.amp, maxAmp, logScale) : 0;
          const style = { '--fl-h': `${(height * 100).toFixed(2)}%` } as CSSProperties;
          return (
            <div
              key={freq}
              id={`${baseId}-f${freq}`}
              role="option"
              aria-selected={on}
              aria-label={entry ? copy.barLabel(formatFrequency(freq), formatAmplitude(entry.term.amp), entry.rank + 1, on) : undefined}
              className="fl-col"
              data-freq={freq}
              data-active={on}
              data-forced={forced === undefined ? 'none' : forced ? 'on' : 'off'}
              data-cursor={keyboardFocus && focusFreq === freq}
              data-empty={height === 0}
              data-testid={`spectrum-bar-${freq}`}
              style={style}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse')
                  setHover(freq);
              }}
              onClick={() => toggle(freq)}
            >
              <span className="fl-bar" />
            </div>
          );
        })}
      </div>
      <div className="fl-axis" aria-hidden="true">
        <span>{`f = −${half}`}</span>
        <span>0</span>
        <span>{`+${half}`}</span>
      </div>
      <p className="fl-readout-line" data-testid="spectrum-readout" aria-live="off">{readout}</p>
    </div>
  );
}
