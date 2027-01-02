export type LabLocale = 'ko' | 'en' | 'jp';

export interface OptionItem<T extends string> {
  readonly value: T;
  readonly label: string;
}

export type InpRating = 'good' | 'needs-improvement' | 'poor';

export const FRAME_BUDGET_MS = 1000 / 60;
export const LONG_TASK_THRESHOLD_MS = 50;
export const INP_GOOD_THRESHOLD_MS = 200;
export const INP_POOR_THRESHOLD_MS = 500;

export function classifyInp(totalMs: number): InpRating {
  if (totalMs <= INP_GOOD_THRESHOLD_MS)
    return 'good';
  if (totalMs <= INP_POOR_THRESHOLD_MS)
    return 'needs-improvement';
  return 'poor';
}
