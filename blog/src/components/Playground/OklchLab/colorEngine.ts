export type OklabColor = {
  l: number;
  a: number;
  b: number;
};

export type OklchColor = {
  l: number; // 0..1
  c: number; // 0..0.4
  h: number; // 0..360
};

export type LinearRgb = {
  r: number;
  g: number;
  b: number;
};

export type SrgbColor = {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
};

export type GamutStatus = 'srgb' | 'p3' | 'out';

export type WcagGrade = 'AAA' | 'AA' | 'AA+' | 'Fail';

export type ApcaTier = 'Body+' | 'Body' | 'Content' | 'Large' | 'Spot' | 'Low';

export type ContrastReport = {
  wcag: number;
  wcagGrade: WcagGrade;
  apca: number; // signed Lc: positive = dark text on light bg, negative = light text on dark bg
  apcaTier: ApcaTier;
};

export type ScaleStep = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;

export const SCALE_STEPS: readonly ScaleStep[] = [
  50,
  100,
  200,
  300,
  400,
  500,
  600,
  700,
  800,
  900,
  950,
] as const;

export type ScaleOptions = {
  chromaCurve: number; // 0..1 (0 = strong bell taper at extremes, 1 = high chroma preservation)
  lightHueShift: number; // -30..30 deg toward step 50
  darkHueShift: number; // -30..30 deg toward step 950
};

export type ScaleSwatch = {
  step: ScaleStep;
  oklch: OklchColor; // sRGB-mapped OKLCH
  rawOklch: OklchColor; // requested OKLCH before sRGB clipping (may be P3)
  gamut: GamutStatus;
  hex: string;
  cssOklch: string;
  isAnchor: boolean;
  onWhite: ContrastReport; // swatch as text on #ffffff
  onBlack: ContrastReport; // swatch as text on #000000
  whiteOnSwatch: ContrastReport; // #ffffff text on swatch bg
  blackOnSwatch: ContrastReport; // #000000 text on swatch bg
  autoForeground: '#ffffff' | '#000000';
  autoContrast: ContrastReport;
};

export type HueComparisonSample = {
  hue: number;
  hslHex: string;
  hslGrayHex: string;
  hslOklabL: number;
  hslLuminance: number;
  oklchHex: string;
  oklchCss: string;
  oklchGrayHex: string;
  oklchActualL: number;
  oklchLuminance: number;
  oklchC: number;
};

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const GAMUT_EPSILON = 1e-6;
const MAX_SEARCH_CHROMA = 0.4;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeHue(hue: number): number {
  const normalized = hue % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

export function oklchToOklab(color: OklchColor): OklabColor {
  const rad = normalizeHue(color.h) * DEG_TO_RAD;
  return {
    l: color.l,
    a: color.c * Math.cos(rad),
    b: color.c * Math.sin(rad),
  };
}

export function oklabToOklch(color: OklabColor): OklchColor {
  const c = Math.hypot(color.a, color.b);
  const h = c < 1e-7 ? 0 : normalizeHue(Math.atan2(color.b, color.a) * RAD_TO_DEG);
  return {
    l: color.l,
    c,
    h,
  };
}

/**
 * Björn Ottosson's OKLab to Linear sRGB conversion (CSS Color 4 specification).
 */
export function oklabToLinearSrgb(color: OklabColor): LinearRgb {
  const lPrime = color.l + 0.3963377774 * color.a + 0.2158037573 * color.b;
  const mPrime = color.l - 0.1055613458 * color.a - 0.0638541728 * color.b;
  const sPrime = color.l - 0.0894841775 * color.a - 1.291485548 * color.b;

  const l = lPrime * lPrime * lPrime;
  const m = mPrime * mPrime * mPrime;
  const s = sPrime * sPrime * sPrime;

  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

/**
 * Linear sRGB to OKLab conversion (CSS Color 4 specification).
 */
export function linearSrgbToOklab(rgb: LinearRgb): OklabColor {
  const l = 0.4122214708 * rgb.r + 0.5363325363 * rgb.g + 0.0514459929 * rgb.b;
  const m = 0.2119034982 * rgb.r + 0.6806995451 * rgb.g + 0.1073969566 * rgb.b;
  const s = 0.0883024619 * rgb.r + 0.2817188376 * rgb.g + 0.6299787005 * rgb.b;

  const lPrime = Math.cbrt(l);
  const mPrime = Math.cbrt(m);
  const sPrime = Math.cbrt(s);

  return {
    l: 0.2104542553 * lPrime + 0.793617785 * mPrime - 0.0040720468 * sPrime,
    a: 1.9779984951 * lPrime - 2.428592205 * mPrime + 0.4505937099 * sPrime,
    b: 0.0259040371 * lPrime + 0.7827717662 * mPrime - 0.808675766 * sPrime,
  };
}

export function oklchToLinearSrgb(color: OklchColor): LinearRgb {
  return oklabToLinearSrgb(oklchToOklab(color));
}

/**
 * Linear sRGB (D65) to Linear Display-P3 (D65) matrix.
 */
export function linearSrgbToLinearP3(rgb: LinearRgb): LinearRgb {
  return {
    r: 0.8224619687 * rgb.r + 0.1775380313 * rgb.g,
    g: 0.0331941989 * rgb.r + 0.9668058011 * rgb.g,
    b: 0.0170826307 * rgb.r + 0.0723974407 * rgb.g + 0.9105199286 * rgb.b,
  };
}

export function isLinearRgbInGamut(rgb: LinearRgb, epsilon = GAMUT_EPSILON): boolean {
  return (
    rgb.r >= -epsilon
    && rgb.r <= 1 + epsilon
    && rgb.g >= -epsilon
    && rgb.g <= 1 + epsilon
    && rgb.b >= -epsilon
    && rgb.b <= 1 + epsilon
  );
}

export function isInSrgbGamut(color: OklchColor): boolean {
  if (color.l < -GAMUT_EPSILON || color.l > 1 + GAMUT_EPSILON)
    return false;
  return isLinearRgbInGamut(oklchToLinearSrgb(color));
}

export function isInP3Gamut(color: OklchColor): boolean {
  if (color.l < -GAMUT_EPSILON || color.l > 1 + GAMUT_EPSILON)
    return false;
  const linSrgb = oklchToLinearSrgb(color);
  return isLinearRgbInGamut(linearSrgbToLinearP3(linSrgb));
}

export function getGamutStatus(color: OklchColor): GamutStatus {
  if (color.l < -GAMUT_EPSILON || color.l > 1 + GAMUT_EPSILON)
    return 'out';
  const linSrgb = oklchToLinearSrgb(color);
  if (isLinearRgbInGamut(linSrgb))
    return 'srgb';
  if (isLinearRgbInGamut(linearSrgbToLinearP3(linSrgb)))
    return 'p3';
  return 'out';
}

/**
 * Binary-search maximum in-gamut Chroma for a fixed (L, H) in sRGB or Display-P3.
 */
export function maxChromaInGamut(l: number, h: number, gamut: 'srgb' | 'p3'): number {
  const clampedL = clamp(l, 0, 1);
  if (clampedL <= 0 || clampedL >= 1)
    return 0;

  const rad = normalizeHue(h) * DEG_TO_RAD;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);

  let low = 0;
  let high = MAX_SEARCH_CHROMA;

  for (let i = 0; i < 24; i++) {
    const mid = (low + high) * 0.5;
    const linSrgb = oklabToLinearSrgb({ l: clampedL, a: mid * cosH, b: mid * sinH });
    const inside = gamut === 'srgb'
      ? isLinearRgbInGamut(linSrgb, 0)
      : isLinearRgbInGamut(linearSrgbToLinearP3(linSrgb), 0);

    if (inside) {
      low = mid;
    }
    else {
      high = mid;
    }
  }

  return low;
}

/**
 * Clips Chroma via binary search while preserving Lightness (L) and Hue (H).
 */
export function clipOklchToGamut(color: OklchColor, gamut: 'srgb' | 'p3' = 'srgb'): OklchColor {
  const l = clamp(color.l, 0, 1);
  const h = normalizeHue(color.h);
  const c = Math.max(0, color.c);
  const candidate: OklchColor = { l, c, h };

  const inGamut = gamut === 'srgb' ? isInSrgbGamut(candidate) : isInP3Gamut(candidate);
  if (inGamut)
    return candidate;

  return {
    l,
    c: maxChromaInGamut(l, h, gamut),
    h,
  };
}

export function linearToSrgbChannel(channel: number): number {
  const c = clamp(channel, 0, 1);
  if (c <= 0.0031308)
    return 12.92 * c;
  return 1.055 * (c ** (1 / 2.4)) - 0.055;
}

export function srgbToLinearChannel(channel: number): number {
  const c = clamp(channel, 0, 1);
  if (c <= 0.04045)
    return c / 12.92;
  return ((c + 0.055) / 1.055) ** 2.4;
}

export function linearSrgbToSrgb(rgb: LinearRgb): SrgbColor {
  return {
    r: linearToSrgbChannel(rgb.r),
    g: linearToSrgbChannel(rgb.g),
    b: linearToSrgbChannel(rgb.b),
  };
}

export function srgbToLinearSrgb(rgb: SrgbColor): LinearRgb {
  return {
    r: srgbToLinearChannel(rgb.r),
    g: srgbToLinearChannel(rgb.g),
    b: srgbToLinearChannel(rgb.b),
  };
}

export function srgbToHex(rgb: SrgbColor): string {
  const toByte = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');
  return `#${toByte(rgb.r)}${toByte(rgb.g)}${toByte(rgb.b)}`;
}

export function hexToSrgb(hex: string): SrgbColor | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16) / 255;
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16) / 255;
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16) / 255;
    return { r, g, b };
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16) / 255;
    const g = Number.parseInt(cleaned.slice(2, 4), 16) / 255;
    const b = Number.parseInt(cleaned.slice(4, 6), 16) / 255;
    return { r, g, b };
  }
  return null;
}

export function hexToOklch(hex: string): OklchColor | null {
  const srgb = hexToSrgb(hex);
  if (!srgb)
    return null;
  return oklabToOklch(linearSrgbToOklab(srgbToLinearSrgb(srgb)));
}

export function oklchToSrgb(color: OklchColor): SrgbColor {
  const clipped = clipOklchToGamut(color, 'srgb');
  return linearSrgbToSrgb(oklchToLinearSrgb(clipped));
}

export function oklchToHex(color: OklchColor): string {
  return srgbToHex(oklchToSrgb(color));
}

export function formatOklchCss(color: OklchColor): string {
  const lPct = (clamp(color.l, 0, 1) * 100).toFixed(2);
  const cVal = Math.max(0, color.c).toFixed(4);
  const hVal = normalizeHue(color.h).toFixed(1);
  return `oklch(${lPct}% ${cVal} ${hVal})`;
}

export function hslToSrgb(h: number, s: number, l: number): SrgbColor {
  const hue = normalizeHue(h) / 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);

  if (sat === 0)
    return { r: light, g: light, b: light };

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;

  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0)
      tt += 1;
    if (tt > 1)
      tt -= 1;
    if (tt < 1 / 6)
      return p + (q - p) * 6 * tt;
    if (tt < 1 / 2)
      return q;
    if (tt < 2 / 3)
      return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  return {
    r: hue2rgb(hue + 1 / 3),
    g: hue2rgb(hue),
    b: hue2rgb(hue - 1 / 3),
  };
}

/**
 * WCAG 2.1 Relative Luminance (0..1).
 */
export function wcagRelativeLuminance(rgb: SrgbColor): number {
  const lin = srgbToLinearSrgb(rgb);
  return 0.2126 * lin.r + 0.7152 * lin.g + 0.0722 * lin.b;
}

/**
 * WCAG 2.1 Contrast Ratio (1..21).
 */
export function wcagContrastRatio(fg: SrgbColor, bg: SrgbColor): number {
  const y1 = wcagRelativeLuminance(fg);
  const y2 = wcagRelativeLuminance(bg);
  const lighter = Math.max(y1, y2);
  const darker = Math.min(y1, y2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getWcagGrade(ratio: number): WcagGrade {
  if (ratio >= 7)
    return 'AAA';
  if (ratio >= 4.5)
    return 'AA';
  if (ratio >= 3)
    return 'AA+';
  return 'Fail';
}

/**
 * APCA W3 0.0.98G-4g (SA98G) perceptual lightness contrast (Lc).
 * Positive Lc = dark text on light background; negative Lc = light text on dark background.
 */
export function apcaContrast(textRgb: SrgbColor, bgRgb: SrgbColor): number {
  const mainTRC = 2.4;
  const sRco = 0.2126729;
  const sGco = 0.7151522;
  const sBco = 0.072175;

  const normBG = 0.56;
  const normTXT = 0.57;
  const revTXT = 0.62;
  const revBG = 0.65;

  const blkThrs = 0.022;
  const blkClmp = 1.414;
  const scaleBoW = 1.14;
  const scaleWoB = 1.14;
  const loBoWoffset = 0.027;
  const loWoBoffset = 0.027;
  const loClip = 0.1;
  const deltaYmin = 0.0005;

  const toApcaY = (rgb: SrgbColor) => {
    const r = Math.round(clamp(rgb.r, 0, 1) * 255) / 255;
    const g = Math.round(clamp(rgb.g, 0, 1) * 255) / 255;
    const b = Math.round(clamp(rgb.b, 0, 1) * 255) / 255;
    let y = (r ** mainTRC) * sRco + (g ** mainTRC) * sGco + (b ** mainTRC) * sBco;
    if (y < blkThrs)
      y += (blkThrs - y) ** blkClmp;
    return y;
  };

  const yTxt = toApcaY(textRgb);
  const yBg = toApcaY(bgRgb);

  if (Math.abs(yBg - yTxt) < deltaYmin)
    return 0;

  if (yBg > yTxt) {
    const sapc = (yBg ** normBG - yTxt ** normTXT) * scaleBoW;
    return sapc < loClip ? 0 : (sapc - loBoWoffset) * 100;
  }

  const sapc = (yBg ** revBG - yTxt ** revTXT) * scaleWoB;
  return sapc > -loClip ? 0 : (sapc + loWoBoffset) * 100;
}

export function getApcaTier(lc: number): ApcaTier {
  const absLc = Math.abs(lc);
  if (absLc >= 90)
    return 'Body+';
  if (absLc >= 75)
    return 'Body';
  if (absLc >= 60)
    return 'Content';
  if (absLc >= 45)
    return 'Large';
  if (absLc >= 30)
    return 'Spot';
  return 'Low';
}

export function evaluateContrast(fg: SrgbColor, bg: SrgbColor): ContrastReport {
  const wcag = wcagContrastRatio(fg, bg);
  const apca = apcaContrast(fg, bg);
  return {
    wcag,
    wcagGrade: getWcagGrade(wcag),
    apca,
    apcaTier: getApcaTier(apca),
  };
}

const WHITE_SRGB: SrgbColor = { r: 1, g: 1, b: 1 };
const BLACK_SRGB: SrgbColor = { r: 0, g: 0, b: 0 };

export function selectAutoForeground(bgRgb: SrgbColor): {
  foreground: '#ffffff' | '#000000';
  whiteOnBg: ContrastReport;
  blackOnBg: ContrastReport;
} {
  const whiteOnBg = evaluateContrast(WHITE_SRGB, bgRgb);
  const blackOnBg = evaluateContrast(BLACK_SRGB, bgRgb);
  // Matches CSS contrast-color() target: maximize readability (APCA magnitude tie-broken by WCAG).
  const preferWhite = Math.abs(whiteOnBg.apca) > Math.abs(blackOnBg.apca)
    || (Math.abs(whiteOnBg.apca) === Math.abs(blackOnBg.apca) && whiteOnBg.wcag >= blackOnBg.wcag);

  return {
    foreground: preferWhite ? '#ffffff' : '#000000',
    whiteOnBg,
    blackOnBg,
  };
}

const BASE_LIGHTNESS_RAMP: Record<ScaleStep, number> = {
  50: 0.972,
  100: 0.935,
  200: 0.865,
  300: 0.775,
  400: 0.675,
  500: 0.575,
  600: 0.485,
  700: 0.405,
  800: 0.33,
  900: 0.255,
  950: 0.185,
};

/**
 * Generates an 11-step 50–950 color scale anchored on the picked OKLCH color.
 */
export function generateColorScale(base: OklchColor, options: ScaleOptions): ScaleSwatch[] {
  const baseL = clamp(base.l, 0.08, 0.96);
  const baseC = Math.max(0, base.c);
  const baseH = normalizeHue(base.h);

  // Pick the closest canonical step to anchor on the selected lightness.
  let anchorIndex = 5; // default 500
  let bestDist = Number.POSITIVE_INFINITY;
  SCALE_STEPS.forEach((step, idx) => {
    const dist = Math.abs(BASE_LIGHTNESS_RAMP[step] - baseL);
    if (dist < bestDist) {
      bestDist = dist;
      anchorIndex = idx;
    }
  });

  const anchorCanonicalL = BASE_LIGHTNESS_RAMP[SCALE_STEPS[anchorIndex]];
  const lightnessDelta = baseL - anchorCanonicalL;
  const anchorMaxSrgbC = Math.max(maxChromaInGamut(baseL, baseH, 'srgb'), 0.001);
  const relativeSaturation = clamp(baseC / anchorMaxSrgbC, 0, 1.35);

  return SCALE_STEPS.map((step, idx) => {
    const isAnchor = idx === anchorIndex;

    // Taper the lightness delta toward extremes so 50 stays pale and 950 stays deep.
    const distFromAnchor = Math.abs(idx - anchorIndex);
    const maxSpan = Math.max(anchorIndex, SCALE_STEPS.length - 1 - anchorIndex, 1);
    const edgeWeight = Math.max(0, 1 - distFromAnchor / maxSpan);
    const stepL = isAnchor
      ? baseL
      : clamp(BASE_LIGHTNESS_RAMP[step] + lightnessDelta * edgeWeight * 0.65, 0.12, 0.985);

    // Progressive hue shift toward light (50) and dark (950) ends.
    let hueShift = 0;
    if (idx < anchorIndex && anchorIndex > 0) {
      const t = (anchorIndex - idx) / anchorIndex;
      hueShift = options.lightHueShift * t;
    }
    else if (idx > anchorIndex && anchorIndex < SCALE_STEPS.length - 1) {
      const t = (idx - anchorIndex) / (SCALE_STEPS.length - 1 - anchorIndex);
      hueShift = options.darkHueShift * t;
    }
    const stepH = normalizeHue(baseH + hueShift);

    // Bell-shaped chroma profile blended with chromaCurve control.
    const stepMaxSrgbC = maxChromaInGamut(stepL, stepH, 'srgb');
    const bellFactor = Math.sin(clamp((stepL - 0.05) / 0.95, 0, 1) * Math.PI) ** 0.75;
    const curveMultiplier = (1 - options.chromaCurve) * bellFactor + options.chromaCurve;
    const targetC = isAnchor
      ? baseC
      : Math.min(baseC * (0.25 + 0.85 * curveMultiplier), stepMaxSrgbC * Math.min(relativeSaturation, 1) * (0.45 + 0.55 * curveMultiplier));

    const rawOklch: OklchColor = { l: stepL, c: Math.max(0, targetC), h: stepH };
    const gamut = getGamutStatus(rawOklch);
    const mappedOklch = clipOklchToGamut(rawOklch, 'srgb');
    const srgb = linearSrgbToSrgb(oklchToLinearSrgb(mappedOklch));
    const hex = srgbToHex(srgb);

    const onWhite = evaluateContrast(srgb, WHITE_SRGB);
    const onBlack = evaluateContrast(srgb, BLACK_SRGB);
    const { foreground: autoForeground, whiteOnBg, blackOnBg } = selectAutoForeground(srgb);

    return {
      step,
      oklch: mappedOklch,
      rawOklch,
      gamut,
      hex,
      cssOklch: formatOklchCss(mappedOklch),
      isAnchor,
      onWhite,
      onBlack,
      whiteOnSwatch: whiteOnBg,
      blackOnSwatch: blackOnBg,
      autoForeground,
      autoContrast: autoForeground === '#ffffff' ? whiteOnBg : blackOnBg,
    };
  });
}

/**
 * Generates 12 hue samples comparing HSL (constant HSL L) vs OKLCH (constant perceptual L).
 */
export function generateHslVsOklchComparison(
  lightness: number,
  targetChroma = 0.14,
  hslSaturation = 0.8,
): HueComparisonSample[] {
  const clampedL = clamp(lightness, 0.25, 0.88);
  const hues = Array.from({ length: 12 }, (_, idx) => idx * 30);

  return hues.map((hue) => {
    const hslSrgb = hslToSrgb(hue, hslSaturation, clampedL);
    const hslHex = srgbToHex(hslSrgb);
    const hslLin = srgbToLinearSrgb(hslSrgb);
    const hslLum = 0.2126 * hslLin.r + 0.7152 * hslLin.g + 0.0722 * hslLin.b;
    const hslGrayByte = linearToSrgbChannel(hslLum);
    const hslGrayHex = srgbToHex({ r: hslGrayByte, g: hslGrayByte, b: hslGrayByte });
    const hslOklabL = linearSrgbToOklab(hslLin).l;

    const maxC = maxChromaInGamut(clampedL, hue, 'srgb');
    const c = Math.min(targetChroma, maxC);
    const oklchColor: OklchColor = { l: clampedL, c, h: hue };
    const oklchLin = oklchToLinearSrgb(oklchColor);
    const oklchSrgb = linearSrgbToSrgb(oklchLin);
    const oklchHex = srgbToHex(oklchSrgb);
    const oklchLum = 0.2126 * clamp(oklchLin.r, 0, 1) + 0.7152 * clamp(oklchLin.g, 0, 1) + 0.0722 * clamp(oklchLin.b, 0, 1);
    const oklchGrayByte = linearToSrgbChannel(oklchLum);
    const oklchGrayHex = srgbToHex({ r: oklchGrayByte, g: oklchGrayByte, b: oklchGrayByte });
    const oklchActualL = linearSrgbToOklab({
      r: clamp(oklchLin.r, 0, 1),
      g: clamp(oklchLin.g, 0, 1),
      b: clamp(oklchLin.b, 0, 1),
    }).l;

    return {
      hue,
      hslHex,
      hslGrayHex,
      hslOklabL,
      hslLuminance: hslLum,
      oklchHex,
      oklchCss: formatOklchCss(oklchColor),
      oklchGrayHex,
      oklchActualL,
      oklchLuminance: oklchLum,
      oklchC: c,
    };
  });
}

export function sanitizeTokenName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'brand';
}

export function exportScaleAsCss(swatches: ScaleSwatch[], rawName: string): string {
  const name = sanitizeTokenName(rawName);
  const hexLines = swatches.map((s) => `  --color-${name}-${s.step}: ${s.hex};`);
  const fgLines = swatches.map((s) => `  --color-${name}-${s.step}-fg: ${s.autoForeground};`);
  const oklchLines = swatches.map((s) => `    --color-${name}-${s.step}: ${s.cssOklch};`);

  return [
    ':root {',
    ...hexLines,
    '',
    ...fgLines,
    '}',
    '',
    '@supports (color: oklch(0 0 0)) {',
    '  :root {',
    ...oklchLines,
    '  }',
    '}',
  ].join('\n');
}

export function exportScaleAsTailwindV4(swatches: ScaleSwatch[], rawName: string): string {
  const name = sanitizeTokenName(rawName);
  const lines = swatches.map((s) => `  --color-${name}-${s.step}: ${s.cssOklch}; /* ${s.hex} */`);
  return [
    '@theme {',
    ...lines,
    '}',
  ].join('\n');
}

export function exportScaleAsJson(swatches: ScaleSwatch[], rawName: string): string {
  const name = sanitizeTokenName(rawName);
  const tokens: Record<string, {
    hex: string;
    oklch: string;
    l: number;
    c: number;
    h: number;
    gamut: GamutStatus;
    autoForeground: string;
    contrast: {
      onWhite: { wcag: number; apcaLc: number };
      onBlack: { wcag: number; apcaLc: number };
    };
  }> = {};

  for (const s of swatches) {
    tokens[String(s.step)] = {
      hex: s.hex,
      oklch: s.cssOklch,
      l: Number(s.oklch.l.toFixed(4)),
      c: Number(s.oklch.c.toFixed(4)),
      h: Number(s.oklch.h.toFixed(1)),
      gamut: s.gamut,
      autoForeground: s.autoForeground,
      contrast: {
        onWhite: {
          wcag: Number(s.onWhite.wcag.toFixed(2)),
          apcaLc: Number(s.onWhite.apca.toFixed(1)),
        },
        onBlack: {
          wcag: Number(s.onBlack.wcag.toFixed(2)),
          apcaLc: Number(s.onBlack.apca.toFixed(1)),
        },
      },
    };
  }

  return JSON.stringify({ [name]: tokens }, null, 2);
}
