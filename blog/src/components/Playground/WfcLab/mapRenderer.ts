import type { CompiledTileset, TilesetId } from './types';
import type { WfcEngine } from './wfcEngine';
import { paintIslandTile } from './islandArt';
import { paintCircuitTile, paintRoadsTile } from './vectorArt';
import { hashCell } from './wfcEngine';

export const ART_VARIANTS = 3;

type Rgb = readonly [number, number, number];

function createCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** Paints one tile into a canvas with the drawing routine of its tileset. */
export function paintTile(
  tilesetId: TilesetId,
  tileset: CompiledTileset,
  tileIndex: number,
  variant: number,
  size: number,
): HTMLCanvasElement {
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  if (!ctx)
    return canvas;
  const tile = tileset.tiles[tileIndex];
  if (tilesetId === 'island' && tile.corners)
    paintIslandTile(ctx, tile.corners, size, variant);
  else if (tilesetId === 'circuit')
    paintCircuitTile(ctx, tile, size, variant);
  else
    paintRoadsTile(ctx, tile, size, variant);
  return canvas;
}

/** Lazily painted tile images for one tileset at one pixel size. */
export class TileAtlas {
  private readonly images = new Map<number, HTMLCanvasElement>();
  private readonly averages = new Map<number, Rgb>();

  constructor(
    readonly tilesetId: TilesetId,
    readonly tileset: CompiledTileset,
    readonly size: number,
  ) {}

  get(tile: number, variant: number): HTMLCanvasElement {
    const key = tile * ART_VARIANTS + (variant % ART_VARIANTS);
    let image = this.images.get(key);
    if (!image) {
      image = paintTile(this.tilesetId, this.tileset, tile, variant % ART_VARIANTS, this.size);
      this.images.set(key, image);
    }
    return image;
  }

  /** Mean colour of a tile, used to blend the candidates of an undecided cell. */
  average(tile: number): Rgb {
    let color = this.averages.get(tile);
    if (!color) {
      const probe = paintTile(this.tilesetId, this.tileset, tile, 0, 8);
      const data = probe.getContext('2d')?.getImageData(0, 0, 8, 8).data;
      let r = 0;
      let g = 0;
      let b = 0;
      if (data) {
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
      }
      const pixels = 64;
      color = [r / pixels, g / pixels, b / pixels];
      this.averages.set(tile, color);
    }
    return color;
  }
}

/* -------------------------------------------------------------------------- */
/* Thumbnails for the candidate list and the tile picker                      */
/* -------------------------------------------------------------------------- */

const thumbCache = new Map<string, string>();

/** A data URL of a tile at thumbnail size, cached per tileset and tile. */
export function tileThumbUrl(tilesetId: TilesetId, tileset: CompiledTileset, tile: number, size = 48): string {
  const key = `${tilesetId}:${tile}:${size}`;
  const cached = thumbCache.get(key);
  if (cached)
    return cached;
  const url = paintTile(tilesetId, tileset, tile, 0, size).toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}

/* -------------------------------------------------------------------------- */
/* Map renderer                                                               */
/* -------------------------------------------------------------------------- */

export type TraceState = {
  /** The cell that was collapsed last. */
  cell: number;
  propagated: readonly number[];
  contradiction: boolean;
  /** 1 right after the step, fading to 0. */
  strength: number;
};

export type OverlayState = {
  heatmap: boolean;
  trace: TraceState | null;
  hover: number;
  focus: number;
  selected: number;
};

export type MapLayout = {
  cols: number;
  rows: number;
  /** Device pixels per cell. */
  cell: number;
  dpr: number;
  dark: boolean;
};

export class MapRenderer {
  private baseCtx: CanvasRenderingContext2D | null;
  private overlayCtx: CanvasRenderingContext2D | null;
  private atlas: TileAtlas | null = null;
  private layout: MapLayout = { cols: 1, rows: 1, cell: 16, dpr: 1, dark: false };
  private seedHash = 0;
  private tilesetId: TilesetId = 'island';
  private tileset: CompiledTileset | null = null;
  private emptyColor = '#f4f4f5';

  constructor(
    private readonly base: HTMLCanvasElement,
    private readonly overlay: HTMLCanvasElement,
  ) {
    this.baseCtx = base.getContext('2d');
    this.overlayCtx = overlay.getContext('2d');
  }

  get cellSize(): number {
    return this.layout.cell;
  }

  /** Sizes both canvases and keeps the atlas when the tile size and tileset did not change. */
  configure(tilesetId: TilesetId, tileset: CompiledTileset, layout: MapLayout, seed: number): void {
    const sameAtlas = this.atlas
      && this.tilesetId === tilesetId
      && this.tileset === tileset
      && this.atlas.size === layout.cell;
    this.tilesetId = tilesetId;
    this.tileset = tileset;
    this.layout = layout;
    this.seedHash = seed;
    this.emptyColor = layout.dark ? '#1c1c20' : '#f1f1f3';
    if (!sameAtlas)
      this.atlas = new TileAtlas(tilesetId, tileset, layout.cell);
    const width = layout.cols * layout.cell;
    const height = layout.rows * layout.cell;
    for (const canvas of [this.base, this.overlay]) {
      if (canvas.width !== width)
        canvas.width = width;
      if (canvas.height !== height)
        canvas.height = height;
    }
    this.baseCtx = this.base.getContext('2d');
    this.overlayCtx = this.overlay.getContext('2d');
    if (this.baseCtx)
      this.baseCtx.imageSmoothingEnabled = true;
  }

  variantOf(cell: number): number {
    const { cols } = this.layout;
    return hashCell(cell % cols, Math.floor(cell / cols), this.seedHash) % ART_VARIANTS;
  }

  drawAll(engine: WfcEngine): void {
    const ctx = this.baseCtx;
    if (!ctx)
      return;
    ctx.fillStyle = this.emptyColor;
    ctx.fillRect(0, 0, this.base.width, this.base.height);
    for (let cell = 0; cell < engine.cellCount; cell += 1)
      this.drawCell(engine, cell);
  }

  drawCell(engine: WfcEngine, cell: number): void {
    const ctx = this.baseCtx;
    const atlas = this.atlas;
    if (!ctx || !atlas)
      return;
    const { cols, cell: size } = this.layout;
    const x = (cell % cols) * size;
    const y = Math.floor(cell / cols) * size;
    const tile = engine.tileAt(cell);
    if (tile >= 0) {
      ctx.drawImage(atlas.get(tile, this.variantOf(cell)), x, y);
      return;
    }
    this.drawUncertain(engine, atlas, cell, x, y, size);
  }

  /**
   * An undecided cell shows its remaining candidates blended together. The fewer candidates
   * remain, the more solid the picture; the more remain, the more it fades into the board.
   */
  private drawUncertain(engine: WfcEngine, atlas: TileAtlas, cell: number, x: number, y: number, size: number): void {
    const ctx = this.baseCtx;
    if (!ctx || !this.tileset)
      return;
    const candidates = engine.candidates(cell);
    const total = this.tileset.tiles.length;
    const certainty = total > 1 ? 1 - (candidates.length - 1) / (total - 1) : 1;
    const strength = 0.1 + 0.88 * certainty ** 1.7;

    ctx.globalAlpha = 1;
    ctx.fillStyle = this.emptyColor;
    ctx.fillRect(x, y, size, size);
    if (candidates.length === 0)
      return;

    if (candidates.length <= 6) {
      // Sequential 1/(n+1) alphas give the plain mean of the candidate tiles.
      candidates.forEach((tile, index) => {
        ctx.globalAlpha = 1 / (index + 1);
        ctx.drawImage(atlas.get(tile, this.variantOf(cell)), x, y);
      });
    }
    else {
      let r = 0;
      let g = 0;
      let b = 0;
      let sum = 0;
      for (const tile of candidates) {
        const weight = this.tileset.tiles[tile].weight;
        const [tr, tg, tb] = atlas.average(tile);
        r += tr * weight;
        g += tg * weight;
        b += tb * weight;
        sum += weight;
      }
      ctx.fillStyle = `rgb(${Math.round(r / sum)},${Math.round(g / sum)},${Math.round(b / sum)})`;
      ctx.fillRect(x, y, size, size);
    }
    // Veil: the more candidates remain, the more the blend fades into the board.
    ctx.globalAlpha = 1 - strength;
    ctx.fillStyle = this.emptyColor;
    ctx.fillRect(x, y, size, size);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = this.layout.dark ? 'rgba(255,255,255,0.07)' : 'rgba(24,24,27,0.09)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  }

  /* ------------------------------- overlays ------------------------------- */

  drawOverlay(engine: WfcEngine, state: OverlayState): void {
    const ctx = this.overlayCtx;
    if (!ctx)
      return;
    const { cols, cell: size, dpr } = this.layout;
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const at = (cell: number): [number, number] => [(cell % cols) * size, Math.floor(cell / cols) * size];

    if (state.heatmap) {
      const reference = Math.max(engine.initialEntropy, 1e-6);
      for (let cell = 0; cell < engine.cellCount; cell += 1) {
        const [x, y] = at(cell);
        if (engine.candidateCount(cell) <= 1) {
          ctx.fillStyle = this.layout.dark ? 'rgba(9,9,11,0.5)' : 'rgba(250,250,250,0.5)';
          ctx.fillRect(x, y, size, size);
          continue;
        }
        const t = Math.min(1, engine.cellEntropy(cell) / reference);
        const hue = 200 - 170 * t;
        ctx.fillStyle = `hsla(${hue.toFixed(0)},88%,${this.layout.dark ? 58 : 50}%,${(0.3 + 0.42 * t).toFixed(2)})`;
        ctx.fillRect(x, y, size, size);
      }
    }

    const { trace } = state;
    if (trace && trace.strength > 0.01) {
      const alpha = trace.strength;
      if (trace.contradiction) {
        const [x, y] = at(trace.cell);
        ctx.fillStyle = `rgba(239,68,68,${(0.45 * alpha).toFixed(3)})`;
        ctx.fillRect(x, y, size, size);
      }
      ctx.fillStyle = `rgba(16,185,129,${(0.34 * alpha).toFixed(3)})`;
      ctx.strokeStyle = `rgba(5,150,105,${(0.8 * alpha).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, dpr);
      for (const cell of trace.propagated) {
        const [x, y] = at(cell);
        ctx.fillRect(x, y, size, size);
        ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
      }
      if (trace.cell >= 0) {
        const [x, y] = at(trace.cell);
        ctx.strokeStyle = trace.contradiction
          ? `rgba(239,68,68,${alpha.toFixed(3)})`
          : `rgba(255,255,255,${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(2, 2 * dpr);
        ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, size - ctx.lineWidth, size - ctx.lineWidth);
      }
    }

    for (const cell of engine.pins.keys()) {
      const [x, y] = at(cell);
      const radius = Math.max(3 * dpr, size * 0.14);
      const px = x + size - radius * 1.5;
      const py = y + radius * 1.5;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#059669';
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, 1.5 * dpr);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, radius * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    const outline = (cell: number, color: string, width: number, inset: number) => {
      if (cell < 0 || cell >= engine.cellCount)
        return;
      const [x, y] = at(cell);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
    };
    const wide = Math.max(2, 2 * dpr);
    if (state.selected >= 0) {
      outline(state.selected, '#10b981', wide * 1.4, wide * 0.7);
    }
    if (state.focus >= 0) {
      outline(state.focus, 'rgba(255,255,255,0.95)', wide * 1.5, wide * 0.75);
      outline(state.focus, 'rgba(9,9,11,0.9)', wide * 0.6, wide * 1.3);
    }
    if (state.hover >= 0) {
      outline(state.hover, 'rgba(255,255,255,0.95)', wide * 1.5, wide * 0.75);
      outline(state.hover, 'rgba(9,9,11,0.85)', wide * 0.6, wide * 1.3);
    }
  }

  tileImage(tile: number, variant = 0): HTMLCanvasElement | null {
    return this.atlas ? this.atlas.get(tile, variant) : null;
  }
}
