import type { CornerKeyword } from './types';

export interface Point {
  x: number;
  y: number;
}

/** |k| at or above this value is treated as the limit (`infinity` / `-infinity`). */
export const K_LIMIT = 6;

/** `superellipse()` argument for each `corner-shape` keyword (CSS Borders 4). */
export const KEYWORD_K: Record<Exclude<CornerKeyword, 'superellipse'>, number> = {
  round: 1,
  squircle: 2,
  scoop: -1,
  notch: Number.NEGATIVE_INFINITY,
  bevel: 0,
};

/** Exponent n of the Lame curve |x|^n + |y|^n = 1, where n = 2^k. */
export function lameExponent(k: number): number {
  return 2 ** Math.min(Math.max(k, -K_LIMIT), K_LIMIT);
}

/**
 * Unit corner curve measured from the ellipse centre: (a, b) runs from (1, 0) to (0, 1).
 * k > 0 is the convex curve a^n + b^n = 1 with n = 2^k. k < 0 is its reflection about the
 * anti-diagonal, which is the concave "scoop" family (k = -1 is a circle around the box corner).
 */
export function unitCornerCurve(k: number, steps = 24): Array<[number, number]> {
  if (k >= K_LIMIT)
    return [[1, 0], [1, 1], [0, 1]];
  if (k <= -K_LIMIT)
    return [[1, 0], [0, 0], [0, 1]];
  if (Math.abs(k) < 1e-6)
    return [[1, 0], [0, 1]];

  const exponent = 2 / (2 ** Math.abs(k));
  const count = Math.abs(k) > 2 ? Math.round(steps * 1.75) : steps;
  const curve: Array<[number, number]> = [];
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * (Math.PI / 2);
    const a = Math.cos(t) ** exponent;
    const b = Math.sin(t) ** exponent;
    curve.push(k > 0 ? [a, b] : [1 - b, 1 - a]);
  }
  // Remove floating point noise at the ends so neighbouring edges meet exactly.
  curve[0] = [1, 0];
  curve[curve.length - 1] = [0, 1];
  return curve;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Clockwise outline (top-left corner first) of a box whose four corners share `radius` and `k`. */
export function superellipsePoints(width: number, height: number, radius: number, k: number, steps = 24): Point[] {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  const r = Math.min(Math.max(0, radius), w / 2, h / 2);
  const curve = unitCornerCurve(k, steps);
  const reversed = [...curve].reverse();
  const corners: Array<{ cx: number; cy: number; sx: number; sy: number; curve: Array<[number, number]> }> = [
    { cx: r, cy: r, sx: -1, sy: -1, curve },
    { cx: w - r, cy: r, sx: 1, sy: -1, curve: reversed },
    { cx: w - r, cy: h - r, sx: 1, sy: 1, curve },
    { cx: r, cy: h - r, sx: -1, sy: 1, curve: reversed },
  ];

  const points: Point[] = [];
  for (const corner of corners) {
    for (const [a, b] of corner.curve) {
      const point = {
        x: round2(corner.cx + corner.sx * r * a),
        y: round2(corner.cy + corner.sy * r * b),
      };
      const last = points[points.length - 1];
      if (!last || last.x !== point.x || last.y !== point.y)
        points.push(point);
    }
  }
  return points;
}

/** SVG path data of the outline, used as the fallback renderer. */
export function superellipsePath(width: number, height: number, radius: number, k: number, steps = 24): string {
  const points = superellipsePoints(width, height, radius, k, steps);
  if (points.length === 0)
    return '';
  const [first, ...rest] = points;
  return `M${first.x} ${first.y}${rest.map((p) => ` L${p.x} ${p.y}`).join('')} Z`;
}

/** The same outline as a CSS `shape()` value for `clip-path`, in px. */
export function superellipseShape(width: number, height: number, radius: number, k: number, steps = 24): string {
  const points = superellipsePoints(width, height, radius, k, steps);
  if (points.length === 0)
    return 'shape(from 0px 0px, close)';
  const [first, ...rest] = points;
  const segments = rest.map((p) => `line to ${p.x}px ${p.y}px`);
  return `shape(from ${first.x}px ${first.y}px, ${segments.join(', ')}, close)`;
}

/** CSS value for the `corner-shape` property. */
export function cornerShapeValue(keyword: CornerKeyword, k: number): string {
  return keyword === 'superellipse' ? `superellipse(${formatK(k)})` : keyword;
}

export function formatK(k: number): string {
  return Number.isInteger(k) ? String(k) : k.toFixed(1);
}

export function kForKeyword(keyword: CornerKeyword, customK: number): number {
  return keyword === 'superellipse' ? customK : KEYWORD_K[keyword];
}
