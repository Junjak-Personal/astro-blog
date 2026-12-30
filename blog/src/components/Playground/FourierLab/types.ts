export type LabLocale = 'ko' | 'en' | 'jp';

export type LabMode = '2d' | '1d';

export type ShapeId = 'heart' | 'star' | 'spiral' | 'hangul' | 'note' | 'butterfly';

/** The 2D tab shows either one of the presets or a curve the visitor drew. */
export type ShapeSource = ShapeId | 'custom';

export type WaveKind = 'square' | 'sawtooth' | 'triangle';

export interface Point {
  x: number;
  y: number;
}

export interface Complex {
  re: number;
  im: number;
}

/**
 * One rotating circle of the decomposition: `re + i·im` is the complex coefficient c_f, so the term
 * is c_f · e^{2πi·f·t}. `amp` is the circle radius and `phase` its starting angle.
 */
export interface FourierTerm {
  freq: number;
  re: number;
  im: number;
  amp: number;
  phase: number;
}

export interface PathAnalysis {
  /** Number of arc-length samples the transform ran on. */
  count: number;
  /** Centroid that was subtracted before the transform (the DC term is therefore zero). */
  center: Point;
  /** Resampled path with the centroid removed. */
  samples: Point[];
  /** All terms, strongest first. */
  terms: FourierTerm[];
  /** sqrt(Σ amp²): the root-mean-square distance of the path from its centroid. */
  rmsRadius: number;
}

export interface Harmonic {
  /** Angular order n of the term `amp · sin(n·t)`. */
  n: number;
  /** Signed amplitude. */
  amp: number;
}

export interface OvershootReport {
  /** Where the partial sum peaks, in radians. */
  location: number;
  /** Largest value the partial sum reaches. */
  peak: number;
  /** (peak − 1) / jump: the Gibbs overshoot as a fraction of the jump height. */
  overshoot: number;
}
