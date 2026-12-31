import type { ReactNode } from 'react';
import type { Locale } from '../../../i18n/types';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import './labs.css';

export type DrinkTheme = 'nihonshu' | 'beer' | 'whisky';

export function Frame({
  title,
  badge = 'LAB',
  drink,
  children,
  locale,
}: {
  locale: Locale;
  title: string;
  badge?: string;
  drink?: DrinkTheme;
  children: ReactNode;
}) {
  const reset = { ko: '초기화', en: 'Reset', jp: 'リセット' }[locale];
  const [revision, setRevision] = useState(0);
  return (
    <figure className="drink-lab not-prose border border-border bg-card text-card-foreground" data-drink={drink}>
      <figcaption>
        <span className="dl-index">{badge}</span>
        <strong>{title}</strong>
        <button aria-label={`${title} ${reset}`} type="button" onClick={() => setRevision((r) => r + 1)}>
          <RotateCcw size={14} aria-hidden="true" />
          {reset}
        </button>
      </figcaption>
      <div className="dl-body" key={revision}>{children}</div>
    </figure>
  );
}

export function Options({ name, items, value, change }: { name: string; items: readonly string[]; value: number; change: (i: number) => void }) {
  return (
    <div className="dl-options" role="group" aria-label={name}>
      {items.map((item, i) => <button type="button" key={item} aria-pressed={i === value} onClick={() => change(i)}>{item}</button>)}
    </div>
  );
}

export function Range({ name, min, max, step = 1, value, display, change }: {
  name: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  display: string;
  change: (n: number) => void;
}) {
  return (
    <label className="dl-range">
      <span>{name}</span>
      <b>{display}</b>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={display} onChange={(e) => change(e.currentTarget.valueAsNumber)} />
    </label>
  );
}

export function Result({ main, children, art }: { main: ReactNode; children: ReactNode; art?: ReactNode }) {
  return (
    <div className="dl-result" aria-live="polite" aria-atomic="true">
      {art}
      <div style={{ minWidth: 0, flex: 1 }}>
        <strong>{main}</strong>
        {children}
      </div>
    </div>
  );
}

export function Meter({ label, value, color }: { label: string; value: number; color?: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="dl-meter">
      <span>{label}</span>
      <div className="dl-meter-track" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="dl-meter-fill" style={{ width: `${clamped}%`, ...(color ? { background: color } : {}) }} />
      </div>
      <span style={{ textAlign: 'right', color: 'hsl(var(--muted-foreground))' }}>
        {clamped}
        %
      </span>
    </div>
  );
}

export function Ruby({ kanji, reading }: { kanji: string; reading: string }) {
  return (
    <ruby>
      {kanji}
      <rp>(</rp>
      <rt>{reading}</rt>
      <rp>)</rp>
    </ruby>
  );
}

export function Glass({ color, level = 0.84, foam = false }: { color: string; level?: number; foam?: boolean }) {
  const y = 102 - 90 * level;
  const x = 13 + y * 0.06;
  return (
    <svg width="72" height="94" viewBox="0 0 90 116" aria-hidden="true">
      <path d="M9 6L15 104Q15 109 21 109H69Q75 109 75 104L81 6Z" fill="none" stroke="currentColor" strokeWidth="2" opacity=".62" />
      <path d={`M${x} ${y}H${90 - x}L71 102H19Z`} fill={color} />
      {foam && (
        <>
          <rect x="13" y={y - 10} width="64" height="12" rx="4" fill="#ffefcf" stroke="#b78241" strokeWidth=".8" />
          {[31, 54, 44, 28, 58, 36, 51].map((cx, i) => <circle key={cx} cx={cx} cy={y + 8 + i * 10} r={1 + i % 3} fill="white" opacity=".52" />)}
        </>
      )}
      <path d="M21 15L26 92" stroke="white" strokeWidth="5" opacity=".36" strokeLinecap="round" />
    </svg>
  );
}
