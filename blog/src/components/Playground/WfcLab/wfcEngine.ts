import type {
  CompiledTileset,
  Direction,
  EngineStats,
  EngineStatus,
  Sockets,
  StepEvent,
  Tile,
  TilesetDef,
  TileSpec,
} from './types';

/* -------------------------------------------------------------------------- */
/* Geometry and sockets                                                       */
/* -------------------------------------------------------------------------- */

export const DIRECTIONS: readonly Direction[] = [0, 1, 2, 3];
export const DX: readonly number[] = [0, 1, 0, -1];
export const DY: readonly number[] = [-1, 0, 1, 0];

export function oppositeDirection(direction: Direction): Direction {
  return ((direction + 2) % 4) as Direction;
}

export function reverseSocket(socket: string): string {
  return Array.from(socket).reverse().join('');
}

/** Two facing edges fit when one is the reverse of the other (both are read clockwise). */
export function socketsFit(a: string, b: string): boolean {
  return a === reverseSocket(b);
}

/** Rotates sockets clockwise: the old west edge becomes the new north edge. */
export function rotateSockets(sockets: Sockets, quarterTurns: number): Sockets {
  const turns = ((quarterTurns % 4) + 4) % 4;
  const at = (direction: number) => sockets[(direction - turns + 8) % 4];
  return [at(0), at(1), at(2), at(3)];
}

export function rotateCorners<T>(corners: readonly [T, T, T, T], quarterTurns: number): [T, T, T, T] {
  const turns = ((quarterTurns % 4) + 4) % 4;
  const at = (index: number) => corners[(index - turns + 8) % 4];
  return [at(0), at(1), at(2), at(3)];
}

/* -------------------------------------------------------------------------- */
/* Seeded randomness                                                          */
/* -------------------------------------------------------------------------- */

export type Rng = {
  next: () => number;
  state: number;
};

/** mulberry32. The whole state is one 32-bit integer, so it is cheap to save and restore. */
export function createRng(seed: number): Rng {
  const rng: Rng = {
    state: seed | 0,
    next() {
      rng.state = (rng.state + 0x6D2B79F5) | 0;
      let t = Math.imul(rng.state ^ (rng.state >>> 15), 1 | rng.state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
  return rng;
}

/** FNV-1a. Turns any seed text into a 32-bit integer. */
export function hashSeed(text: string): number {
  let hash = 0x811C9DC5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A stable per-cell hash for decoration variants. */
export function hashCell(x: number, y: number, seed: number): number {
  let h = (Math.imul(x + 0x9E3779B1, 0x85EBCA6B) ^ Math.imul(y + 0x7F4A7C15, 0xC2B2AE35) ^ seed) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x7FEB352D);
  h = Math.imul(h ^ (h >>> 15), 0x846CA68B);
  return (h ^ (h >>> 16)) >>> 0;
}

/* -------------------------------------------------------------------------- */
/* Entropy                                                                    */
/* -------------------------------------------------------------------------- */

/** Shannon entropy (natural log) of the distribution proportional to the given weights. */
export function shannonEntropy(weights: ArrayLike<number>): number {
  let sum = 0;
  let sumLog = 0;
  for (let i = 0; i < weights.length; i += 1) {
    const w = weights[i];
    if (w > 0) {
      sum += w;
      sumLog += w * Math.log(w);
    }
  }
  return sum > 0 ? Math.log(sum) - sumLog / sum : 0;
}

/* -------------------------------------------------------------------------- */
/* Tileset compilation                                                        */
/* -------------------------------------------------------------------------- */

export function rotationsFor(spec: TileSpec): number[] {
  if (spec.rotations === 1)
    return [0];
  if (spec.rotations === 2)
    return [0, 1];
  if (spec.rotations === 4)
    return [0, 1, 2, 3];
  const seen = new Set<string>();
  const turns: number[] = [];
  for (let r = 0; r < 4; r += 1) {
    const key = rotateSockets(spec.sockets, r).join('|');
    if (!seen.has(key)) {
      seen.add(key);
      turns.push(r);
    }
  }
  return turns;
}

export function groupMultiplier(spec: TileSpec, multipliers: Readonly<Record<string, number>>): number {
  let factor = 1;
  if (spec.tags) {
    for (const [group, share] of Object.entries(spec.tags)) {
      const value = multipliers[group];
      if (value !== undefined && share > 0)
        factor *= value ** share;
    }
  }
  return factor;
}

export function compileTileset(def: TilesetDef, multipliers: Readonly<Record<string, number>> = {}): CompiledTileset {
  const tiles: Tile[] = [];
  for (const spec of def.specs) {
    const turns = rotationsFor(spec);
    const weight = (spec.weight * groupMultiplier(spec, multipliers)) / turns.length;
    for (const rotation of turns) {
      tiles.push({
        index: tiles.length,
        specId: spec.id,
        name: spec.name,
        art: spec.art,
        rotation,
        sockets: rotateSockets(spec.sockets, rotation),
        weight,
        corners: spec.corners ? rotateCorners(spec.corners, rotation) : undefined,
      });
    }
  }

  const count = tiles.length;
  const words = Math.max(1, Math.ceil(count / 32));
  const compat: Uint32Array[][] = [];
  for (const direction of DIRECTIONS) {
    const facing = oppositeDirection(direction);
    const flat = new Uint32Array(count * words);
    const rows: Uint32Array[] = [];
    for (let t = 0; t < count; t += 1) {
      const row = flat.subarray(t * words, (t + 1) * words);
      for (let u = 0; u < count; u += 1) {
        if (socketsFit(tiles[t].sockets[direction], tiles[u].sockets[facing]))
          row[u >>> 5] |= 1 << (u & 31);
      }
      rows.push(row);
    }
    compat.push(rows);
  }
  return { id: def.id, tiles, words, compat };
}

/* -------------------------------------------------------------------------- */
/* Engine                                                                     */
/* -------------------------------------------------------------------------- */

export type EngineOptions = {
  cols: number;
  rows: number;
  seed: number;
  /** Backtracks allowed in one attempt before the run restarts from scratch. */
  maxBacktracks?: number;
  /** Restarts allowed before the run reports failure. */
  maxRestarts?: number;
  /** When set, every edge on the outer border of the grid must show this socket. */
  frame?: string | null;
  /**
   * Cells settled before the run starts, like pins the user never sees. A pin on the same
   * cell replaces the anchor, and a pin that clashes with the anchors drops them.
   */
  anchors?: ReadonlyMap<number, number>;
};

export type PinResult = {
  ok: boolean;
  /** Cells whose tile differs from before the pin. */
  changed: number[];
};

type Decision = {
  cell: number;
  tile: number;
  trailMark: number;
};

type SavedState = {
  dom: Uint32Array;
  count: Uint16Array;
  sumW: Float64Array;
  sumWL: Float64Array;
  trail: Int32Array;
  decisions: Decision[];
  rngState: number;
  stats: EngineStats;
  status: EngineStatus;
  pins: Map<number, number>;
  preferred: Int16Array;
  attemptBacktracks: number;
  resolved: number;
};

const DEFAULT_MAX_BACKTRACKS = 160;
const DEFAULT_MAX_RESTARTS = 24;
const TIE_EPSILON = 1e-9;

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function emptyEvent(kind: StepEvent['kind']): StepEvent {
  return { kind, cell: -1, tile: -1, propagated: [], contradiction: false, backtracks: 0, restarted: false };
}

export class WfcEngine {
  readonly cols: number;
  readonly rows: number;
  readonly cellCount: number;
  readonly tileset: CompiledTileset;
  readonly seed: number;
  status: EngineStatus = 'running';
  stats: EngineStats = { steps: 0, contradictions: 0, backtracks: 0, restarts: 0, elapsedMs: 0 };

  private readonly tileCount: number;
  private readonly words: number;
  private readonly weights: Float64Array;
  private readonly weightLogs: Float64Array;
  private readonly totalWeight: number;
  private readonly totalWeightLog: number;
  private readonly maxBacktracks: number;
  private readonly maxRestarts: number;
  private readonly frame: string | null;
  private anchors: ReadonlyMap<number, number>;

  private dom: Uint32Array;
  private count: Uint16Array;
  private sumW: Float64Array;
  private sumWL: Float64Array;
  private resolved = 0;

  private trail = new Int32Array(4096);
  private trailLength = 0;
  private decisions: Decision[] = [];
  private attemptBacktracks = 0;

  private readonly queue: Int32Array;
  private readonly queued: Uint8Array;
  private queueHead = 0;
  private queueSize = 0;
  private readonly scratch: Uint32Array;

  private readonly touchStamp: Uint32Array;
  private stamp = 1;
  private touched: number[] = [];
  private readonly dirtyFlag: Uint8Array;
  private dirtyList: number[] = [];

  private rng = createRng(0);
  private pinMap = new Map<number, number>();
  private preferred: Int16Array;
  readonly initialEntropy: number;

  constructor(tileset: CompiledTileset, options: EngineOptions) {
    this.tileset = tileset;
    this.cols = options.cols;
    this.rows = options.rows;
    this.cellCount = options.cols * options.rows;
    this.seed = options.seed >>> 0;
    this.maxBacktracks = options.maxBacktracks ?? DEFAULT_MAX_BACKTRACKS;
    this.maxRestarts = options.maxRestarts ?? DEFAULT_MAX_RESTARTS;
    this.frame = options.frame ?? null;
    this.anchors = options.anchors ?? new Map();
    this.tileCount = tileset.tiles.length;
    this.words = tileset.words;

    this.weights = new Float64Array(this.tileCount);
    this.weightLogs = new Float64Array(this.tileCount);
    let total = 0;
    let totalLog = 0;
    tileset.tiles.forEach((tile, index) => {
      this.weights[index] = tile.weight;
      this.weightLogs[index] = tile.weight > 0 ? tile.weight * Math.log(tile.weight) : 0;
      total += tile.weight;
      totalLog += this.weightLogs[index];
    });
    this.totalWeight = total;
    this.totalWeightLog = totalLog;
    this.initialEntropy = shannonEntropy(this.weights);

    this.dom = new Uint32Array(this.cellCount * this.words);
    this.count = new Uint16Array(this.cellCount);
    this.sumW = new Float64Array(this.cellCount);
    this.sumWL = new Float64Array(this.cellCount);
    this.queue = new Int32Array(this.cellCount);
    this.queued = new Uint8Array(this.cellCount);
    this.scratch = new Uint32Array(this.words);
    this.touchStamp = new Uint32Array(this.cellCount);
    this.dirtyFlag = new Uint8Array(this.cellCount);
    this.preferred = new Int16Array(this.cellCount).fill(-1);

    this.rng = createRng(this.seed);
    this.initState();
  }

  /* ----------------------------- public queries ---------------------------- */

  get pins(): ReadonlyMap<number, number> {
    return this.pinMap;
  }

  get resolvedCount(): number {
    return this.resolved;
  }

  get progress(): number {
    return this.cellCount === 0 ? 1 : this.resolved / this.cellCount;
  }

  isPinned(cell: number): boolean {
    return this.pinMap.has(cell);
  }

  candidateCount(cell: number): number {
    return this.count[cell];
  }

  /** The tile a cell has collapsed to, or -1 while several candidates remain. */
  tileAt(cell: number): number {
    if (this.count[cell] !== 1)
      return -1;
    const base = cell * this.words;
    for (let w = 0; w < this.words; w += 1) {
      const bits = this.dom[base + w];
      if (bits !== 0)
        return (w << 5) + (31 - Math.clz32(bits & -bits));
    }
    return -1;
  }

  candidates(cell: number): number[] {
    const list: number[] = [];
    const base = cell * this.words;
    for (let w = 0; w < this.words; w += 1) {
      let bits = this.dom[base + w];
      while (bits !== 0) {
        const low = bits & -bits;
        list.push((w << 5) + (31 - Math.clz32(low)));
        bits ^= low;
      }
    }
    return list;
  }

  hasCandidate(cell: number, tile: number): boolean {
    return (this.dom[cell * this.words + (tile >>> 5)] & (1 << (tile & 31))) !== 0;
  }

  /** Weight of the tile in the current distribution of the cell, 0 when it was ruled out. */
  candidateProbability(cell: number, tile: number): number {
    if (!this.hasCandidate(cell, tile) || this.sumW[cell] <= 0)
      return 0;
    return this.weights[tile] / this.sumW[cell];
  }

  /** Shannon entropy of the cell's remaining candidates, weighted by tile weight. */
  cellEntropy(cell: number): number {
    if (this.count[cell] <= 1)
      return 0;
    return Math.log(this.sumW[cell]) - this.sumWL[cell] / this.sumW[cell];
  }

  /** Returns the cells changed since the last call, for incremental redraws. */
  drainDirty(): number[] {
    const list = this.dirtyList;
    for (const cell of list)
      this.dirtyFlag[cell] = 0;
    this.dirtyList = [];
    return list;
  }

  /* ------------------------------- lifecycle ------------------------------- */

  /** Starts over with the same seed (or a new one) while keeping the pins. */
  reset(seed: number = this.seed): void {
    this.rng = createRng(seed >>> 0);
    this.stats = { steps: 0, contradictions: 0, backtracks: 0, restarts: 0, elapsedMs: 0 };
    this.status = 'running';
    this.preferred.fill(-1);
    if (!this.initState())
      this.status = 'failed';
  }

  /** One collapse plus propagation. Backtracks and restarts happen inside the step. */
  step(): StepEvent {
    if (this.status === 'done')
      return emptyEvent('done');
    if (this.status === 'failed')
      return emptyEvent('failed');
    const started = now();
    const event = this.advance(false);
    this.stats.elapsedMs += now() - started;
    return event ?? emptyEvent(this.currentStatus() === 'failed' ? 'failed' : 'done');
  }

  /** Runs to completion (or failure) and returns the final status. */
  runToEnd(): EngineStatus {
    const started = now();
    while (this.status === 'running')
      this.advance(false);
    this.stats.elapsedMs += now() - started;
    return this.status;
  }

  /**
   * Pins a cell to a tile and repairs the map around it. Every other settled cell keeps
   * its tile when it still fits, so only the neighbourhood of the pin changes.
   */
  pin(cell: number, tile: number): PinResult {
    if (cell < 0 || cell >= this.cellCount || tile < 0 || tile >= this.tileCount)
      return { ok: false, changed: [] };
    const nextPins = new Map(this.pinMap);
    nextPins.set(cell, tile);
    return this.rebuild(nextPins);
  }

  unpin(cell: number): PinResult {
    if (!this.pinMap.has(cell))
      return { ok: true, changed: [] };
    const nextPins = new Map(this.pinMap);
    nextPins.delete(cell);
    return this.rebuild(nextPins);
  }

  clearPins(): PinResult {
    if (this.pinMap.size === 0)
      return { ok: true, changed: [] };
    return this.rebuild(new Map());
  }

  /* ------------------------------- internals ------------------------------- */

  private rebuild(nextPins: Map<number, number>): PinResult {
    const saved = this.save();
    const wasDone = this.status === 'done';
    const before = new Int16Array(this.cellCount);
    for (let cell = 0; cell < this.cellCount; cell += 1) {
      const tile = this.tileAt(cell);
      before[cell] = tile;
      this.preferred[cell] = tile;
    }

    const started = now();
    const ownAnchors = this.anchors;
    let ok = this.repair(nextPins, wasDone);
    if (!ok && ownAnchors.size > 0) {
      // The pins may only clash with the hidden anchors; try again without them.
      this.load(saved);
      this.preferred.set(before);
      this.anchors = new Map();
      ok = this.repair(nextPins, wasDone);
      if (!ok)
        this.anchors = ownAnchors;
    }
    const elapsed = now() - started;

    if (!ok) {
      this.load(saved);
      return { ok: false, changed: [] };
    }
    this.preferred.fill(-1);
    this.stats.elapsedMs += elapsed;
    const changed: number[] = [];
    for (let cell = 0; cell < this.cellCount; cell += 1) {
      if (this.tileAt(cell) !== before[cell])
        changed.push(cell);
    }
    return { ok: true, changed };
  }

  private repair(nextPins: Map<number, number>, finish: boolean): boolean {
    this.pinMap = nextPins;
    this.status = 'running';
    if (!this.initState())
      return false;
    while (this.status === 'running') {
      if (this.advance(true) === null)
        break;
    }
    if (this.status === 'running' && finish) {
      while (this.status === 'running')
        this.advance(false);
    }
    return this.currentStatus() !== 'failed';
  }

  /** Reads the status afresh; methods called in between may have changed it. */
  private currentStatus(): EngineStatus {
    return this.status;
  }

  private save(): SavedState {
    return {
      dom: this.dom.slice(),
      count: this.count.slice(),
      sumW: this.sumW.slice(),
      sumWL: this.sumWL.slice(),
      trail: this.trail.slice(0, this.trailLength),
      decisions: this.decisions.map((d) => ({ ...d })),
      rngState: this.rng.state,
      stats: { ...this.stats },
      status: this.status,
      pins: new Map(this.pinMap),
      preferred: this.preferred.slice(),
      attemptBacktracks: this.attemptBacktracks,
      resolved: this.resolved,
    };
  }

  private load(saved: SavedState): void {
    this.dom.set(saved.dom);
    this.count.set(saved.count);
    this.sumW.set(saved.sumW);
    this.sumWL.set(saved.sumWL);
    if (this.trail.length < saved.trail.length)
      this.trail = new Int32Array(saved.trail.length * 2);
    this.trail.set(saved.trail);
    this.trailLength = saved.trail.length;
    this.decisions = saved.decisions;
    this.rng.state = saved.rngState;
    this.stats = saved.stats;
    this.status = saved.status;
    this.pinMap = saved.pins;
    this.preferred = saved.preferred;
    this.attemptBacktracks = saved.attemptBacktracks;
    this.resolved = saved.resolved;
    this.clearQueue();
    this.touched = [];
    this.stamp += 1;
    for (let cell = 0; cell < this.cellCount; cell += 1)
      this.markDirty(cell);
  }

  /** Full candidate sets, then the pins. Returns false when the pins already contradict. */
  private initState(): boolean {
    const { words, tileCount } = this;
    for (let cell = 0; cell < this.cellCount; cell += 1) {
      const base = cell * words;
      for (let w = 0; w < words; w += 1) {
        const remaining = tileCount - (w << 5);
        this.dom[base + w] = remaining >= 32 ? 0xFFFFFFFF : remaining > 0 ? (1 << remaining) - 1 : 0;
      }
      this.count[cell] = tileCount;
      this.sumW[cell] = this.totalWeight;
      this.sumWL[cell] = this.totalWeightLog;
      this.markDirty(cell);
    }
    this.resolved = tileCount === 1 ? this.cellCount : 0;
    this.trailLength = 0;
    this.decisions = [];
    this.attemptBacktracks = 0;
    this.clearQueue();
    this.touched = [];
    this.stamp += 1;

    if (this.frame !== null && !this.applyFrame(this.frame))
      return false;

    for (const [cell, tile] of this.anchors) {
      if (this.pinMap.has(cell))
        continue;
      if (!this.hasCandidate(cell, tile) || !this.collapse(cell, tile))
        return false;
    }
    for (const [cell, tile] of this.pinMap) {
      if (!this.hasCandidate(cell, tile))
        return false;
      if (!this.collapse(cell, tile))
        return false;
    }
    this.updateDone();
    return true;
  }

  /** Keeps only the tiles whose outward edges show the frame socket on border cells. */
  private applyFrame(frame: string): boolean {
    const { cols, rows, tileCount } = this;
    for (let cell = 0; cell < this.cellCount; cell += 1) {
      const cx = cell % cols;
      const cy = (cell / cols) | 0;
      const outward: Direction[] = [];
      if (cy === 0)
        outward.push(0);
      if (cx === cols - 1)
        outward.push(1);
      if (cy === rows - 1)
        outward.push(2);
      if (cx === 0)
        outward.push(3);
      if (outward.length === 0)
        continue;
      for (let tile = 0; tile < tileCount; tile += 1) {
        const { sockets } = this.tileset.tiles[tile];
        if (outward.some((direction) => sockets[direction] !== frame) && !this.remove(cell, tile))
          return false;
      }
      this.enqueue(cell);
    }
    return this.propagate();
  }

  private updateDone(): void {
    if (this.status === 'running' && this.resolved === this.cellCount)
      this.status = 'done';
  }

  private markDirty(cell: number): void {
    if (this.dirtyFlag[cell] === 0) {
      this.dirtyFlag[cell] = 1;
      this.dirtyList.push(cell);
    }
  }

  private touch(cell: number): void {
    if (this.touchStamp[cell] !== this.stamp) {
      this.touchStamp[cell] = this.stamp;
      this.touched.push(cell);
    }
    this.markDirty(cell);
  }

  private pushTrail(entry: number): void {
    if (this.trailLength === this.trail.length) {
      const grown = new Int32Array(this.trail.length * 2);
      grown.set(this.trail);
      this.trail = grown;
    }
    this.trail[this.trailLength] = entry;
    this.trailLength += 1;
  }

  /** Rules a tile out of a cell. Returns false when the cell is left with nothing. */
  private remove(cell: number, tile: number): boolean {
    const index = cell * this.words + (tile >>> 5);
    const bit = 1 << (tile & 31);
    if ((this.dom[index] & bit) === 0)
      return true;
    this.dom[index] &= ~bit;
    const before = this.count[cell];
    this.count[cell] = before - 1;
    this.sumW[cell] -= this.weights[tile];
    this.sumWL[cell] -= this.weightLogs[tile];
    if (before === 2)
      this.resolved += 1;
    else if (before === 1)
      this.resolved -= 1;
    this.pushTrail(cell * this.tileCount + tile);
    this.touch(cell);
    return before > 1;
  }

  private undoTo(mark: number): void {
    while (this.trailLength > mark) {
      this.trailLength -= 1;
      const entry = this.trail[this.trailLength];
      const cell = (entry / this.tileCount) | 0;
      const tile = entry - cell * this.tileCount;
      this.dom[cell * this.words + (tile >>> 5)] |= 1 << (tile & 31);
      const before = this.count[cell];
      this.count[cell] = before + 1;
      this.sumW[cell] += this.weights[tile];
      this.sumWL[cell] += this.weightLogs[tile];
      if (before === 0)
        this.resolved += 1;
      else if (before === 1)
        this.resolved -= 1;
      this.markDirty(cell);
    }
    this.touched = [];
    this.stamp += 1;
  }

  private enqueue(cell: number): void {
    if (this.queued[cell] === 1)
      return;
    this.queued[cell] = 1;
    this.queue[(this.queueHead + this.queueSize) % this.cellCount] = cell;
    this.queueSize += 1;
  }

  private clearQueue(): void {
    while (this.queueSize > 0) {
      this.queued[this.queue[this.queueHead]] = 0;
      this.queueHead = (this.queueHead + 1) % this.cellCount;
      this.queueSize -= 1;
    }
    this.queueHead = 0;
  }

  /** AC-3 style propagation over a queue of cells whose candidates changed. */
  private propagate(): boolean {
    const { words, cols, rows, dom, scratch } = this;
    while (this.queueSize > 0) {
      const cell = this.queue[this.queueHead];
      this.queueHead = (this.queueHead + 1) % this.cellCount;
      this.queueSize -= 1;
      this.queued[cell] = 0;
      const cx = cell % cols;
      const cy = (cell / cols) | 0;
      const base = cell * words;

      for (let d = 0; d < 4; d += 1) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows)
          continue;
        const neighbour = ny * cols + nx;
        const compat = this.tileset.compat[d];

        scratch.fill(0);
        for (let w = 0; w < words; w += 1) {
          let bits = dom[base + w];
          while (bits !== 0) {
            const low = bits & -bits;
            const row = compat[(w << 5) + (31 - Math.clz32(low))];
            for (let k = 0; k < words; k += 1)
              scratch[k] |= row[k];
            bits ^= low;
          }
        }

        let changed = false;
        const nBase = neighbour * words;
        for (let w = 0; w < words; w += 1) {
          const current = dom[nBase + w];
          let removed = current & ~scratch[w];
          if (removed === 0)
            continue;
          changed = true;
          while (removed !== 0) {
            const low = removed & -removed;
            if (!this.remove(neighbour, (w << 5) + (31 - Math.clz32(low)))) {
              this.clearQueue();
              return false;
            }
            removed ^= low;
          }
        }
        if (changed)
          this.enqueue(neighbour);
      }
    }
    return true;
  }

  private collapse(cell: number, tile: number): boolean {
    const base = cell * this.words;
    for (let w = 0; w < this.words; w += 1) {
      let bits = this.dom[base + w];
      while (bits !== 0) {
        const low = bits & -bits;
        const other = (w << 5) + (31 - Math.clz32(low));
        if (other !== tile)
          this.remove(cell, other);
        bits ^= low;
      }
    }
    this.enqueue(cell);
    return this.propagate();
  }

  private ban(cell: number, tile: number): boolean {
    if (!this.remove(cell, tile))
      return false;
    this.enqueue(cell);
    return this.propagate();
  }

  /** Lowest-entropy unresolved cell; ties are broken with the seeded RNG. */
  private pickCell(replayOnly: boolean): number {
    let best = -1;
    let bestEntropy = Infinity;
    let ties = 0;
    for (let cell = 0; cell < this.cellCount; cell += 1) {
      if (this.count[cell] <= 1)
        continue;
      if (replayOnly) {
        const wanted = this.preferred[cell];
        if (wanted < 0)
          continue;
        if (!this.hasCandidate(cell, wanted)) {
          this.preferred[cell] = -1;
          continue;
        }
      }
      const entropy = Math.log(this.sumW[cell]) - this.sumWL[cell] / this.sumW[cell];
      if (entropy < bestEntropy - TIE_EPSILON) {
        bestEntropy = entropy;
        best = cell;
        ties = 1;
      }
      else if (entropy <= bestEntropy + TIE_EPSILON) {
        ties += 1;
        if (this.rng.next() * ties < 1)
          best = cell;
      }
    }
    return best;
  }

  private chooseTile(cell: number): number {
    const wanted = this.preferred[cell];
    if (wanted >= 0 && this.hasCandidate(cell, wanted))
      return wanted;
    let remaining = this.rng.next() * this.sumW[cell];
    let last = -1;
    const base = cell * this.words;
    for (let w = 0; w < this.words; w += 1) {
      let bits = this.dom[base + w];
      while (bits !== 0) {
        const low = bits & -bits;
        const tile = (w << 5) + (31 - Math.clz32(low));
        last = tile;
        remaining -= this.weights[tile];
        if (remaining <= 0)
          return tile;
        bits ^= low;
      }
    }
    return last;
  }

  /**
   * One collapse with propagation and recovery. Returns null in replay mode when no cell
   * wants its old tile back any more.
   */
  private advance(replayOnly: boolean): StepEvent | null {
    const cell = this.pickCell(replayOnly);
    if (cell < 0) {
      if (replayOnly)
        return null;
      this.updateDone();
      return emptyEvent(this.status === 'failed' ? 'failed' : 'done');
    }

    const tile = this.chooseTile(cell);
    const event = emptyEvent('collapse');
    event.cell = cell;
    event.tile = tile;
    this.touched = [];
    this.stamp += 1;
    if (!replayOnly)
      this.stats.steps += 1;

    this.decisions.push({ cell, tile, trailMark: this.trailLength });
    let ok = this.collapse(cell, tile);
    while (!ok) {
      event.contradiction = true;
      this.stats.contradictions += 1;
      const outcome = this.recover(event);
      if (outcome === 'failed') {
        event.kind = 'failed';
        return event;
      }
      if (outcome === 'restarted') {
        event.kind = 'restart';
        event.restarted = true;
        return event;
      }
      ok = true;
    }

    event.propagated = this.touched.filter((other) => other !== cell);
    this.updateDone();
    return event;
  }

  private recover(event: StepEvent): 'ok' | 'restarted' | 'failed' {
    for (;;) {
      if (this.attemptBacktracks >= this.maxBacktracks)
        return this.restart();
      const decision = this.decisions.pop();
      if (!decision) {
        this.status = 'failed';
        return 'failed';
      }
      this.undoTo(decision.trailMark);
      this.stats.backtracks += 1;
      this.attemptBacktracks += 1;
      event.backtracks += 1;
      if (this.ban(decision.cell, decision.tile))
        return 'ok';
      this.stats.contradictions += 1;
    }
  }

  private restart(): 'restarted' | 'failed' {
    this.stats.restarts += 1;
    if (this.stats.restarts > this.maxRestarts) {
      this.status = 'failed';
      return 'failed';
    }
    if (!this.initState()) {
      this.status = 'failed';
      return 'failed';
    }
    return 'restarted';
  }
}

/* -------------------------------------------------------------------------- */
/* Verification helpers                                                       */
/* -------------------------------------------------------------------------- */

/** Counts adjacent pairs of settled cells whose sockets do not fit. Zero for a valid map. */
export function countViolations(engine: WfcEngine): number {
  const { cols, rows, tileset } = engine;
  let violations = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const a = engine.tileAt(y * cols + x);
      if (a < 0)
        continue;
      for (const direction of [1, 2] as const) {
        const nx = x + DX[direction];
        const ny = y + DY[direction];
        if (nx >= cols || ny >= rows)
          continue;
        const b = engine.tileAt(ny * cols + nx);
        if (b < 0)
          continue;
        if (!socketsFit(tileset.tiles[a].sockets[direction], tileset.tiles[b].sockets[oppositeDirection(direction)]))
          violations += 1;
      }
    }
  }
  return violations;
}
