import type { DitherParams, DitherResult, RgbColor } from './types';
import { resolvePalette } from './palettes';

function buildBayerMatrix(size: number): Float32Array {
  let prev = new Uint8Array([0]);
  let dim = 1;
  while (dim < size) {
    const nextDim = dim * 2;
    const next = new Uint8Array(nextDim * nextDim);
    for (let y = 0; y < dim; y += 1) {
      for (let x = 0; x < dim; x += 1) {
        const v = prev[y * dim + x] * 4;
        next[y * nextDim + x] = v;
        next[y * nextDim + x + dim] = v + 2;
        next[(y + dim) * nextDim + x] = v + 3;
        next[(y + dim) * nextDim + x + dim] = v + 1;
      }
    }
    prev = next;
    dim = nextDim;
  }

  const total = size * size;
  const out = new Float32Array(total);
  for (let i = 0; i < total; i += 1)
    out[i] = (prev[i] + 0.5) / total;
  return out;
}

// Pre-normalized Bayer matrices in [0, 1)
const BAYER_2 = buildBayerMatrix(2);
const BAYER_4 = buildBayerMatrix(4);
const BAYER_8 = buildBayerMatrix(8);

// Calibrated 10-level ASCII density ramp (light -> dark when inkRepresentsDark)
const ASCII_RAMP = ' .:-=+*#%@';

// Unicode Braille dot bits for a 2x4 cell (row-major [col][row])
const BRAILLE_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80] as const;

function clamp01(value: number): number {
  if (value <= 0)
    return 0;
  if (value >= 1)
    return 1;
  return value;
}

/**
 * Interleaved Gradient Noise (Jorge Jimenez, 2014) — high-frequency blue-noise-like
 * spatial distribution with zero tiling artifacts and O(1) cost per pixel.
 */
function interleavedGradientNoise(x: number, y: number): number {
  const magic = 0.06711056 * x + 0.00583715 * y;
  const inner = magic - Math.floor(magic);
  const outer = 52.9829189 * inner;
  return outer - Math.floor(outer);
}

/**
 * Downsamples source RGBA data onto a luminance Float32Array of size gridW × gridH
 * using box-area averaging and applying brightness, contrast, threshold bias, and invert.
 */
function extractLuminanceGrid(
  sourceData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  gridW: number,
  gridH: number,
  params: DitherParams,
): Float32Array {
  const lum = new Float32Array(gridW * gridH);
  const contrastFactor = ((params.contrast + 100) / 100) ** 2;
  const brightnessOffset = params.brightness / 200;
  // Positive threshold shifts cutoff darker (fewer dark pixels or higher cutoff)
  const thresholdShift = -params.threshold / 100;
  const invert = params.invert;

  const scaleX = srcW / gridW;
  const scaleY = srcH / gridH;

  for (let gy = 0; gy < gridH; gy += 1) {
    const y0 = Math.floor(gy * scaleY);
    const y1 = Math.max(y0 + 1, Math.min(srcH, Math.floor((gy + 1) * scaleY)));
    const rowOffset = gy * gridW;

    for (let gx = 0; gx < gridW; gx += 1) {
      const x0 = Math.floor(gx * scaleX);
      const x1 = Math.max(x0 + 1, Math.min(srcW, Math.floor((gx + 1) * scaleX)));

      let sum = 0;
      let count = 0;
      for (let sy = y0; sy < y1; sy += 1) {
        let p = (sy * srcW + x0) * 4;
        for (let sx = x0; sx < x1; sx += 1) {
          // Rec. 709 luma
          sum += 0.2126 * sourceData[p] + 0.7152 * sourceData[p + 1] + 0.0722 * sourceData[p + 2];
          p += 4;
          count += 1;
        }
      }

      let v = count > 0 ? sum / (count * 255) : 0;
      v = (v - 0.5) * contrastFactor + 0.5 + brightnessOffset + thresholdShift;
      if (invert)
        v = 1 - v;
      lum[rowOffset + gx] = clamp01(v);
    }
  }

  return lum;
}

function writeQuantizedPixel(
  out: Uint8ClampedArray,
  pixelIndex: number,
  stop: RgbColor,
) {
  const o = pixelIndex * 4;
  out[o] = stop[0];
  out[o + 1] = stop[1];
  out[o + 2] = stop[2];
  out[o + 3] = 255;
}

function runOrderedBayer(
  lum: Float32Array,
  gridW: number,
  gridH: number,
  matrix: Float32Array,
  size: number,
  stops: RgbColor[],
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gridW * gridH * 4);
  const levels = stops.length - 1;
  const mask = size - 1;

  for (let y = 0; y < gridH; y += 1) {
    const my = (y & mask) * size;
    const row = y * gridW;
    for (let x = 0; x < gridW; x += 1) {
      const idx = row + x;
      const threshold = matrix[my + (x & mask)] - 0.5;
      const q = Math.round(clamp01(lum[idx] + threshold / Math.max(1, levels)) * levels);
      writeQuantizedPixel(out, idx, stops[q]);
    }
  }
  return out;
}

function runBlueNoise(
  lum: Float32Array,
  gridW: number,
  gridH: number,
  stops: RgbColor[],
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gridW * gridH * 4);
  const levels = stops.length - 1;

  for (let y = 0; y < gridH; y += 1) {
    const row = y * gridW;
    for (let x = 0; x < gridW; x += 1) {
      const idx = row + x;
      const noise = interleavedGradientNoise(x, y) - 0.5;
      const q = Math.round(clamp01(lum[idx] + noise / Math.max(1, levels)) * levels);
      writeQuantizedPixel(out, idx, stops[q]);
    }
  }
  return out;
}

function runErrorDiffusion(
  lum: Float32Array,
  gridW: number,
  gridH: number,
  mode: 'floyd-steinberg' | 'atkinson' | 'sierra-lite',
  stops: RgbColor[],
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gridW * gridH * 4);
  const levels = stops.length - 1;
  const invLevels = 1 / levels;

  for (let y = 0; y < gridH; y += 1) {
    const row = y * gridW;
    const nextRow = row + gridW;
    const nextRow2 = nextRow + gridW;
    const hasNext = y + 1 < gridH;
    const hasNext2 = y + 2 < gridH;

    for (let x = 0; x < gridW; x += 1) {
      const idx = row + x;
      const oldVal = clamp01(lum[idx]);
      const q = Math.round(oldVal * levels);
      const newVal = q * invLevels;
      const err = oldVal - newVal;

      writeQuantizedPixel(out, idx, stops[q]);

      if (mode === 'floyd-steinberg') {
        if (x + 1 < gridW)
          lum[idx + 1] += err * 0.4375; // 7/16
        if (hasNext) {
          if (x > 0)
            lum[nextRow + x - 1] += err * 0.1875; // 3/16
          lum[nextRow + x] += err * 0.3125; // 5/16
          if (x + 1 < gridW)
            lum[nextRow + x + 1] += err * 0.0625; // 1/16
        }
      }
      else if (mode === 'atkinson') {
        // Classic 1984 Macintosh 1-bit diffusion: distributes 6/8 (75%) of error
        const share = err * 0.125; // 1/8
        if (x + 1 < gridW)
          lum[idx + 1] += share;
        if (x + 2 < gridW)
          lum[idx + 2] += share;
        if (hasNext) {
          if (x > 0)
            lum[nextRow + x - 1] += share;
          lum[nextRow + x] += share;
          if (x + 1 < gridW)
            lum[nextRow + x + 1] += share;
        }
        if (hasNext2)
          lum[nextRow2 + x] += share;
      }
      else {
        // Sierra Lite: 2/4 right, 1/4 bottom-left, 1/4 bottom
        if (x + 1 < gridW)
          lum[idx + 1] += err * 0.5;
        if (hasNext) {
          if (x > 0)
            lum[nextRow + x - 1] += err * 0.25;
          lum[nextRow + x] += err * 0.25;
        }
      }
    }
  }

  return out;
}

function runBrailleText(
  sourceData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  params: DitherParams,
  inkRepresentsDark: boolean,
): { text: string; cols: number; rows: number } {
  const scale = Math.max(1, params.cellSize);
  const cols = Math.max(18, Math.min(110, Math.round(srcW / (scale * 4))));
  const dotW = cols * 2;
  const dotH = Math.max(16, Math.round((srcH / srcW) * dotW));
  const rows = Math.max(4, Math.floor(dotH / 4));
  const alignedDotH = rows * 4;

  const lum = extractLuminanceGrid(sourceData, srcW, srcH, dotW, alignedDotH, params);

  // Atkinson 1-bit error diffusion on the 2x4 sub-dot buffer for crisp halftone Braille
  const dots = new Uint8Array(dotW * alignedDotH);
  for (let y = 0; y < alignedDotH; y += 1) {
    const row = y * dotW;
    const nextRow = row + dotW;
    const nextRow2 = nextRow + dotW;
    const hasNext = y + 1 < alignedDotH;
    const hasNext2 = y + 2 < alignedDotH;

    for (let x = 0; x < dotW; x += 1) {
      const idx = row + x;
      const oldVal = clamp01(lum[idx]);
      const bit = oldVal >= 0.5 ? 1 : 0;
      const err = oldVal - bit;
      dots[idx] = inkRepresentsDark ? (bit === 0 ? 1 : 0) : bit;

      const share = err * 0.125;
      if (x + 1 < dotW)
        lum[idx + 1] += share;
      if (x + 2 < dotW)
        lum[idx + 2] += share;
      if (hasNext) {
        if (x > 0)
          lum[nextRow + x - 1] += share;
        lum[nextRow + x] += share;
        if (x + 1 < dotW)
          lum[nextRow + x + 1] += share;
      }
      if (hasNext2)
        lum[nextRow2 + x] += share;
    }
  }

  const lines: string[] = [];
  for (let r = 0; r < rows; r += 1) {
    let line = '';
    const baseY = r * 4;
    for (let c = 0; c < cols; c += 1) {
      const baseX = c * 2;
      let mask = 0;
      for (let dy = 0; dy < 4; dy += 1) {
        const yOff = (baseY + dy) * dotW + baseX;
        if (dots[yOff])
          mask |= BRAILLE_BITS[dy * 2];
        if (dots[yOff + 1])
          mask |= BRAILLE_BITS[dy * 2 + 1];
      }
      line += String.fromCharCode(0x2800 | mask);
    }
    lines.push(line);
  }

  return { text: lines.join('\n'), cols, rows };
}

function runAsciiText(
  sourceData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  params: DitherParams,
  inkRepresentsDark: boolean,
): { text: string; cols: number; rows: number } {
  const scale = Math.max(1, params.cellSize);
  const cols = Math.max(24, Math.min(120, Math.round(srcW / (scale * 3.5))));
  // Compensate for ~1:2 monospace glyph aspect ratio
  const rows = Math.max(10, Math.round((srcH / srcW) * cols * 0.52));
  const lum = extractLuminanceGrid(sourceData, srcW, srcH, cols, rows, params);

  const rampMax = ASCII_RAMP.length - 1;
  const lines: string[] = [];
  for (let r = 0; r < rows; r += 1) {
    let line = '';
    const rowOffset = r * cols;
    for (let c = 0; c < cols; c += 1) {
      const bayerJitter = (BAYER_4[((r & 3) << 2) | (c & 3)] - 0.5) / ASCII_RAMP.length;
      const tone = clamp01(lum[rowOffset + c] + bayerJitter);
      const density = inkRepresentsDark ? 1 - tone : tone;
      const charIdx = Math.max(0, Math.min(rampMax, Math.round(density * rampMax)));
      line += ASCII_RAMP[charIdx];
    }
    lines.push(line);
  }

  return { text: lines.join('\n'), cols, rows };
}

export function processDither(
  sourceData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  params: DitherParams,
): DitherResult {
  const t0 = performance.now();
  const palette = resolvePalette(
    params.paletteId,
    params.customForeground,
    params.customBackground,
  );

  if (params.algorithm === 'braille') {
    const { text, cols, rows } = runBrailleText(
      sourceData,
      srcW,
      srcH,
      params,
      palette.inkRepresentsDark,
    );
    return {
      pixels: new Uint8ClampedArray(0),
      gridWidth: cols,
      gridHeight: rows,
      textOutput: text,
      textCols: cols,
      textRows: rows,
      textBgHex: palette.textBgHex,
      textFgHex: palette.textFgHex,
      durationMs: performance.now() - t0,
    };
  }

  if (params.algorithm === 'ascii') {
    const { text, cols, rows } = runAsciiText(
      sourceData,
      srcW,
      srcH,
      params,
      palette.inkRepresentsDark,
    );
    return {
      pixels: new Uint8ClampedArray(0),
      gridWidth: cols,
      gridHeight: rows,
      textOutput: text,
      textCols: cols,
      textRows: rows,
      textBgHex: palette.textBgHex,
      textFgHex: palette.textFgHex,
      durationMs: performance.now() - t0,
    };
  }

  const cellScale = Math.max(1, Math.min(12, Math.round(params.cellSize)));
  const gridW = Math.max(16, Math.round(srcW / cellScale));
  const gridH = Math.max(16, Math.round(srcH / cellScale));
  const lum = extractLuminanceGrid(sourceData, srcW, srcH, gridW, gridH, params);

  let pixels: Uint8ClampedArray;
  switch (params.algorithm) {
    case 'bayer-2':
      pixels = runOrderedBayer(lum, gridW, gridH, BAYER_2, 2, palette.stops);
      break;
    case 'bayer-4':
      pixels = runOrderedBayer(lum, gridW, gridH, BAYER_4, 4, palette.stops);
      break;
    case 'bayer-8':
      pixels = runOrderedBayer(lum, gridW, gridH, BAYER_8, 8, palette.stops);
      break;
    case 'blue-noise':
      pixels = runBlueNoise(lum, gridW, gridH, palette.stops);
      break;
    case 'floyd-steinberg':
    case 'atkinson':
    case 'sierra-lite':
      pixels = runErrorDiffusion(lum, gridW, gridH, params.algorithm, palette.stops);
      break;
  }

  return {
    pixels,
    gridWidth: gridW,
    gridHeight: gridH,
    textOutput: null,
    textCols: 0,
    textRows: 0,
    textBgHex: palette.textBgHex,
    textFgHex: palette.textFgHex,
    durationMs: performance.now() - t0,
  };
}

/**
 * Draws a DitherResult onto a display canvas of target dimensions srcW × srcH,
 * using nearest-neighbor scaling for pixel modes or crisp monospace glyph rendering for text modes.
 */
export function paintDitherResult(
  canvas: HTMLCanvasElement,
  scratchCanvas: HTMLCanvasElement,
  srcW: number,
  srcH: number,
  result: DitherResult,
) {
  if (canvas.width !== srcW || canvas.height !== srcH) {
    canvas.width = srcW;
    canvas.height = srcH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx)
    return;

  if (result.textOutput !== null) {
    ctx.fillStyle = result.textBgHex;
    ctx.fillRect(0, 0, srcW, srcH);

    const lines = result.textOutput.split('\n');
    const rows = Math.max(1, lines.length);
    const cols = Math.max(1, result.textCols);
    const lineHeight = srcH / rows;
    const cellW = srcW / cols;
    const fontSize = Math.max(6, Math.min(lineHeight * 1.05, cellW * 1.65));

    ctx.fillStyle = result.textFgHex;
    ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const measureW = ctx.measureText(lines[0] ?? 'M').width;
    const scaleX = measureW > 0 ? srcW / measureW : 1;

    ctx.save();
    ctx.scale(scaleX, 1);
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], 0, i * lineHeight);
    }
    ctx.restore();
    return;
  }

  if (scratchCanvas.width !== result.gridWidth || scratchCanvas.height !== result.gridHeight) {
    scratchCanvas.width = result.gridWidth;
    scratchCanvas.height = result.gridHeight;
  }
  const scratchCtx = scratchCanvas.getContext('2d');
  if (!scratchCtx)
    return;

  const imageData = scratchCtx.createImageData(result.gridWidth, result.gridHeight);
  imageData.data.set(result.pixels);
  scratchCtx.putImageData(imageData, 0, 0);

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, srcW, srcH);
  ctx.drawImage(scratchCanvas, 0, 0, srcW, srcH);
}
