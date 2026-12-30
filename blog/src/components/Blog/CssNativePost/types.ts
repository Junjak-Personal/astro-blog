export type LabLocale = 'ko' | 'en' | 'jp';

export interface OptionItem<T extends string> {
  value: T;
  label: string;
}

export interface LabComponentProps {
  locale?: LabLocale;
}

/** `auto` follows feature detection, the other two are explicit user choices. */
export type EngineChoice = 'auto' | 'native' | 'fallback';
export type Engine = 'native' | 'fallback';

export type PlacementMode = 'stage' | 'popover';
export type TryTactic = 'flip-block' | 'flip-inline' | 'flip-block flip-inline';

export type DiscreteTarget = 'popover' | 'dialog' | 'details';
export type DiscreteVariant = 'native' | 'fallback';
export type DetailsEngine = 'interpolate' | 'calc-size' | 'grid';

export type LogicDemo = 'radial' | 'variant' | 'attr';
export type VariantId = 'neutral' | 'info' | 'success' | 'danger';

export type CarouselDemo = 'carousel' | 'sticky';

export type CornerKeyword = 'round' | 'squircle' | 'scoop' | 'notch' | 'bevel' | 'superellipse';

export interface SupportItem {
  id: string;
  label: string;
  /** `null` until the client has probed the browser (keeps SSR and hydration identical). */
  supported: boolean | null;
}
