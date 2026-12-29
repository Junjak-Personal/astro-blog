import type { GlassSettings, LensShape, SurfaceProfile } from './types';
import { LENS_DIMENSIONS } from './types';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Signed distance field (in pixels) for each lens shape.
 * Negative inside the lens, 0 on the contour, positive outside.
 */
function shapeSdf(px: number, py: number, width: number, height: number, shape: LensShape) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;

  switch (shape) {
    case 'circle': {
      const r = Math.min(halfW, halfH);
      return Math.hypot(px, py) - r;
    }
    case 'pill': {
      const r = Math.min(halfW, halfH);
      const seg = Math.max(0, halfW - r);
      const qx = Math.max(Math.abs(px) - seg, 0);
      return Math.hypot(qx, py) - r;
    }
    case 'card': {
      const r = Math.min(24, halfW, halfH);
      const bx = halfW - r;
      const by = halfH - r;
      const qx = Math.abs(px) - bx;
      const qy = Math.abs(py) - by;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    }
    case 'squircle': {
      // Superellipse n=3.6 aligns closely with CSS border-radius: 30% on a square.
      const n = 3.6;
      const nx = Math.abs(px) / halfW;
      const ny = Math.abs(py) / halfH;
      const metric = (nx ** n + ny ** n) ** (1 / n);
      return (metric - 1) * Math.min(halfW, halfH);
    }
  }
}

/**
 * Optical height profile h(x, y) in [0, 1].
 * Gradient of h defines the refractive surface normal.
 */
function surfaceHeight(px: number, py: number, width: number, height: number, shape: LensShape, profile: SurfaceProfile) {
  const sdf = shapeSdf(px, py, width, height, shape);
  if (sdf >= 0)
    return 0;

  const inward = -sdf;
  const minHalf = Math.min(width, height) * 0.5;
  const u = clamp(inward / minHalf, 0, 1);

  switch (profile) {
    case 'bevel': {
      // Flat readable center with a steep curved refractive rim (Apple Liquid Glass profile).
      const bevelWidth = Math.max(18, minHalf * 0.62);
      const t = clamp(inward / bevelWidth, 0, 1);
      const curved = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t) * 0.94));
      return curved;
    }
    case 'convex': {
      // Continuous optical dome across the entire lens body.
      return Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u) * 0.92));
    }
    case 'ripple': {
      // Bevel base modulated with concentric liquid ripples.
      const bevelWidth = Math.max(16, minHalf * 0.52);
      const t = clamp(inward / bevelWidth, 0, 1);
      const base = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t) * 0.92));
      const envelope = smoothstep(0.05, 0.28, u) * (1 - u * 0.2);
      const wave = 0.16 * Math.sin(u * Math.PI * 5.0) * envelope;
      return clamp(base + wave, 0, 1.2);
    }
  }
}

export interface DisplacementMapResult {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Generates an RG-encoded 2D displacement map PNG data URL on an offscreen canvas.
 * R channel encodes horizontal displacement (128 = neutral), G encodes vertical displacement.
 */
export function generateDisplacementMap(
  shape: LensShape,
  profile: SurfaceProfile,
  width: number,
  height: number,
): DisplacementMapResult {
  const w = Math.max(32, Math.round(width));
  const h = Math.max(32, Math.round(height));

  if (typeof document === 'undefined') {
    return { dataUrl: '', width: w, height: h };
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', width: w, height: h };
  }

  const imageData = ctx.createImageData(w, h);
  const data = imageData.data;

  // First pass: store raw gradients to normalize dynamically to [-1, 1] without clipping.
  const gxBuffer = new Float32Array(w * h);
  const gyBuffer = new Float32Array(w * h);
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const eps = 1.0;

  let maxMag = 0.0001;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - halfW;
      const idx = y * w + x;
      const sdf = shapeSdf(px, py, w, h, shape);

      if (sdf >= 0) {
        gxBuffer[idx] = 0;
        gyBuffer[idx] = 0;
        continue;
      }

      const hL = surfaceHeight(px - eps, py, w, h, shape, profile);
      const hR = surfaceHeight(px + eps, py, w, h, shape, profile);
      const hT = surfaceHeight(px, py - eps, w, h, shape, profile);
      const hB = surfaceHeight(px, py + eps, w, h, shape, profile);

      // Negate gradient so positive scale magnifies/bends light inward through the convex surface.
      const edgeFade = smoothstep(0, 2.2, -sdf);
      const dx = -(hR - hL) * 0.5 * edgeFade;
      const dy = -(hB - hT) * 0.5 * edgeFade;

      gxBuffer[idx] = dx;
      gyBuffer[idx] = dy;

      const mag = Math.hypot(dx, dy);
      if (mag > maxMag)
        maxMag = mag;
    }
  }

  // Soft-knee normalization preserves fine center ripples while keeping rim gradients crisp.
  const normScale = 1 / Math.max(maxMag, 0.001);

  for (let i = 0; i < w * h; i++) {
    const dx = Math.tanh(gxBuffer[i] * normScale * 1.45);
    const dy = Math.tanh(gyBuffer[i] * normScale * 1.45);
    const p = i * 4;

    data[p] = clamp(Math.round(128 + dx * 127), 0, 255);
    data[p + 1] = clamp(Math.round(128 + dy * 127), 0, 255);
    data[p + 2] = 128;
    data[p + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
  };
}

/**
 * Builds a clean, copy-ready SVG filter + CSS snippet reflecting the current parameters.
 */
export function buildCodeSnippet(settings: GlassSettings, dims?: { width: number; height: number }) {
  const base = LENS_DIMENSIONS[settings.shape];
  const width = dims?.width ?? base.width;
  const height = dims?.height ?? base.height;
  const spread = (settings.chromatic / 100) * 0.24;
  const rScale = (settings.scale * (1 + spread)).toFixed(1);
  const gScale = settings.scale.toFixed(1);
  const bScale = (settings.scale * (1 - spread)).toFixed(1);
  const rimAlpha = (0.14 + (settings.highlight / 100) * 0.58).toFixed(2);
  const isChromatic = settings.chromatic > 0;

  const filterPrimitives = isChromatic
    ? `    <feImage href="data:image/png;base64,..." x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" result="dispMap" />
    <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="${rScale}" xChannelSelector="R" yChannelSelector="G" result="dispR" />
    <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
    <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="${gScale}" xChannelSelector="R" yChannelSelector="G" result="dispG" />
    <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
    <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="${bScale}" xChannelSelector="R" yChannelSelector="G" result="dispB" />
    <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
    <feBlend in="red" in2="green" mode="screen" result="rg" />
    <feBlend in="rg" in2="blue" mode="screen" />`
    : `    <feImage href="data:image/png;base64,..." x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" result="dispMap" />
    <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="${gScale}" xChannelSelector="R" yChannelSelector="G" />`;

  return `<!-- SVG Refraction Filter (${settings.shape} · ${settings.profile}) -->
<svg aria-hidden="true" style="position:fixed;width:0;height:0;pointer-events:none">
  <defs>
    <filter id="liquid-glass-refract" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
${filterPrimitives}
    </filter>
  </defs>
</svg>

<style>
.liquid-glass {
  width: ${width}px;
  height: ${height}px;
  border-radius: ${base.borderRadius};
  backdrop-filter: blur(${settings.blur}px) url(#liquid-glass-refract) saturate(1.4);
  -webkit-backdrop-filter: blur(${Math.max(settings.blur, 8)}px) saturate(1.6);
  background: rgba(255, 255, 255, 0.08);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, ${rimAlpha}),
    inset 0 -1px 2px rgba(255, 255, 255, ${(Number(rimAlpha) * 0.45).toFixed(2)}),
    0 12px 32px rgba(0, 0, 0, 0.22);
}
</style>`;
}

/**
 * Detects whether the current browser reliably renders SVG url(#id) filters inside backdrop-filter.
 * Currently Chromium-based desktop/Android engines render SVG backdrop filters;
 * iOS (all browsers use WebKit), macOS Safari, and Firefox need the CSS glass fallback.
 */
export function detectSvgBackdropSupport(): boolean {
  if (typeof window === 'undefined' || typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    return true;
  }

  const cssSupportsUrl = CSS.supports('backdrop-filter', 'url(#lg-detect)');
  if (!cssSupportsUrl)
    return false;

  const ua = navigator.userAgent;
  const isFirefox = /Firefox\//i.test(ua);
  // Every browser on iOS / iPadOS (Safari, CriOS, FxiOS, EdgiOS) runs on WebKit.
  const isIosWebKit = /iPhone|iPad|iPod|CriOS\/|FxiOS\/|EdgiOS\//i.test(ua);
  const isSafariOnly = /Safari\//i.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua);
  return !isFirefox && !isIosWebKit && !isSafariOnly;
}
