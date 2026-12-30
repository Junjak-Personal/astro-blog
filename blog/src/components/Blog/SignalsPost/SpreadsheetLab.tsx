import type { KeyboardEvent } from 'react';
import type { Sheet } from './sheetModel';
import type { LabComponentProps } from './types';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import { columnLabel, parseCellKey } from './formula';
import { useSignalValue } from './hooks';
import { SIGNALS_LABS_COPY } from './i18n';
import { LabButton, LabFrame } from './LabFrame';
import { createSheet, SHEET_COLS, SHEET_ROWS } from './sheetModel';

type Relation = 'self' | 'in' | 'out' | null;

interface Arrow {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'in' | 'out';
}

interface SheetCellProps {
  sheet: Sheet;
  cellKey: string;
  relation: Relation;
  count: number;
  label: string;
  countLabel: string;
  register: (key: string, element: HTMLTableCellElement | null) => void;
  onFocusCell: (key: string | null) => void;
  onHoverCell: (key: string | null) => void;
  onMove: (key: string, dRow: number) => void;
}

const SheetCell = memo(({ sheet, cellKey, relation, count, label, countLabel, register, onFocusCell, onHoverCell, onMove }: SheetCellProps) => {
  const cell = sheet.requireCell(cellKey);
  const view = useSignalValue(sheet.core, cell.view);
  const raw = useSignalValue(sheet.core, cell.raw);
  const [focused, setFocused] = useState(false);
  const startRawRef = useRef('');

  const cellRef = useCallback((element: HTMLTableCellElement | null) => {
    register(cellKey, element);
  }, [register, cellKey]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onMove(cellKey, event.shiftKey ? -1 : 1);
    }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      onMove(cellKey, event.key === 'ArrowDown' ? 1 : -1);
    }
    else if (event.key === 'Escape') {
      sheet.setRaw(cellKey, startRawRef.current);
      event.currentTarget.blur();
    }
  };

  return (
    <td
      ref={cellRef}
      className="sg-cell"
      data-testid={`sheet-cell-${cellKey}`}
      data-kind={view.kind}
      data-rel={relation ?? undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse')
          onHoverCell(cellKey);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse')
          onHoverCell(null);
      }}
    >
      <input
        value={focused ? raw : view.text}
        aria-label={label}
        data-testid={`sheet-input-${cellKey}`}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        inputMode="text"
        onFocus={() => {
          startRawRef.current = raw;
          setFocused(true);
          onFocusCell(cellKey);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onChange={(event) => sheet.setRaw(cellKey, event.target.value)}
        onKeyDown={onKeyDown}
      />
      {count > 0 && (
        <span className="sg-count" data-testid={`sheet-count-${cellKey}`} title={countLabel} aria-label={countLabel}>
          {count}
        </span>
      )}
    </td>
  );
});
SheetCell.displayName = 'SheetCell';

interface FormulaBarProps {
  sheet: Sheet;
  cellKey: string;
  label: string;
}

function FormulaBarInput({ sheet, cellKey, label }: FormulaBarProps) {
  const cell = sheet.requireCell(cellKey);
  const raw = useSignalValue(sheet.core, cell.raw);
  return (
    <input
      value={raw}
      aria-label={label}
      data-testid="sheet-formula-input"
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      onChange={(event) => sheet.setRaw(cellKey, event.target.value)}
      className="min-w-0 flex-1 bg-transparent font-mono text-xs text-foreground outline-none"
    />
  );
}

export function SpreadsheetLab({ locale = 'ko' }: LabComponentProps) {
  const copy = SIGNALS_LABS_COPY[locale].sheet;
  const [sheet, setSheet] = useState<Sheet>(() => createSheet());
  const [focused, setFocused] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [layoutTick, setLayoutTick] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cellElementsRef = useRef(new Map<string, HTMLTableCellElement>());
  const inputsRef = useRef<HTMLTableElement>(null);

  const active = hovered ?? focused;
  const counts = useSyncExternalStore(sheet.subscribeCounts, sheet.getCounts, sheet.getCounts);

  const register = useCallback((key: string, element: HTMLTableCellElement | null) => {
    if (element)
      cellElementsRef.current.set(key, element);
    else
      cellElementsRef.current.delete(key);
  }, []);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || typeof ResizeObserver === 'undefined')
      return;
    const observer = new ResizeObserver(() => setLayoutTick((tick) => tick + 1));
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  // Recomputed on every render (it is cheap) so arrows follow formula edits; the keys keep effect deps stable.
  const precedents = active ? sheet.precedentsOf(active) : [];
  const dependents = active ? sheet.dependentsOf(active) : [];
  const precedentsKey = precedents.join(',');
  const dependentsKey = dependents.join(',');

  const relationOf = (key: string): Relation => {
    if (key === active)
      return 'self';
    if (precedents.includes(key))
      return 'in';
    if (dependents.includes(key))
      return 'out';
    return null;
  };

  // Measure after layout so arrows follow the real cell boxes, including horizontal scroll and wrapping.
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !active) {
      setArrows([]);
      return;
    }
    const origin = wrapper.getBoundingClientRect();
    const center = (key: string) => {
      const element = cellElementsRef.current.get(key);
      if (!element)
        return null;
      const rect = element.getBoundingClientRect();
      return { x: rect.left - origin.left + rect.width / 2, y: rect.top - origin.top + rect.height / 2, w: rect.width, h: rect.height };
    };
    const target = center(active);
    if (!target) {
      setArrows([]);
      return;
    }
    const built: Arrow[] = [];
    const inputs = precedentsKey ? precedentsKey.split(',') : [];
    const outputs = dependentsKey ? dependentsKey.split(',') : [];
    const add = (from: string, to: string, kind: Arrow['kind']) => {
      const a = center(from);
      const b = center(to);
      if (!a || !b)
        return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy) || 1;
      // Keep a visible span even between immediately adjacent cells.
      const edge = (box: { w: number; h: number }) =>
        Math.min(box.w / 2 / Math.abs(dx || 1e-6), box.h / 2 / Math.abs(dy || 1e-6)) * length;
      const startTrim = Math.min(edge(a) * 0.55, length * 0.22);
      const endTrim = Math.min(edge(b) * 0.65, length * 0.28);
      built.push({
        key: `${from}>${to}`,
        x1: a.x + (dx / length) * startTrim,
        y1: a.y + (dy / length) * startTrim,
        x2: b.x - (dx / length) * endTrim,
        y2: b.y - (dy / length) * endTrim,
        kind,
      });
    };
    for (const key of inputs)
      add(key, active, 'in');
    for (const key of outputs)
      add(active, key, 'out');
    setArrows(built);
  }, [active, precedentsKey, dependentsKey, sheet, layoutTick]);

  const moveFocus = useCallback((key: string, dRow: number) => {
    const ref = parseCellKey(key);
    if (!ref)
      return;
    const row = Math.min(SHEET_ROWS - 1, Math.max(0, ref.row + dRow));
    const next = `${columnLabel(ref.col)}${row + 1}`;
    inputsRef.current?.querySelector<HTMLInputElement>(`[data-testid="sheet-input-${next}"]`)?.focus();
  }, []);

  const reset = () => {
    setSheet(createSheet());
    setFocused(null);
    setHovered(null);
  };

  const rows = Array.from({ length: SHEET_ROWS }, (_, row) => row);
  const cols = Array.from({ length: SHEET_COLS }, (_, col) => col);

  const stage = (
    <div className="flex flex-col gap-2 p-2.5 sm:p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <ul className="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 text-[11px] text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="sg-swatch" data-rel="in" aria-hidden="true" />
            {copy.legendIn}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="sg-swatch" data-rel="out" aria-hidden="true" />
            {copy.legendOut}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="sg-count sg-count--legend" aria-hidden="true">3</span>
            {copy.legendCount}
          </li>
        </ul>
      </div>
      <div
        className="flex min-h-8 items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1"
        data-testid="sheet-formula-bar"
      >
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
          {active ?? 'fx'}
        </span>
        {active
          ? <FormulaBarInput sheet={sheet} cellKey={active} label={copy.formulaBar} />
          : <span className="truncate text-xs text-muted-foreground">{copy.selectHint}</span>}
      </div>
      <div
        role="region"
        aria-label={copy.region}
        tabIndex={0}
        className="sg-sheet-scroll rounded-md border border-border"
        data-testid="sheet-region"
      >
        <div ref={wrapperRef} className="sg-sheet-wrap">
          <table ref={inputsRef} className="sg-sheet" data-testid="sheet-table">
            <thead>
              <tr>
                <th scope="col" className="sg-corner"><span className="sr-only">{copy.corner}</span></th>
                {cols.map((col) => <th key={col} scope="col">{columnLabel(col)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row}>
                  <th scope="row">{row + 1}</th>
                  {cols.map((col) => {
                    const key = `${columnLabel(col)}${row + 1}`;
                    const count = counts[key] ?? 0;
                    return (
                      <SheetCell
                        key={key}
                        sheet={sheet}
                        cellKey={key}
                        relation={relationOf(key)}
                        count={count}
                        label={copy.cellLabel(key)}
                        countLabel={copy.recomputes(count)}
                        register={register}
                        onFocusCell={setFocused}
                        onHoverCell={setHovered}
                        onMove={moveFocus}
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <svg className="sg-arrows" aria-hidden="true" data-testid="sheet-arrows">
            <defs>
              <marker id="sg-sheet-arrow-in" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" className="sg-arrow-head sg-arrow-head--in" />
              </marker>
              <marker id="sg-sheet-arrow-out" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" className="sg-arrow-head sg-arrow-head--out" />
              </marker>
            </defs>
            {arrows.map((arrow) => (
              <g key={arrow.key}>
                <circle
                  cx={arrow.x1}
                  cy={arrow.y1}
                  r="2.75"
                  className={cn('sg-arrow-dot', `sg-arrow-head--${arrow.kind}`)}
                />
                <line
                  x1={arrow.x1}
                  y1={arrow.y1}
                  x2={arrow.x2}
                  y2={arrow.y2}
                  className={cn('sg-arrow-line', `sg-arrow-line--${arrow.kind}`)}
                  markerEnd={`url(#sg-sheet-arrow-${arrow.kind})`}
                  data-testid="sheet-arrow"
                />
              </g>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );

  const controls = (
    <div className="flex flex-wrap items-center gap-1.5">
      <LabButton
        testId="sheet-make-cycle"
        onClick={() => {
          sheet.setRaw('E1', '=F2');
          setFocused('E1');
        }}
      >
        {copy.cycle}
      </LabButton>
      <LabButton
        testId="sheet-make-error"
        onClick={() => {
          sheet.setRaw('F1', '=E1/(E1-4)');
          setFocused('F1');
        }}
      >
        {copy.divZero}
      </LabButton>
    </div>
  );

  return (
    <LabFrame
      locale={locale}
      badge={copy.badge}
      title={copy.title}
      hint={copy.hint}
      testId="signals-lab-sheet"
      onReset={reset}
      stage={stage}
      controls={controls}
    />
  );
}
