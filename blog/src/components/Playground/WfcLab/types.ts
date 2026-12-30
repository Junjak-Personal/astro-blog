export type LabLocale = 'ko' | 'en' | 'jp';

export type Localized = Record<LabLocale, string>;

/** Edge order is always clockwise from the top: north, east, south, west. */
export type Direction = 0 | 1 | 2 | 3;

export type TilesetId = 'island' | 'circuit' | 'roads';

export type Sockets = readonly [string, string, string, string];

export type TileSpec = {
  id: string;
  name: Localized;
  /**
   * One string per edge, each read clockwise around the tile
   * (north: left to right, east: top to bottom, south: right to left, west: bottom to top).
   * Two facing edges fit when one equals the reverse of the other.
   */
  sockets: Sockets;
  /** Total weight of the base tile. It is shared by its rotated variants. */
  weight: number;
  /**
   * How many quarter-turn variants to generate. When omitted, variants whose
   * sockets repeat an earlier rotation are dropped.
   */
  rotations?: 1 | 2 | 4;
  /** Fractional membership in weight groups; the group multipliers scale the tile weight. */
  tags?: Readonly<Record<string, number>>;
  /** Key the tile painter uses to pick a drawing routine. */
  art: string;
  /** Painter payload that rotates with the tile (island corner levels). */
  corners?: readonly [number, number, number, number];
};

export type WeightGroup = {
  id: string;
  name: Localized;
};

export type TilesetDef = {
  id: TilesetId;
  name: Localized;
  specs: readonly TileSpec[];
  groups: readonly WeightGroup[];
};

export type Tile = {
  index: number;
  specId: string;
  name: Localized;
  art: string;
  /** Quarter turns clockwise from the base drawing. */
  rotation: number;
  sockets: Sockets;
  weight: number;
  corners?: readonly [number, number, number, number];
};

export type CompiledTileset = {
  id: string;
  tiles: readonly Tile[];
  /** 32-bit words per tile bitset. */
  words: number;
  /** compat[direction][tile] is the bitset of tiles that may sit on that side of the tile. */
  compat: readonly (readonly Uint32Array[])[];
};

export type EngineStatus = 'running' | 'done' | 'failed';

export type StepKind = 'collapse' | 'restart' | 'done' | 'failed';

export type StepEvent = {
  kind: StepKind;
  /** The cell that was collapsed, or -1. */
  cell: number;
  /** The tile it was collapsed to, or -1. */
  tile: number;
  /** Cells whose candidates shrank because of this step, excluding the collapsed cell. */
  propagated: number[];
  contradiction: boolean;
  backtracks: number;
  restarted: boolean;
};

export type EngineStats = {
  steps: number;
  contradictions: number;
  backtracks: number;
  restarts: number;
  elapsedMs: number;
};

export type GridPreset = 's' | 'm' | 'l' | 'xl';
