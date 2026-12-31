/* 공통 도구, 팔레트(디더링), 도트 그리기 */
const { abs, hypot, max, min, round, sqrt } = Math;

export const TAU = Math.PI * 2;
export type Ctx = CanvasRenderingContext2D;
export type Point = [x: number, y: number];

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v));

export function context2d(c: HTMLCanvasElement, readback = false): Ctx {
  const g = c.getContext('2d', readback ? { willReadFrequently: true } : undefined);
  if (!g)
    throw new Error('2d canvas is not available');
  g.imageSmoothingEnabled = false;
  return g;
}
export function makeCanvas(w: number, h: number, readback = false): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = max(1, w);
  c.height = max(1, h);
  return [c, context2d(c, readback)];
}

/* 화면에 나오는 모든 색은 이 팔레트 안에서만 고른다. 빛의 그라데이션은 4x4 베이어 디더링이 된다. */
const PALETTE
  = '0a0a16 0d0e1f 161a33 22284a 353a62 4e4a70 6a5672 8f6270 b87a72 2a1626 451d2c 6a2430 8a3034 3a2420 5a3a2c 7e5238 a87048 cf9860 f0a860 ffc978 ffe0a0 fff4d0 ffffff 10302e 1c4a40 2f6b58 4a9182 72bba6 a2e0cc d4f8ea 1c3c6c 2c5c9c 3f7ec0 6cbce8 b4e6f8 6a1420 a02028 d8402c ff6a48 ff9c88 a86a18 e09a28 ffcb3d ffe98a 1c5a34 2f8a4c 6cc060 8a2450 c84470 f08aa4 ffc4d0 2e303e 4a5064 74869a a8b8c4 dfe9ec'
    .split(' ')
    .map((h) => [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)));
function buildLut() {
  const lut = new Uint32Array(32768);
  for (let i = 0; i < 32768; i++) {
    const r = (i >> 10) * 8.226;
    const g = ((i >> 5) & 31) * 8.226;
    const b = (i & 31) * 8.226;
    let d = 1e9;
    let k = PALETTE[0];
    for (const p of PALETTE) {
      const m = (r + p[0]) / 512;
      const q = (2 + m) * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + (3 - m) * (b - p[2]) ** 2;
      if (q < d) {
        d = q;
        k = p;
      }
    }
    lut[i] = ((255 << 24) | (k[2] << 16) | (k[1] << 8) | k[0]) >>> 0;
  }
  return lut;
}
let lutCache: Uint32Array | null = null;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
export function quantize(g: Ctx, w: number, h: number, amp: number) {
  lutCache ??= buildLut();
  const lut = lutCache;
  const im = g.getImageData(0, 0, w, h);
  const d = im.data;
  const o = new Uint32Array(d.buffer);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const j = i * 4;
      const b = BAYER[(y & 3) * 4 + (x & 3)];
      const k = b * amp;
      const r = clamp(d[j] + k, 0, 255) >> 3;
      const q = clamp(d[j + 1] + k, 0, 255) >> 3;
      const c = clamp(d[j + 2] + k, 0, 255) >> 3;
      o[i] = lut[(r << 10) | (q << 5) | c];
    }
  }
  g.putImageData(im, 0, 0);
}

/* 안티앨리어싱 없이 정수 좌표만 쓴다 */
export function rect(g: Ctx, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.fillRect(round(x), round(y), round(w), round(h));
}
export function ellipse(g: Ctx, x: number, y: number, rx: number, ry: number, c: string, y0 = -1e9) {
  g.fillStyle = c;
  for (let j = -ry; j <= ry; j++) {
    if (y + j < y0)
      continue;
    const k = round(rx * sqrt(max(0, 1 - (j / (ry + 0.4)) ** 2)));
    g.fillRect(round(x - k), round(y + j), k * 2 + 1, 1);
  }
}
export function line(g: Ctx, x0: number, y0: number, x1: number, y1: number, c: string, w = 1) {
  g.fillStyle = c;
  const n = max(1, round(max(abs(x1 - x0), abs(y1 - y0))));
  for (let i = 0; i <= n; i++) g.fillRect(round(x0 + ((x1 - x0) * i) / n), round(y0 + ((y1 - y0) * i) / n), w, w);
}
export function curve(g: Ctx, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, c: string) {
  g.fillStyle = c;
  const n = round(hypot(x1 - x0, y1 - y0) * 1.3) + 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    g.fillRect(round(u * u * x0 + 2 * u * t * cx + t * t * x1), round(u * u * y0 + 2 * u * t * cy + t * t * y1), 1, 1);
  }
}
const FONT_PX = { 7: 8, 9: 10, 11: 12, 14: 15 } as const;
export type FontSize = keyof typeof FONT_PX;
export const PIXEL_FONTS = ([7, 9, 11, 14] as const).map((size) => `${FONT_PX[size]}px Galmuri${size}`);

const textCache = new Map<string, HTMLCanvasElement>();
export const clearTextCache = () => textCache.clear();

export function textSprite(s: string, f: FontSize, c: string) {
  const k = `${s}|${f}|${c}`;
  const r = textCache.get(k);
  if (r)
    return r;
  const px = FONT_PX[f];
  const font = `${px}px Galmuri${f},sans-serif`;
  const [, probe] = makeCanvas(1, 1);
  probe.font = font;
  const w = Math.ceil(probe.measureText(s).width) + 1;
  const [cv, g] = makeCanvas(w, px + 4, true);
  g.font = font;
  g.textBaseline = 'alphabetic';
  g.fillStyle = c;
  g.fillText(s, 0, px - 1);
  const im = g.getImageData(0, 0, w, px + 4);
  const d = im.data;
  g.fillStyle = c;
  g.fillRect(0, 0, 1, 1);
  const q = g.getImageData(0, 0, 1, 1).data;
  for (let i = 0; i < d.length; i += 4) {
    const on = d[i + 3] > 110;
    d[i] = q[0];
    d[i + 1] = q[1];
    d[i + 2] = q[2];
    d[i + 3] = on ? 255 : 0;
  }
  g.putImageData(im, 0, 0);
  textCache.set(k, cv);
  return cv;
}
/** al: 0 = 왼쪽, 0.5 = 가운데 맞춤 */
export function text(g: Ctx, s: string, x: number, y: number, f: FontSize, c: string, al = 0, bold = false) {
  const t = textSprite(s, f, c);
  const X = round(x - al * (t.width - 1));
  g.drawImage(t, X, round(y));
  if (bold)
    g.drawImage(t, X + 1, round(y));
}
export const textVertical = (g: Ctx, s: string, x: number, y: number, f: FontSize, c: string, lh: number) => [...s].forEach((k, i) => text(g, k, x, y + i * lh, f, c, 0.5));
export function sprite(rows: readonly string[], map: Record<string, string>) {
  const [c, g] = makeCanvas(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((k, x) => map[k] && rect(g, x, y, 1, 1, map[k])));
  return c;
}
export function outline(c: HTMLCanvasElement, col: string) {
  const w = c.width;
  const h = c.height;
  const [o, g] = makeCanvas(w, h);
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    g.drawImage(c, x, y);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = col;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(c, 0, 0);
  return o;
}
export function glow(g: Ctx, x: number, y: number, r: number, c: string, a: number) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, c);
  q.addColorStop(0.35, `${c}70`);
  q.addColorStop(1, `${c}00`);
  g.globalAlpha = a;
  g.globalCompositeOperation = 'screen';
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
