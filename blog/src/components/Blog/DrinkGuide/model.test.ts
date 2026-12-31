import { describe, expect, it } from 'vitest';
import {
  apparentAttenuation,
  beerAbv,
  buGuRatio,
  dilution,
  ginjoClasses,
  guaiacolSurfaceIndex,
  maltBlend,
  sakeDesignations,
  stillRefluxScore,
  tinsethUtilization,
} from './model';

describe('tasting guides', () => {
  it('estimates ABV and apparent attenuation from gravity', () => {
    expect(beerAbv(1.056, 1.012)).toBeCloseTo(5.775);
    expect(apparentAttenuation(1.056, 1.012)).toBeCloseTo(78.57, 1);
    expect(buGuRatio(56, 1.056)).toBeCloseTo(1.0, 2);
    expect(tinsethUtilization(60, 1.055)).toBeGreaterThan(tinsethUtilization(15, 1.055));
    expect(tinsethUtilization(0, 1.055)).toBe(0);
  });
  it('includes the exact polishing thresholds', () => {
    expect(ginjoClasses(50, false)).toBe('준마이긴죠 · 준마이다이긴죠');
    expect(ginjoClasses(51, false)).toBe('준마이긴죠');
    expect(ginjoClasses(60, true)).toBe('긴죠');
    expect(ginjoClasses(61, true)).toBe('');
    expect(sakeDesignations(50, false)).toContain('junmai-daiginjo');
    expect(sakeDesignations(70, true)).toEqual(['honjozo']);
  });
  it('uses only the distilleries actually present and the youngest malt', () => {
    expect(maltBlend(false, 0)).toEqual({ name: '싱글 몰트', age: 12 });
    expect(maltBlend(false, 99)).toEqual({ name: '블렌디드 몰트', age: 12 });
    expect(maltBlend(true, 99)).toEqual({ name: '싱글 몰트', age: 12 });
    expect(maltBlend(false, 100)).toEqual({ name: '싱글 몰트', age: 18 });
  });
  it('localizes calculated names without changing classification', () => {
    expect(ginjoClasses(50, false, 'en')).toBe('Junmai Ginjo · Junmai Daiginjo');
    expect(ginjoClasses(55, true, 'jp')).toBe('吟醸');
    expect(maltBlend(false, 99, 'jp')).toEqual({ name: 'ブレンデッドモルト', age: 12 });
    expect(maltBlend(false, 100, 'en')).toEqual({ name: 'Single malt', age: 18 });
  });
  it('matches the dilution table and guaiacol surface migration trend', () => {
    expect([0, 1, 3, 5].map((w) => dilution(64.1, 10, w).toFixed(1))).toEqual(['64.1', '58.3', '49.3', '42.7']);
    expect(guaiacolSurfaceIndex(40)).toBeGreaterThan(guaiacolSurfaceIndex(62));
  });
  it('orders pot still reflux by geometry and condenser', () => {
    expect(stillRefluxScore(true, 'up', 'shell')).toBeGreaterThan(stillRefluxScore(false, 'down', 'worm'));
  });
});
