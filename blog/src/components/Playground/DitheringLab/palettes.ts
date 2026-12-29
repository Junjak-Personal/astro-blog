import type { AlgorithmMeta, PaletteId, PalettePreset, RgbColor } from './types';

export const ALGORITHMS: readonly AlgorithmMeta[] = [
  { id: 'bayer-2', label: 'Bayer 2×2', shortLabel: 'Bayer 2×2', group: 'ordered' },
  { id: 'bayer-4', label: 'Bayer 4×4', shortLabel: 'Bayer 4×4', group: 'ordered' },
  { id: 'bayer-8', label: 'Bayer 8×8', shortLabel: 'Bayer 8×8', group: 'ordered' },
  { id: 'floyd-steinberg', label: 'Floyd-Steinberg', shortLabel: 'Floyd-S', group: 'diffusion' },
  { id: 'atkinson', label: 'Atkinson', shortLabel: 'Atkinson', group: 'diffusion' },
  { id: 'sierra-lite', label: 'Sierra Lite', shortLabel: 'Sierra', group: 'diffusion' },
  { id: 'blue-noise', label: 'Blue Noise (IGN)', shortLabel: 'Blue Noise', group: 'noise' },
  { id: 'braille', label: 'Braille (점자)', shortLabel: 'Braille', group: 'text' },
  { id: 'ascii', label: 'ASCII', shortLabel: 'ASCII', group: 'text' },
] as const;

export const PALETTE_PRESETS: readonly PalettePreset[] = [
  {
    id: 'classic-mac',
    label: 'Classic Mac',
    hexColors: ['#111111', '#f7f7f5'],
    paperTone: 'light',
  },
  {
    id: 'e-ink',
    label: 'E-Ink Paper',
    hexColors: ['#25231f', '#eae5d9'],
    paperTone: 'light',
  },
  {
    id: 'gameboy',
    label: 'Game Boy',
    hexColors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
    paperTone: 'light',
  },
  {
    id: 'amber-crt',
    label: 'Amber CRT',
    hexColors: ['#160f04', '#ffb000'],
    paperTone: 'dark',
  },
  {
    id: 'thermal',
    label: 'Thermal Print',
    hexColors: ['#1e293b', '#f4f6f9'],
    paperTone: 'light',
  },
] as const;

export function parseHexRgb(hex: string): RgbColor {
  const cleaned = hex.replace('#', '').trim();
  const full = cleaned.length === 3
    ? cleaned.split('').map((ch) => ch + ch).join('')
    : cleaned;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num))
    return [17, 17, 17];
  return [(num >> 16) & 0xFF, (num >> 8) & 0xFF, num & 0xFF];
}

export function relativeLuminance(rgb: RgbColor): number {
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
}

export type ResolvedPalette = {
  /** RGB stops ordered darkest to lightest (used for tone quantization). */
  stops: RgbColor[];
  /** Background hex for text modes. */
  textBgHex: string;
  /** Foreground ink hex for text modes. */
  textFgHex: string;
  /** True when ink dots should represent dark tones; false when ink represents light phosphor. */
  inkRepresentsDark: boolean;
};

export function resolvePalette(
  paletteId: PaletteId,
  customForeground: string,
  customBackground: string,
): ResolvedPalette {
  if (paletteId === 'custom') {
    const fgRgb = parseHexRgb(customForeground);
    const bgRgb = parseHexRgb(customBackground);
    const fgLum = relativeLuminance(fgRgb);
    const bgLum = relativeLuminance(bgRgb);
    const inkRepresentsDark = fgLum <= bgLum;
    const stops = inkRepresentsDark ? [fgRgb, bgRgb] : [bgRgb, fgRgb];
    return {
      stops,
      textBgHex: customBackground,
      textFgHex: customForeground,
      inkRepresentsDark,
    };
  }

  const preset = PALETTE_PRESETS.find((item) => item.id === paletteId) ?? PALETTE_PRESETS[0];
  const stops = preset.hexColors.map(parseHexRgb);
  const inkRepresentsDark = preset.paperTone === 'light';
  const textBgHex = inkRepresentsDark
    ? preset.hexColors[preset.hexColors.length - 1]
    : preset.hexColors[0];
  const textFgHex = inkRepresentsDark
    ? preset.hexColors[0]
    : preset.hexColors[preset.hexColors.length - 1];

  return {
    stops,
    textBgHex,
    textFgHex,
    inkRepresentsDark,
  };
}
