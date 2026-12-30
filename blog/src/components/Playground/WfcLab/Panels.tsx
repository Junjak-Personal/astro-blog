import type { LabCopy } from './i18n';
import type { CompiledTileset, LabLocale, TilesetId } from './types';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { fill, tileLabel } from './i18n';
import { tileThumbUrl } from './mapRenderer';

type ThumbProps = {
  tilesetId: TilesetId;
  tileset: CompiledTileset;
  tile: number;
  size: number;
  className?: string;
};

export function TileThumb({ tilesetId, tileset, tile, size, className }: ThumbProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('wfc-thumb', className)}
      style={{ width: size, height: size, backgroundImage: `url(${tileThumbUrl(tilesetId, tileset, tile)})` }}
    />
  );
}

export type PickerState = {
  cell: number;
  x: number;
  top: number;
  bottom: number;
  above: boolean;
  candidates: ReadonlySet<number>;
  current: number;
  pinned: number;
};

type PickerProps = {
  copy: LabCopy;
  locale: LabLocale;
  tilesetId: TilesetId;
  tileset: CompiledTileset;
  state: PickerState;
  col: number;
  row: number;
  stageWidth: number;
  stageHeight: number;
  returnFocus: () => void;
  onPick: (tile: number) => void;
  onUnpin: () => void;
  onClose: () => void;
};

const PICKER_WIDTH = 288;

export function TilePicker({
  copy,
  locale,
  tilesetId,
  tileset,
  state,
  col,
  row,
  stageWidth,
  stageHeight,
  returnFocus,
  onPick,
  onUnpin,
  onClose,
}: PickerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const width = Math.min(PICKER_WIDTH, Math.max(160, stageWidth - 8));
  const left = Math.max(4, Math.min(stageWidth - width - 4, state.x - width / 2));
  const placement = state.above
    ? { bottom: stageHeight - state.top + 6 }
    : { top: state.bottom + 6 };

  useEffect(() => {
    const root = rootRef.current;
    const target = root?.querySelector<HTMLButtonElement>('[data-current="true"]') ?? root?.querySelector<HTMLButtonElement>('button[data-tile]');
    target?.focus({ preventScroll: true });
  }, [state.cell]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const root = rootRef.current;
      if (!root || !(event.target instanceof Node) || root.contains(event.target))
        return;
      // Clicks on the map are handled by the map itself so the same cell can toggle the picker.
      if (event.target instanceof HTMLElement && event.target.closest('[data-wfc-map]'))
        return;
      onClose();
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [onClose]);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={`${copy.pickerTitle} (${col + 1}, ${row + 1})`}
      data-testid="wfc-picker"
      className="wfc-picker absolute z-20 rounded-lg border border-border bg-card text-foreground shadow-lg"
      style={{ left, width, ...placement }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
          returnFocus();
        }
      }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5">
        <span className="text-[0.8125rem] font-semibold">
          {copy.pickerTitle}
          <span className="ml-1.5 font-normal text-muted-foreground">{`(${col + 1}, ${row + 1})`}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            onClose();
            returnFocus();
          }}
          aria-label={copy.close}
          data-testid="wfc-picker-close"
          className="wfc-btn inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="wfc-picker-grid max-h-56 overflow-y-auto p-2">
        {tileset.tiles.map((tile) => {
          const isCurrent = tile.index === state.current;
          const isPinned = tile.index === state.pinned;
          const fits = state.candidates.has(tile.index);
          const label = tileLabel(tile, locale, copy);
          return (
            <button
              key={tile.index}
              type="button"
              data-tile={tile.index}
              data-current={isCurrent}
              data-testid={`wfc-picker-tile-${tile.index}`}
              aria-label={label}
              aria-pressed={isPinned}
              title={label}
              onClick={() => onPick(tile.index)}
              className={cn(
                'wfc-btn wfc-picker-tile relative rounded-md border p-0.5',
                isCurrent ? 'border-emerald-600 dark:border-emerald-400' : 'border-transparent hover:border-border',
                !fits && 'opacity-45',
              )}
            >
              <TileThumb tilesetId={tilesetId} tileset={tileset} tile={tile.index} size={40} className="wfc-picker-thumb" />
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-2.5 py-1.5">
        <span className="text-[0.75rem] leading-snug text-muted-foreground">{copy.pickerHint}</span>
        {state.pinned >= 0 && (
          <button
            type="button"
            onClick={onUnpin}
            data-testid="wfc-unpin"
            className="wfc-btn inline-flex h-7 shrink-0 items-center rounded-md border border-border px-2 text-[0.75rem] font-medium hover:bg-muted"
          >
            {copy.unpin}
          </button>
        )}
      </div>
    </div>
  );
}

type InspectorProps = {
  copy: LabCopy;
  locale: LabLocale;
  tilesetId: TilesetId;
  tileset: CompiledTileset;
  col: number;
  row: number;
  candidates: readonly { tile: number; probability: number }[];
  total: number;
  pinned: boolean;
};

const INSPECTOR_LIMIT = 12;

export function CandidateList({ copy, locale, tilesetId, tileset, col, row, candidates, total, pinned }: InspectorProps) {
  const shown = candidates.slice(0, INSPECTOR_LIMIT);
  const rest = candidates.length - shown.length;
  const collapsed = candidates.length === 1;
  return (
    <div data-testid="wfc-inspector-body" data-candidates={candidates.length}>
      <div className="text-[0.8125rem] text-muted-foreground">
        <span className="font-medium text-foreground">{`${copy.cell} (${col + 1}, ${row + 1})`}</span>
        {' · '}
        {collapsed ? copy.collapsed : `${candidates.length} / ${total} ${copy.candidates}`}
        {pinned ? ` · ${copy.pinned}` : ''}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {shown.map(({ tile, probability }) => {
          const percent = probability * 100;
          const label = tileLabel(tileset.tiles[tile], locale, copy);
          return (
            <span
              key={tile}
              title={label}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background py-0.5 pl-0.5 pr-1.5 text-[0.75rem]"
            >
              <TileThumb tilesetId={tilesetId} tileset={tileset} tile={tile} size={22} className="rounded-[3px]" />
              <span className="max-w-[9.5rem] truncate">{label}</span>
              {!collapsed && <span className="text-muted-foreground">{percent < 1 ? '<1%' : `${Math.round(percent)}%`}</span>}
            </span>
          );
        })}
        {rest > 0 && <span className="self-center text-[0.75rem] text-muted-foreground">{fill(copy.more, { n: rest })}</span>}
      </div>
    </div>
  );
}
