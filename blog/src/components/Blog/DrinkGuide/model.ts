import type { Locale } from '../../../i18n/types';

export function beerAbv(og: number, fg: number) {
  return (og - fg) * 131.25;
}

export function ginjoClasses(remaining: number, added: boolean, locale: Locale = 'ko') {
  const [junmai, ginjo, daiginjo] = {
    ko: ['준마이', '긴죠', '다이긴죠'],
    en: ['Junmai ', 'Ginjo', 'Daiginjo'],
    jp: ['純米', '吟醸', '大吟醸'],
  }[locale];
  const prefix = added ? '' : junmai;
  return [remaining <= 60 && `${prefix}${ginjo}`, remaining <= 50 && `${prefix}${daiginjo}`].filter(Boolean).join(' · ');
}

export function dilution(abv: number, whisky: number, water: number) {
  return abv * whisky / (whisky + water);
}

export function maltBlend(same: boolean, percentB: number, locale: Locale = 'ko') {
  const single = same || percentB === 0 || percentB === 100;
  return {
    name: { ko: ['싱글 몰트', '블렌디드 몰트'], en: ['Single malt', 'Blended malt'], jp: ['シングルモルト', 'ブレンデッドモルト'] }[locale][single ? 0 : 1],
    age: percentB === 100 ? 18 : 12,
  };
}
