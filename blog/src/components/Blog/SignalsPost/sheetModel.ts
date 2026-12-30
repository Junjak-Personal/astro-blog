import type { Ast, CellScalar } from './formula';
import type { ReactiveCore, Readable, Writable } from './reactiveCore';
import {

  cellKey,
  collectRefs,
  evaluate,
  formatNumber,
  parseCellKey,
  parseFormula,
} from './formula';
import {
  createReactiveCore,
  CycleError,

} from './reactiveCore';

export const SHEET_COLS = 6;
export const SHEET_ROWS = 8;

export const DEFAULT_SHEET: Readonly<Record<string, string>> = {
  A1: '120',
  A2: '80',
  A3: '45',
  A4: '30',
  A5: '=SUM(A1:A4)',
  A6: '=AVG(A1:A4)',
  A7: '=MAX(A1:A4)',
  A8: '=MIN(A1:A4)',
  B1: '2',
  B2: '=A1*B1',
  B3: '=A2*B1',
  B4: '=A3*B1',
  B5: '=SUM(B2:B4)',
  B6: '=B5-A5',
  C1: '10',
  C2: '=A5*(1+C1/100)',
  C3: '=A7-A8',
  C4: '=C3*2',
  D1: 'memo',
  D2: '=C2+B6',
  E1: '4',
  E2: '=E1*E1',
  F1: '3',
  F2: '=E2+F1',
};

export type CellViewKind = 'number' | 'text' | 'blank' | 'error';

export interface CellView {
  kind: CellViewKind;
  text: string;
}

type Parsed
  = | { kind: 'blank' }
    | { kind: 'number'; value: number }
    | { kind: 'text'; value: string }
    | { kind: 'formula'; ast: Ast; refs: string[] }
    | { kind: 'syntax-error' };

class CellError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CellError';
  }
}

export interface CellModel {
  readonly key: string;
  readonly raw: Writable<string>;
  readonly view: Readable<CellView>;
}

export interface Sheet {
  readonly core: ReactiveCore;
  readonly keys: readonly string[];
  cell: (key: string) => CellModel | undefined;
  requireCell: (key: string) => CellModel;
  setRaw: (key: string, raw: string) => void;
  loadAll: (cells: Readonly<Record<string, string>>) => void;
  getRaw: (key: string) => string;
  precedentsOf: (key: string) => string[];
  dependentsOf: (key: string) => string[];
  getCounts: () => Readonly<Record<string, number>>;
  resetCounts: () => void;
  subscribeCounts: (listener: () => void) => () => void;
}

export function allCellKeys(): string[] {
  const keys: string[] = [];
  for (let row = 0; row < SHEET_ROWS; row++) {
    for (let col = 0; col < SHEET_COLS; col++)
      keys.push(cellKey({ col, row }));
  }
  return keys;
}

function parseRaw(raw: string): Parsed {
  const text = raw.trim();
  if (text === '')
    return { kind: 'blank' };
  if (text.startsWith('=')) {
    try {
      const ast = parseFormula(text.slice(1));
      return { kind: 'formula', ast, refs: collectRefs(ast).map(cellKey) };
    }
    catch {
      return { kind: 'syntax-error' };
    }
  }
  const numeric = Number(text);
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) && Number.isFinite(numeric))
    return { kind: 'number', value: numeric };
  return { kind: 'text', value: text };
}

function sameView(a: CellView, b: CellView): boolean {
  return a.kind === b.kind && a.text === b.text;
}

/** One reactive graph per sheet: raw text (signal) -> parsed formula (computed) -> value (computed) -> view (computed). */
export function createSheet(initial: Readonly<Record<string, string>> = DEFAULT_SHEET): Sheet {
  let counts: Record<string, number> = {};
  const listeners = new Set<() => void>();
  let notifyScheduled = false;

  const scheduleNotify = (): void => {
    if (notifyScheduled)
      return;
    notifyScheduled = true;
    queueMicrotask(() => {
      notifyScheduled = false;
      for (const listener of [...listeners])
        listener();
    });
  };

  const core = createReactiveCore({
    onTrace: (event) => {
      if (event.type === 'recompute' && event.name.startsWith('v:')) {
        const key = event.name.slice(2);
        counts = { ...counts, [key]: (counts[key] ?? 0) + 1 };
        scheduleNotify();
      }
    },
  });

  const cells = new Map<string, CellModel>();
  const values = new Map<string, Readable<CellScalar>>();
  const parsedNodes = new Map<string, Readable<Parsed>>();

  for (const key of allCellKeys()) {
    const raw = core.signal(initial[key] ?? '', { name: `raw:${key}` });
    const parsed = core.computed(() => parseRaw(raw.get()), { name: `ast:${key}` });
    const value = core.computed((): CellScalar => {
      const node = parsed.get();
      switch (node.kind) {
        case 'blank':
          return null;
        case 'number':
        case 'text':
          return node.value;
        case 'syntax-error':
          throw new CellError('syntax error');
        case 'formula':
          return evaluate(node.ast, (ref) => {
            const target = values.get(cellKey(ref));
            if (!target)
              throw new CellError('reference out of range');
            return target.get();
          });
      }
    }, { name: `v:${key}` });
    const view = core.computed((): CellView => {
      try {
        const result = value.get();
        if (result === null)
          return { kind: 'blank', text: '' };
        if (typeof result === 'number')
          return { kind: 'number', text: formatNumber(result) };
        return { kind: 'text', text: result };
      }
      catch (error) {
        return { kind: 'error', text: error instanceof CycleError ? '#CYCLE' : '#ERR' };
      }
    }, { name: `view:${key}`, equals: sameView });
    values.set(key, value);
    parsedNodes.set(key, parsed);
    cells.set(key, { key, raw, view });
  }

  const keys = [...cells.keys()];

  const precedentsOf = (key: string): string[] => {
    const parsed = parsedNodes.get(key)?.peek();
    return parsed && parsed.kind === 'formula' ? parsed.refs.filter((ref) => cells.has(ref)) : [];
  };

  const sheet: Sheet = {
    core,
    keys,
    cell: (key) => cells.get(key),
    requireCell: (key) => {
      const found = cells.get(key);
      if (!found)
        throw new Error(`Unknown cell ${key}`);
      return found;
    },
    setRaw: (key, raw) => {
      cells.get(key)?.raw.set(raw);
    },
    loadAll: (next) => {
      core.batch(() => {
        for (const key of keys)
          cells.get(key)?.raw.set(next[key] ?? '');
      });
    },
    getRaw: (key) => cells.get(key)?.raw.peek() ?? '',
    precedentsOf,
    dependentsOf: (key) => keys.filter((other) => precedentsOf(other).includes(key)),
    getCounts: () => counts,
    resetCounts: () => {
      counts = {};
      scheduleNotify();
    },
    subscribeCounts: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  // Evaluate every cell once so the first reads are cached, then start counting from zero.
  for (const key of keys)
    cells.get(key)?.view.peek();
  counts = {};

  return sheet;
}

export function parseKeyOrNull(key: string): { col: number; row: number } | null {
  return parseCellKey(key);
}
