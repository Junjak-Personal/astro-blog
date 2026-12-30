export type LabLocale = 'ko' | 'en' | 'jp';

export interface OptionItem<T extends string> {
  value: T;
  label: string;
}
