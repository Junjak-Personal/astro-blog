import type { DitherAlgorithm, DitherParams } from './types';
import { describe, expect, it } from 'vitest';
import { processDither } from './ditherEngine';
import { ALGORITHMS, PALETTE_PRESETS } from './palettes';

function createGradientBuffer(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const lum = Math.round(((x + y) / (width + height - 2)) * 255);
      const idx = (y * width + x) * 4;
      data[idx] = lum;
      data[idx + 1] = lum;
      data[idx + 2] = lum;
      data[idx + 3] = 255;
    }
  }
  return data;
}

const BASE_PARAMS: DitherParams = {
  algorithm: 'atkinson',
  paletteId: 'classic-mac',
  customForeground: '#0f172a',
  customBackground: '#f8fafc',
  cellSize: 2,
  contrast: 0,
  brightness: 0,
  threshold: 0,
  invert: false,
};

describe('ditherEngine', () => {
  const srcW = 128;
  const srcH = 96;
  const gradient = createGradientBuffer(srcW, srcH);

  it('produces valid non-uniform output for every pixel dithering algorithm', () => {
    const pixelAlgos: DitherAlgorithm[] = ALGORITHMS
      .filter((a) => a.group !== 'text')
      .map((a) => a.id);

    for (const algorithm of pixelAlgos) {
      const result = processDither(gradient, srcW, srcH, { ...BASE_PARAMS, algorithm });
      expect(result.gridWidth).toBe(64);
      expect(result.gridHeight).toBe(48);
      expect(result.pixels.length).toBe(64 * 48 * 4);
      expect(result.textOutput).toBeNull();
      expect(result.durationMs).toBeGreaterThanOrEqual(0);

      // Must contain at least 2 distinct luminance values (not blank)
      const uniqueR = new Set<number>();
      for (let i = 0; i < result.pixels.length; i += 4) {
        uniqueR.add(result.pixels[i]);
      }
      expect(uniqueR.size).toBe(2);
    }
  });

  it('quantizes into all 4 shades when using Game Boy palette', () => {
    const result = processDither(gradient, srcW, srcH, {
      ...BASE_PARAMS,
      algorithm: 'bayer-4',
      paletteId: 'gameboy',
    });

    const uniqueColors = new Set<string>();
    for (let i = 0; i < result.pixels.length; i += 4) {
      uniqueColors.add(`${result.pixels[i]},${result.pixels[i + 1]},${result.pixels[i + 2]}`);
    }
    expect(uniqueColors.size).toBe(4);
  });

  it('generates Unicode Braille patterns in braille mode', () => {
    const result = processDither(gradient, srcW, srcH, {
      ...BASE_PARAMS,
      algorithm: 'braille',
    });

    expect(result.textOutput).not.toBeNull();
    expect(result.textCols).toBeGreaterThanOrEqual(18);
    expect(result.textRows).toBeGreaterThanOrEqual(4);
    const chars = [...(result.textOutput ?? '').replace(/\n/g, '')];
    expect(chars.length).toBeGreaterThan(0);
    expect(chars.every((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x2800 && code <= 0x28FF;
    })).toBe(true);
  });

  it('generates multi-density ASCII art in ascii mode', () => {
    const result = processDither(gradient, srcW, srcH, {
      ...BASE_PARAMS,
      algorithm: 'ascii',
    });

    expect(result.textOutput).not.toBeNull();
    const text = result.textOutput ?? '';
    expect(text.split('\n').length).toBe(result.textRows);
    expect(new Set(text.replace(/\n/g, '')).size).toBeGreaterThan(3);
  });

  it('flips output tones when invert is enabled', () => {
    const normal = processDither(gradient, srcW, srcH, { ...BASE_PARAMS, algorithm: 'bayer-4', invert: false });
    const inverted = processDither(gradient, srcW, srcH, { ...BASE_PARAMS, algorithm: 'bayer-4', invert: true });

    const pixelCount = normal.gridWidth * normal.gridHeight;
    let differences = 0;
    for (let i = 0; i < normal.pixels.length; i += 4) {
      if (normal.pixels[i] !== inverted.pixels[i])
        differences += 1;
    }
    expect(differences).toBeGreaterThan(pixelCount / 4);
    // Top-left darkest pixel becomes light; bottom-right brightest pixel becomes dark
    expect(normal.pixels[0]).toBeLessThan(inverted.pixels[0]);
    const lastOffset = (pixelCount - 1) * 4;
    expect(normal.pixels[lastOffset]).toBeGreaterThan(inverted.pixels[lastOffset]);
  });

  it('supports every built-in preset and custom palette', () => {
    for (const preset of PALETTE_PRESETS) {
      const res = processDither(gradient, srcW, srcH, {
        ...BASE_PARAMS,
        paletteId: preset.id,
      });
      expect(res.pixels.length).toBeGreaterThan(0);
    }

    const custom = processDither(gradient, srcW, srcH, {
      ...BASE_PARAMS,
      paletteId: 'custom',
      customForeground: '#059669',
      customBackground: '#ffffff',
    });
    expect(custom.pixels.length).toBeGreaterThan(0);
  });
});
