import { describe, expect, it } from 'vitest';
import {
  apcaContrast,
  clipOklchToGamut,
  exportScaleAsCss,
  exportScaleAsJson,
  exportScaleAsTailwindV4,
  generateColorScale,
  generateHslVsOklchComparison,
  getGamutStatus,
  hexToOklch,
  hexToSrgb,
  isInP3Gamut,
  isInSrgbGamut,
  maxChromaInGamut,
  oklchToHex,
  wcagContrastRatio,
} from './colorEngine';

describe('colorEngine OKLCH math', () => {
  it('round-trips hex -> OKLCH -> hex accurately across primary and neutral colors', () => {
    const samples = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#10b981', '#3b82f6', '#f59e0b', '#71717a'];
    for (const hex of samples) {
      const oklch = hexToOklch(hex);
      expect(oklch).not.toBeNull();
      expect(oklchToHex(oklch!)).toBe(hex);
    }
  });

  it('distinguishes sRGB, Display-P3, and out-of-gamut colors', () => {
    const inSrgb = { l: 0.65, c: 0.12, h: 155 };
    expect(isInSrgbGamut(inSrgb)).toBe(true);
    expect(isInP3Gamut(inSrgb)).toBe(true);
    expect(getGamutStatus(inSrgb)).toBe('srgb');

    const srgbMax = maxChromaInGamut(0.7, 145, 'srgb');
    const p3Max = maxChromaInGamut(0.7, 145, 'p3');
    expect(p3Max).toBeGreaterThan(srgbMax + 0.02);

    const p3Only = { l: 0.7, c: (srgbMax + p3Max) / 2, h: 145 };
    expect(isInSrgbGamut(p3Only)).toBe(false);
    expect(isInP3Gamut(p3Only)).toBe(true);
    expect(getGamutStatus(p3Only)).toBe('p3');

    const outOfP3 = { l: 0.7, c: p3Max + 0.05, h: 145 };
    expect(isInP3Gamut(outOfP3)).toBe(false);
    expect(getGamutStatus(outOfP3)).toBe('out');
  });

  it('clips out-of-gamut chroma while preserving lightness and hue', () => {
    const raw = { l: 0.68, c: 0.35, h: 250 };
    const clipped = clipOklchToGamut(raw, 'srgb');
    expect(clipped.l).toBeCloseTo(raw.l, 6);
    expect(clipped.h).toBeCloseTo(raw.h, 6);
    expect(clipped.c).toBeLessThan(raw.c);
    expect(isInSrgbGamut(clipped)).toBe(true);
  });
});

describe('colorEngine WCAG 2.1 & APCA W3 0.0.98G-4g', () => {
  it('computes canonical WCAG 2.1 contrast ratios', () => {
    const white = hexToSrgb('#ffffff')!;
    const black = hexToSrgb('#000000')!;
    const gray76 = hexToSrgb('#767676')!;

    expect(wcagContrastRatio(black, white)).toBeCloseTo(21, 2);
    expect(wcagContrastRatio(white, white)).toBeCloseTo(1, 5);
    expect(wcagContrastRatio(gray76, white)).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrastRatio(gray76, white)).toBeLessThan(4.6);
  });

  it('computes canonical APCA 0.0.98G-4g Lc reference values', () => {
    const white = hexToSrgb('#ffffff')!;
    const black = hexToSrgb('#000000')!;
    const mid = hexToSrgb('#888888')!;

    // Black on White: ~ +106.04
    const blackOnWhite = apcaContrast(black, white);
    expect(blackOnWhite).toBeGreaterThan(105.5);
    expect(blackOnWhite).toBeLessThan(106.5);

    // White on Black: ~ -107.88
    const whiteOnBlack = apcaContrast(white, black);
    expect(whiteOnBlack).toBeLessThan(-107.3);
    expect(whiteOnBlack).toBeGreaterThan(-108.4);

    // Identical colors return 0
    expect(apcaContrast(mid, mid)).toBe(0);

    // Mid gray (#888) on white vs white on #888 shows APCA polarity asymmetry
    const midOnWhite = apcaContrast(mid, white);
    const whiteOnMid = apcaContrast(white, mid);
    expect(midOnWhite).toBeGreaterThan(60);
    expect(midOnWhite).toBeLessThan(66);
    expect(whiteOnMid).toBeLessThan(-65);
    expect(whiteOnMid).toBeGreaterThan(-72);
  });
});

describe('colorEngine palette scale, HSL comparison, and exporters', () => {
  it('generates 11 monotonically darkening swatches from 50 to 950 with hue shifts', () => {
    const swatches = generateColorScale(
      { l: 0.62, c: 0.16, h: 250 },
      { chromaCurve: 0.5, lightHueShift: -12, darkHueShift: 14 },
    );

    expect(swatches).toHaveLength(11);
    expect(swatches[0].step).toBe(50);
    expect(swatches[10].step).toBe(950);
    expect(swatches.filter((s) => s.isAnchor)).toHaveLength(1);

    for (let i = 1; i < swatches.length; i++) {
      expect(swatches[i].oklch.l).toBeLessThan(swatches[i - 1].oklch.l);
    }

    // Light shift applied at step 50, dark shift applied at step 950
    expect(swatches[0].oklch.h).toBeCloseTo(238, 1);
    expect(swatches[10].oklch.h).toBeCloseTo(264, 1);
  });

  it('shows drastically smaller perceptual lightness spread in OKLCH than HSL', () => {
    const rows = generateHslVsOklchComparison(0.62, 0.13, 0.8);
    expect(rows).toHaveLength(12);

    const hslLs = rows.map((r) => r.hslOklabL);
    const oklchLs = rows.map((r) => r.oklchActualL);

    const hslSpread = Math.max(...hslLs) - Math.min(...hslLs);
    const oklchSpread = Math.max(...oklchLs) - Math.min(...oklchLs);

    expect(hslSpread).toBeGreaterThan(0.25);
    expect(oklchSpread).toBeLessThan(0.01);
  });

  it('exports valid CSS (@supports), Tailwind v4 (@theme), and JSON', () => {
    const swatches = generateColorScale(
      { l: 0.6, c: 0.15, h: 160 },
      { chromaCurve: 0.5, lightHueShift: 0, darkHueShift: 0 },
    );

    const css = exportScaleAsCss(swatches, 'Emerald Brand');
    expect(css).toContain('--color-emerald-brand-500:');
    expect(css).toContain('@supports (color: oklch(0 0 0))');

    const tw = exportScaleAsTailwindV4(swatches, 'emerald');
    expect(tw).toContain('@theme {');
    expect(tw).toContain('--color-emerald-50: oklch(');

    const parsed = JSON.parse(exportScaleAsJson(swatches, 'emerald')) as Record<string, Record<string, { hex: string }>>;
    expect(parsed.emerald['500'].hex).toMatch(/^#[0-9a-f]{6}$/);
  });
});
