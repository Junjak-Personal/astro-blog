export type DitherAlgorithm
  = | 'bayer-2'
    | 'bayer-4'
    | 'bayer-8'
    | 'floyd-steinberg'
    | 'atkinson'
    | 'sierra-lite'
    | 'blue-noise'
    | 'braille'
    | 'ascii';

export type AlgorithmGroup = 'ordered' | 'diffusion' | 'noise' | 'text';

export type AlgorithmMeta = {
  id: DitherAlgorithm;
  label: string;
  shortLabel: string;
  group: AlgorithmGroup;
};

export type RgbColor = readonly [number, number, number];

export type PaletteId
  = | 'classic-mac'
    | 'e-ink'
    | 'gameboy'
    | 'amber-crt'
    | 'thermal'
    | 'custom';

export type PalettePreset = {
  id: Exclude<PaletteId, 'custom'>;
  label: string;
  /** Hex colors ordered from darkest tone to lightest tone. */
  hexColors: readonly string[];
  /** Whether empty canvas background is dark (e.g. CRT phosphor) or light (paper). */
  paperTone: 'light' | 'dark';
};

export type SampleId = 'sphere' | 'architecture' | 'alpine' | 'bust';

export type SampleMeta = {
  id: SampleId;
  label: Record<'ko' | 'en' | 'jp', string>;
};

export type DitherParams = {
  algorithm: DitherAlgorithm;
  paletteId: PaletteId;
  customForeground: string;
  customBackground: string;
  cellSize: number;
  contrast: number;
  brightness: number;
  threshold: number;
  invert: boolean;
};

export type DitherResult = {
  /** Pixel buffer at gridWidth × gridHeight for pixel modes, or null for text-only draw. */
  pixels: Uint8ClampedArray;
  gridWidth: number;
  gridHeight: number;
  /** Non-null only for braille and ascii modes. */
  textOutput: string | null;
  textCols: number;
  textRows: number;
  /** Resolved background & foreground hex for text canvas rendering. */
  textBgHex: string;
  textFgHex: string;
  /** Computation time in milliseconds. */
  durationMs: number;
};

export type LabLocale = 'ko' | 'en' | 'jp';
