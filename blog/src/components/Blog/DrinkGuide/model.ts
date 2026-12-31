import type { Locale } from '../../../i18n/types';

export function beerAbv(og: number, fg: number) {
  return (og - fg) * 131.25;
}

export function apparentAttenuation(og: number, fg: number) {
  if (og <= 1)
    return 0;
  return ((og - fg) / (og - 1)) * 100;
}

export function buGuRatio(ibu: number, og: number) {
  const gu = (og - 1) * 1000;
  if (gu <= 0)
    return 0;
  return ibu / gu;
}

export function tinsethUtilization(boilMinutes: number, og = 1.055) {
  const bigness = 1.65 * (0.000125 ** (og - 1));
  const boilFactor = (1 - Math.exp(-0.04 * Math.max(0, boilMinutes))) / 4.15;
  return bigness * boilFactor;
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

export function sakeDesignations(remaining: number, added: boolean) {
  const list: string[] = [];
  if (!added) {
    list.push('junmai');
    if (remaining <= 60) {
      list.push('tokubetsu-junmai', 'junmai-ginjo');
    }
    if (remaining <= 50) {
      list.push('junmai-daiginjo');
    }
  }
  else {
    if (remaining <= 70)
      list.push('honjozo');
    if (remaining <= 60)
      list.push('tokubetsu-honjozo', 'ginjo');
    if (remaining <= 50)
      list.push('daiginjo');
  }
  return list;
}

export function dilution(abv: number, whisky: number, water: number) {
  return abv * whisky / (whisky + water);
}

/**
 * Qualitative surface enrichment score (0..100) for amphipathic guaiacol molecules
 * based on Karlsson & Friedman (2017): clustered in bulk above ~59% ABV, migrating
 * toward the liquid-air interface below ~45% ABV.
 */
export function guaiacolSurfaceIndex(abv: number) {
  if (abv >= 62)
    return 18;
  if (abv <= 25)
    return 94;
  const t = (62 - abv) / (62 - 25);
  return Math.round(18 + 76 * (1 / (1 + Math.exp(-7 * (t - 0.45)))));
}

export function maltBlend(same: boolean, percentB: number, locale: Locale = 'ko') {
  const single = same || percentB === 0 || percentB === 100;
  return {
    name: { ko: ['싱글 몰트', '블렌디드 몰트'], en: ['Single malt', 'Blended malt'], jp: ['シングルモルト', 'ブレンデッドモルト'] }[locale][single ? 0 : 1],
    age: percentB === 100 ? 18 : 12,
  };
}

export function stillRefluxScore(tallNeck: boolean, lyneAngle: 'up' | 'flat' | 'down', condenser: 'shell' | 'worm') {
  let score = 50;
  score += tallNeck ? 22 : -18;
  score += lyneAngle === 'up' ? 18 : lyneAngle === 'down' ? -18 : 0;
  score += condenser === 'shell' ? 10 : -14;
  return Math.max(5, Math.min(98, score));
}
