export type LabLocale = 'ko' | 'en' | 'jp';

export type PrismGeometryId = 'torusKnot' | 'crystal' | 'ribbon';
export type PrismDebugView = 'glass' | 'normals' | 'fresnel';

export type RaymarchDebugMode = 'iridescent' | 'normals' | 'steps' | 'depth';

export type CurlPointerMode = 'attract' | 'repel' | 'vortex';
export type CurlDensityId = '3k' | '8k' | '14k';

export type PostProcessStyleId = 'gloss' | 'bayer' | 'halftone' | 'crt';

export interface OptionItem<T extends string> {
  value: T;
  label: string;
}

export interface LabComponentProps {
  locale?: LabLocale;
}
