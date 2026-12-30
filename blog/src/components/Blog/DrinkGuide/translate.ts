import type { Locale } from '../../../i18n/types';

export function translator(locale: Locale) {
  return (ko: string, en: string, jp: string) => ({ ko, en, jp })[locale];
}
