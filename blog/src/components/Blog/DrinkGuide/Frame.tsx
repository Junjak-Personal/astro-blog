import type { ReactNode } from 'react';
import type { Locale } from '../../../i18n/types';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import './labs.css';

export function Frame({ title, children, locale }: { locale: Locale; title: string; children: ReactNode }) {
  const reset = { ko: '초기화', en: 'Reset', jp: 'リセット' }[locale];
  const [revision, setRevision] = useState(0);
  return (
    <figure className="drink-lab not-prose border border-border bg-card text-card-foreground">
      <figcaption>
        <span className="dl-index">
          LAB
        </span>
        <strong>{title}</strong>
        <button aria-label={`${title} ${reset}`} type="button" onClick={() => setRevision((r) => r + 1)}>
          <RotateCcw size={15} aria-hidden="true" />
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
      {name}
      <b>{display}</b>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={display} onChange={(e) => change(e.currentTarget.valueAsNumber)} />
    </label>
  );
}

export function Result({ main, children, art }: { main: ReactNode; children: ReactNode; art?: ReactNode }) {
  return (
    <div className="dl-result" aria-live="polite" aria-atomic="true">
      {art}
      <div>
        <strong>{main}</strong>
        {children}
      </div>
    </div>
  );
}

export function Glass({ color, level = 0.84, foam = false }: { color: string; level?: number; foam?: boolean }) {
  const y = 102 - 90 * level;
  const x = 13 + y * 0.06;
  return (
    <svg width="76" height="98" viewBox="0 0 90 116" aria-hidden="true">
      <path d="M9 6L15 104Q15 109 21 109H69Q75 109 75 104L81 6Z" fill="none" stroke="currentColor" strokeWidth="2" opacity=".66" />
      <path d={`M${x} ${y}H${90 - x}L71 102H19Z`} fill={color} />
      {foam && (
        <>
          <rect x="13" y={y - 10} width="64" height="12" rx="4" fill="#ffefcf" stroke="#b78241" strokeWidth=".8" />
          {[31, 54, 44, 28, 58, 36, 51].map((cx, i) => <circle key={cx} cx={cx} cy={y + 8 + i * 10} r={1 + i % 3} fill="white" opacity=".56" />)}
        </>
      )}
      <path d="M21 15L26 92" stroke="white" strokeWidth="5" opacity=".4" strokeLinecap="round" />
    </svg>
  );
}
