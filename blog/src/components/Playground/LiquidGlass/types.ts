export type LensShape = 'pill' | 'circle' | 'card' | 'squircle';

export type SurfaceProfile = 'bevel' | 'convex' | 'ripple';

export type SceneId = 'specimen' | 'grid' | 'cards';

export type CompareMode = 'liquid' | 'blur' | 'split';

export interface GlassSettings {
  shape: LensShape;
  profile: SurfaceProfile;
  scale: number;
  blur: number;
  chromatic: number;
  highlight: number;
  scene: SceneId;
  compareMode: CompareMode;
}

export interface LensDimensions {
  width: number;
  height: number;
  borderRadius: string;
}

export interface Point {
  x: number;
  y: number;
}

export const DEFAULT_SETTINGS: GlassSettings = {
  shape: 'pill',
  profile: 'bevel',
  scale: 38,
  blur: 1,
  chromatic: 30,
  highlight: 70,
  scene: 'specimen',
  compareMode: 'liquid',
};

export const LENS_DIMENSIONS: Record<LensShape, LensDimensions> = {
  pill: { width: 236, height: 92, borderRadius: '9999px' },
  circle: { width: 156, height: 156, borderRadius: '9999px' },
  card: { width: 236, height: 152, borderRadius: '24px' },
  squircle: { width: 168, height: 168, borderRadius: '30%' },
};
