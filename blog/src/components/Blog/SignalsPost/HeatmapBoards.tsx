import type { CSSProperties, Ref } from 'react';
import type { CellUpdate } from './heatmapModel';
import { memo, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createReactiveCore } from './reactiveCore';

export interface BoardHandle {
  apply: (updates: CellUpdate[]) => void;
}

/** Mutable counters shared with the lab. They are read a few times per second, never rendered. */
export interface Counters {
  renders: number;
  writes: number;
}

interface BoardProps {
  size: number;
  initial: readonly number[];
  counters: Counters;
  ref?: Ref<BoardHandle>;
}

type FlashKind = 'render' | 'write';

/** Restarts a CSS animation without a forced reflow by alternating between two keyframe names. */
function flash(element: HTMLElement | null, kind: FlashKind): void {
  if (!element)
    return;
  const key = kind === 'render' ? 'hmR' : 'hmW';
  element.dataset[key] = element.dataset[key] === 'a' ? 'b' : 'a';
}

interface CellProps {
  value: number;
  counters: Counters;
}

function PlainCell({ value, counters }: CellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const previousRef = useRef(value);
  // No dependency array on purpose: this runs after every commit of this component, i.e. every render.
  useLayoutEffect(() => {
    counters.renders += 1;
    if (previousRef.current !== value) {
      previousRef.current = value;
      counters.writes += 1;
      flash(ref.current, 'write');
    }
    else {
      flash(ref.current, 'render');
    }
  });
  return <div ref={ref} className="hm-cell">{value}</div>;
}

const MemoCell = memo(PlainCell);

function gridStyle(size: number) {
  return { '--hm-size': size } as CSSProperties;
}

function applyUpdates(previous: readonly number[], updates: CellUpdate[]): number[] {
  const next = previous.slice();
  for (const update of updates)
    next[update.index] = update.value;
  return next;
}

/** Mode (a): the parent owns every value, so one tick re-renders all cells. */
export function StateBoard({ size, initial, counters, ref }: BoardProps) {
  const [values, setValues] = useState<readonly number[]>(initial);
  useImperativeHandle(ref, () => ({
    apply: (updates) => {
      // Synchronous on purpose: the lab measures how long React takes to render and commit one tick.
      // eslint-disable-next-line react/dom-no-flush-sync
      flushSync(() => setValues((previous) => applyUpdates(previous, updates)));
    },
  }), []);
  return (
    <div className="hm-grid" style={gridStyle(size)} data-testid="heatmap-board" data-mode="state">
      {/* eslint-disable-next-line react/no-array-index-key -- cells are positional and never reorder */}
      {values.map((value, index) => <PlainCell key={index} value={value} counters={counters} />)}
    </div>
  );
}

/** Mode (b): the parent still re-renders, but memo cells bail out unless their own value changed. */
export function MemoBoard({ size, initial, counters, ref }: BoardProps) {
  const [values, setValues] = useState<readonly number[]>(initial);
  useImperativeHandle(ref, () => ({
    apply: (updates) => {
      // Synchronous on purpose: the lab measures how long React takes to render and commit one tick.
      // eslint-disable-next-line react/dom-no-flush-sync
      flushSync(() => setValues((previous) => applyUpdates(previous, updates)));
    },
  }), []);
  return (
    <div className="hm-grid" style={gridStyle(size)} data-testid="heatmap-board" data-mode="memo">
      {/* eslint-disable-next-line react/no-array-index-key -- cells are positional and never reorder */}
      {values.map((value, index) => <MemoCell key={index} value={value} counters={counters} />)}
    </div>
  );
}

/** Mode (c): React renders the cells once. A signal and an effect per cell write the text node directly. */
export function SignalsBoard({ size, initial, counters, ref }: BoardProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const applyRef = useRef<BoardHandle['apply']>(() => {});

  useImperativeHandle(ref, () => ({ apply: (updates) => applyRef.current(updates) }), []);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid)
      return;
    const core = createReactiveCore();
    const cells = Array.from(grid.children) as HTMLElement[];
    const signals = initial.map((value) => core.signal(value));
    const handles = cells.map((cell, index) => {
      let first = true;
      return core.effect(() => {
        const value = signals[index].get();
        const text = cell.firstChild;
        if (text)
          text.nodeValue = String(value);
        if (first) {
          first = false;
          return;
        }
        counters.renders += 1;
        counters.writes += 1;
        flash(cell, 'write');
      });
    });
    applyRef.current = (updates) => {
      core.batch(() => {
        for (const update of updates)
          signals[update.index].set(update.value);
      });
    };
    return () => {
      applyRef.current = () => {};
      for (const handle of handles)
        handle.dispose();
    };
  }, [initial, counters]);

  return (
    <div ref={gridRef} className="hm-grid" style={gridStyle(size)} data-testid="heatmap-board" data-mode="signals">
      {/* eslint-disable-next-line react/no-array-index-key -- cells are positional and never reorder */}
      {initial.map((value, index) => <div key={index} className="hm-cell">{value}</div>)}
    </div>
  );
}
