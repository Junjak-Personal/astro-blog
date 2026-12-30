type Rgb = readonly [number, number, number];
type Corners = readonly [number, number, number, number];

export const ISLAND_RGB = {
  deep: [30, 79, 143],
  deepDark: [24, 64, 122],
  shallow: [66, 156, 217],
  shallowLight: [128, 208, 236],
  foam: [236, 249, 252],
  sand: [240, 217, 160],
  sandWet: [222, 190, 118],
  sandDry: [246, 228, 181],
  grass: [125, 187, 91],
  grassDark: [88, 150, 66],
  grassLight: [150, 204, 107],
  forest: [47, 125, 69],
  forestDark: [30, 88, 52],
  mountain: [141, 144, 155],
  mountainDark: [92, 96, 107],
  mountainLight: [176, 179, 189],
} as const satisfies Record<string, Rgb>;

const LEVEL_BASE: readonly Rgb[] = [
  ISLAND_RGB.deep,
  ISLAND_RGB.shallow,
  ISLAND_RGB.sand,
  ISLAND_RGB.grass,
  ISLAND_RGB.forest,
  ISLAND_RGB.mountain,
];

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smooth(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  return smooth((value - edge0) / (edge1 - edge0));
}

function mix(a: Rgb, b: Rgb, t: number): [number, number, number] {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function rgb(color: Rgb, alpha = 1): string {
  return alpha >= 1
    ? `rgb(${Math.round(color[0])},${Math.round(color[1])},${Math.round(color[2])})`
    : `rgba(${Math.round(color[0])},${Math.round(color[1])},${Math.round(color[2])},${alpha})`;
}

/**
 * Colour of one pixel inside the transition between level `lo` and `lo + 1`.
 * `d` is the distance to the coastline in pixels: negative on the low side, positive on the high side.
 */
function shadeTransition(lo: number, d: number, unit: number): [number, number, number] {
  switch (lo) {
    case 0: {
      const t = smoothstep(-1.2 * unit, 1.2 * unit, d);
      const base = mix(ISLAND_RGB.deep, ISLAND_RGB.shallow, t);
      // A paler fringe on the shallow side of the drop-off.
      const fringe = d >= 0 ? 1 - smoothstep(0, 2.4 * unit, d) : 0;
      return mix(base, ISLAND_RGB.shallowLight, fringe * 0.28);
    }
    case 1: {
      if (d >= 0) {
        const wet = 1 - smoothstep(0, 1.8 * unit, d);
        return mix(ISLAND_RGB.sand, ISLAND_RGB.sandWet, wet);
      }
      let color = mix(ISLAND_RGB.shallow, ISLAND_RGB.shallowLight, smoothstep(-4.5 * unit, 0, d));
      const ring = 1 - smoothstep(0.35 * unit, 0.8 * unit, Math.abs(d + 1.5 * unit));
      color = mix(color, ISLAND_RGB.foam, ring * 0.9);
      const outer = 1 - smoothstep(0.3 * unit, 0.7 * unit, Math.abs(d + 3.6 * unit));
      return mix(color, ISLAND_RGB.foam, outer * 0.3);
    }
    case 2: {
      if (d >= 0) {
        const rim = 1 - smoothstep(0.9 * unit, 1.5 * unit, d);
        return mix(ISLAND_RGB.grass, ISLAND_RGB.grassDark, rim);
      }
      const shade = smoothstep(-2.2 * unit, 0, d);
      return mix(ISLAND_RGB.sand, ISLAND_RGB.sandDry, shade * 0.6);
    }
    case 3: {
      if (d >= 0) {
        const rim = 1 - smoothstep(0.9 * unit, 1.6 * unit, d);
        return mix(ISLAND_RGB.forest, ISLAND_RGB.forestDark, rim);
      }
      const shade = smoothstep(-2.4 * unit, 0, d);
      return mix(ISLAND_RGB.grass, ISLAND_RGB.grassDark, shade * 0.55);
    }
    default: {
      if (d >= 0) {
        const rim = 1 - smoothstep(0.9 * unit, 1.6 * unit, d);
        return mix(ISLAND_RGB.mountain, ISLAND_RGB.mountainDark, rim);
      }
      const shade = smoothstep(-2.4 * unit, 0, d);
      return mix(ISLAND_RGB.forest, ISLAND_RGB.forestDark, shade * 0.6);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Decorations                                                                */
/* -------------------------------------------------------------------------- */

type Painter = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rnd: number) => void;

function line(ctx: CanvasRenderingContext2D, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

const paintWave: Painter = (ctx, x, y, r) => {
  line(ctx, 'rgba(190,225,255,0.34)', Math.max(1, r * 0.22));
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.quadraticCurveTo(x - r * 0.5, y - r * 0.55, x, y);
  ctx.quadraticCurveTo(x + r * 0.5, y + r * 0.55, x + r, y);
  ctx.stroke();
};

const paintSparkle: Painter = (ctx, x, y, r) => {
  line(ctx, 'rgba(255,255,255,0.55)', Math.max(1, r * 0.2));
  ctx.beginPath();
  ctx.moveTo(x - r * 0.6, y);
  ctx.lineTo(x + r * 0.6, y);
  ctx.moveTo(x, y - r * 0.6);
  ctx.lineTo(x, y + r * 0.6);
  ctx.stroke();
};

const paintPebble: Painter = (ctx, x, y, r, rnd) => {
  ctx.fillStyle = rnd > 0.5 ? 'rgba(168,130,70,0.55)' : 'rgba(255,248,226,0.8)';
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.42, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
};

const paintTuft: Painter = (ctx, x, y, r) => {
  line(ctx, rgb(ISLAND_RGB.grassDark, 0.85), Math.max(1, r * 0.2));
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y + r * 0.3);
  ctx.lineTo(x - r * 0.25, y - r * 0.4);
  ctx.moveTo(x, y + r * 0.35);
  ctx.lineTo(x, y - r * 0.6);
  ctx.moveTo(x + r * 0.55, y + r * 0.3);
  ctx.lineTo(x + r * 0.25, y - r * 0.4);
  ctx.stroke();
};

const paintPine: Painter = (ctx, x, y, r, rnd) => {
  const tone = rnd > 0.5 ? 1 : 0;
  ctx.fillStyle = 'rgba(15,50,30,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.15, y + r * 0.95, r * 0.85, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(x - r * 0.13, y + r * 0.5, r * 0.26, r * 0.45);
  const layers: [number, number, number][] = [
    [0.55, 0.95, 0.15],
    [0.2, 0.78, -0.2],
    [-0.15, 0.58, -0.55],
  ];
  layers.forEach(([base, half, top], index) => {
    ctx.beginPath();
    ctx.moveTo(x - r * half, y + r * base);
    ctx.lineTo(x + r * half, y + r * base);
    ctx.lineTo(x, y + r * top - r * 0.45);
    ctx.closePath();
    ctx.fillStyle = tone ? ['#2f8a4d', '#38a05b', '#44b568'][index] : ['#2a7d45', '#32924f', '#3da35e'][index];
    ctx.fill();
    ctx.strokeStyle = '#1b5a32';
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.stroke();
  });
};

const paintPeak: Painter = (ctx, x, y, r, rnd) => {
  const height = r * (1.5 + rnd * 0.35);
  const half = r * 1.05;
  ctx.fillStyle = 'rgba(40,44,56,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.2, y + r * 0.8, half * 0.95, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  const baseY = y + r * 0.78;
  const topY = baseY - height;
  ctx.beginPath();
  ctx.moveTo(x - half, baseY);
  ctx.lineTo(x, topY);
  ctx.lineTo(x + half, baseY);
  ctx.closePath();
  ctx.fillStyle = rgb(ISLAND_RGB.mountainLight);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.lineTo(x + half, baseY);
  ctx.lineTo(x + half * 0.1, baseY);
  ctx.closePath();
  ctx.fillStyle = rgb(ISLAND_RGB.mountainDark);
  ctx.fill();
  const snow = height * 0.34;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.lineTo(x - half * 0.34, topY + snow);
  ctx.lineTo(x - half * 0.1, topY + snow * 0.75);
  ctx.lineTo(x + half * 0.08, topY + snow * 1.05);
  ctx.lineTo(x + half * 0.34, topY + snow);
  ctx.closePath();
  ctx.fillStyle = '#f5f6f8';
  ctx.fill();
  ctx.strokeStyle = '#4b4f5c';
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(x - half, baseY);
  ctx.lineTo(x, topY);
  ctx.lineTo(x + half, baseY);
  ctx.stroke();
};

type Decor = {
  level: number;
  paint: Painter;
  /** Item radius in units of S/16. */
  radius: number;
  /** Chance that a grid slot gets an item. */
  density: number;
  grid: number;
  /** Distance to keep from the coastline, in pixels per unit. */
  margin: number;
};

const DECOR: readonly Decor[] = [
  { level: 0, paint: paintWave, radius: 1.6, density: 0.55, grid: 3, margin: 3 },
  { level: 1, paint: paintSparkle, radius: 1.1, density: 0.4, grid: 3, margin: 3 },
  { level: 2, paint: paintPebble, radius: 1, density: 0.32, grid: 3, margin: 2 },
  { level: 3, paint: paintTuft, radius: 1.2, density: 0.5, grid: 3, margin: 2.5 },
  { level: 4, paint: paintPine, radius: 2.8, density: 0.95, grid: 2, margin: 5 },
  { level: 5, paint: paintPeak, radius: 3.1, density: 0.9, grid: 2, margin: 5 },
];

function decorate(
  ctx: CanvasRenderingContext2D,
  size: number,
  variant: number,
  lo: number,
  hi: number,
  distance: Float32Array | null,
): void {
  const unit = size / 16;
  for (const decor of DECOR) {
    if (decor.level !== lo && decor.level !== hi)
      continue;
    const { grid } = decor;
    for (let gy = 0; gy < grid; gy += 1) {
      for (let gx = 0; gx < grid; gx += 1) {
        const chance = hash2(gx * 7 + decor.level, gy * 13 + variant, 91);
        if (chance > decor.density)
          continue;
        const jx = hash2(gx, gy, 211 + variant * 5 + decor.level) - 0.5;
        const jy = hash2(gx, gy, 389 + variant * 3 + decor.level) - 0.5;
        const stagger = decor.level >= 4 && gx % 2 !== gy % 2 ? 0.04 : 0;
        const x = (0.2 + 0.6 * ((gx + 0.5 + jx * 0.5) / grid) + stagger) * size;
        const y = (0.22 + 0.58 * ((gy + 0.5 + jy * 0.5) / grid)) * size;
        if (distance) {
          const px = Math.min(size - 1, Math.max(0, Math.floor(x)));
          const py = Math.min(size - 1, Math.max(0, Math.floor(y)));
          const d = distance[py * size + px];
          const itemLevel = d >= 0 ? hi : lo;
          if (itemLevel !== decor.level)
            continue;
          if (Math.abs(d) < decor.margin * unit)
            continue;
        }
        decor.paint(ctx, x, y, decor.radius * unit, hash2(gx, gy, 77 + variant));
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Tile painter                                                               */
/* -------------------------------------------------------------------------- */

export const ISLAND_VARIANTS = 3;

/** Paints a square island tile whose corner levels differ by at most one step. */
export function paintIslandTile(
  ctx: CanvasRenderingContext2D,
  corners: Corners,
  size: number,
  variant: number,
): void {
  const lo = Math.min(...corners);
  const hi = Math.max(...corners);
  const unit = size / 16;
  const image = ctx.createImageData(size, size);
  const data = image.data;

  if (lo === hi) {
    const base = LEVEL_BASE[lo];
    for (let j = 0; j < size; j += 1) {
      for (let i = 0; i < size; i += 1) {
        const grain = (hash2(i, j, variant + lo * 31) - 0.5) * 7;
        const k = (j * size + i) * 4;
        data[k] = base[0] + grain;
        data[k + 1] = base[1] + grain;
        data[k + 2] = base[2] + grain;
        data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    decorate(ctx, size, variant, lo, hi, null);
    return;
  }

  const mask = corners.map((level) => (level === hi ? 1 : 0));
  const [nw, ne, se, sw] = mask;
  const pad = size + 2;
  const field = new Float32Array(pad * pad);
  const offsetX = variant * 17.3 + lo * 3.1;
  const offsetY = variant * 9.7 + hi * 1.3;
  for (let j = -1; j <= size; j += 1) {
    for (let i = -1; i <= size; i += 1) {
      const u = clamp01((i + 0.5) / size);
      const v = clamp01((j + 0.5) / size);
      const su = smooth(u);
      const sv = smooth(v);
      const top = nw + (ne - nw) * su;
      const bottom = sw + (se - sw) * su;
      const base = top + (bottom - top) * sv;
      // The bump is zero on the tile border, so neighbouring tiles still agree on their shared edge.
      const bump = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      const noise = valueNoise(u * 4 + offsetX, v * 4 + offsetY, 5 + lo) * 2 - 1;
      field[(j + 1) * pad + i + 1] = base + 0.3 * bump * noise;
    }
  }

  const distance = new Float32Array(size * size);
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const at = (j + 1) * pad + i + 1;
      const value = field[at];
      const gx = (field[at + 1] - field[at - 1]) / 2;
      const gy = (field[at + pad] - field[at - pad]) / 2;
      const gradient = Math.max(Math.hypot(gx, gy), 1e-4);
      const d = (value - 0.5) / gradient;
      distance[j * size + i] = d;
      const color = shadeTransition(lo, d, unit);
      const grain = (hash2(i, j, variant + lo * 31) - 0.5) * 7;
      const k = (j * size + i) * 4;
      data[k] = color[0] + grain;
      data[k + 1] = color[1] + grain;
      data[k + 2] = color[2] + grain;
      data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  decorate(ctx, size, variant, lo, hi, distance);
}
