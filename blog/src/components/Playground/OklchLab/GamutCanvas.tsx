import type { KeyboardEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  clamp,
  clipOklchToGamut,
  getGamutStatus,
  linearSrgbToLinearP3,
  linearSrgbToSrgb,
  maxChromaInGamut,
  oklabToLinearSrgb,
} from './colorEngine';

type GamutCanvasProps = {
  hue: number;
  lightness: number;
  chroma: number;
  onChange: (nextL: number, nextC: number) => void;
};

export const CANVAS_MAX_CHROMA = 0.37;
const DEG_TO_RAD = Math.PI / 180;

function subscribeDarkTheme(onStoreChange: () => void): () => void {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  document.body.addEventListener('theme-set', onStoreChange);
  return () => {
    observer.disconnect();
    document.body.removeEventListener('theme-set', onStoreChange);
  };
}

function getDarkThemeSnapshot(): boolean {
  return document.documentElement.classList.contains('dark');
}

function getDarkThemeServerSnapshot(): boolean {
  return false;
}

export function GamutCanvas({
  hue,
  lightness,
  chroma,
  onChange,
}: GamutCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const backdropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const [size, setSize] = useState({ width: 340, height: 240 });
  const isDark = useSyncExternalStore(
    subscribeDarkTheme,
    getDarkThemeSnapshot,
    getDarkThemeServerSnapshot,
  );

  // Measure the inner canvas frame (excluding border) so CSS pixels match backing pixels 1:1.
  useEffect(() => {
    const el = frameRef.current;
    if (!el)
      return;

    const updateSize = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) {
        const h = Math.round(clamp(w * 0.68, 210, 270));
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Render the heavy 2D Lightness (Y) × Chroma (X) slice to an offscreen cache only when Hue / size / theme change.
  useEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = size.width;
    const cssH = size.height;
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));

    if (!backdropCanvasRef.current) {
      backdropCanvasRef.current = document.createElement('canvas');
    }
    const offscreen = backdropCanvasRef.current;
    if (offscreen.width !== pxW || offscreen.height !== pxH) {
      offscreen.width = pxW;
      offscreen.height = pxH;
    }
    const ctx = offscreen.getContext('2d');
    if (!ctx)
      return;

    const imageData = ctx.createImageData(pxW, pxH);
    const data = imageData.data;

    const rad = hue * DEG_TO_RAD;
    const cosH = Math.cos(rad);
    const sinH = Math.sin(rad);

    // Subtle neutral backdrop outside Display-P3.
    const bgBase = isDark ? 22 : 244;
    const bgGrid = isDark ? 30 : 235;

    for (let y = 0; y < pxH; y++) {
      const l = 1 - y / Math.max(1, pxH - 1);
      const srgbMaxC = maxChromaInGamut(l, hue, 'srgb');

      for (let x = 0; x < pxW; x++) {
        const c = (x / Math.max(1, pxW - 1)) * CANVAS_MAX_CHROMA;
        const idx = (y * pxW + x) * 4;

        const linSrgb = oklabToLinearSrgb({ l, a: c * cosH, b: c * sinH });
        const inSrgb = linSrgb.r >= 0 && linSrgb.r <= 1
          && linSrgb.g >= 0 && linSrgb.g <= 1
          && linSrgb.b >= 0 && linSrgb.b <= 1;

        if (inSrgb) {
          const srgb = linearSrgbToSrgb(linSrgb);
          data[idx] = Math.round(srgb.r * 255);
          data[idx + 1] = Math.round(srgb.g * 255);
          data[idx + 2] = Math.round(srgb.b * 255);
          data[idx + 3] = 255;
        }
        else {
          const linP3 = linearSrgbToLinearP3(linSrgb);
          const inP3 = linP3.r >= 0 && linP3.r <= 1
            && linP3.g >= 0 && linP3.g <= 1
            && linP3.b >= 0 && linP3.b <= 1;

          if (inP3) {
            // Preview P3 extension using boundary sRGB tint + subtle diagonal hatch so users see P3 clearly on any display.
            const boundaryLin = oklabToLinearSrgb({ l, a: srgbMaxC * cosH, b: srgbMaxC * sinH });
            const boundarySrgb = linearSrgbToSrgb(boundaryLin);
            const hatch = ((x + y) % Math.round(6 * dpr)) < Math.round(1.5 * dpr) ? 0.88 : 1;
            data[idx] = Math.round(clamp(boundarySrgb.r * hatch, 0, 1) * 255);
            data[idx + 1] = Math.round(clamp(boundarySrgb.g * hatch, 0, 1) * 255);
            data[idx + 2] = Math.round(clamp(boundarySrgb.b * hatch, 0, 1) * 255);
            data[idx + 3] = 230;
          }
          else {
            const checker = ((Math.floor(x / (10 * dpr)) + Math.floor(y / (10 * dpr))) & 1) === 0;
            const v = checker ? bgBase : bgGrid;
            data[idx] = v;
            data[idx + 1] = v;
            data[idx + 2] = v;
            data[idx + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);

    // Draw crisp Display-P3 boundary (dashed) and sRGB boundary (solid) curves onto the cached backdrop.
    ctx.save();
    ctx.scale(dpr, dpr);

    const drawBoundary = (gamut: 'srgb' | 'p3', dashed: boolean, stroke: string) => {
      ctx.beginPath();
      const samples = 96;
      for (let i = 0; i <= samples; i++) {
        const l = 1 - i / samples;
        const maxC = maxChromaInGamut(l, hue, gamut);
        const px = (maxC / CANVAS_MAX_CHROMA) * cssW;
        const py = (1 - l) * cssH;
        if (i === 0)
          ctx.moveTo(px, py);
        else
          ctx.lineTo(px, py);
      }
      ctx.setLineDash(dashed ? [4, 3] : []);
      ctx.lineWidth = dashed ? 1.25 : 1.5;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    };

    drawBoundary('p3', true, isDark ? 'rgba(255,255,255,0.6)' : 'rgba(24,24,27,0.5)');
    drawBoundary('srgb', false, isDark ? 'rgba(255,255,255,0.92)' : 'rgba(24,24,27,0.85)');
    ctx.restore();
  }, [hue, size, isDark]);

  // Composite cached gamut field + active reticle at 60fps during touch drag.
  useEffect(() => {
    const canvas = canvasRef.current;
    const offscreen = backdropCanvasRef.current;
    if (!canvas || !offscreen)
      return;
    const ctx = canvas.getContext('2d');
    if (!ctx)
      return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = size.width;
    const cssH = size.height;
    const pxW = offscreen.width;
    const pxH = offscreen.height;

    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    ctx.clearRect(0, 0, pxW, pxH);
    ctx.drawImage(offscreen, 0, 0);

    // Draw active selection reticle and sRGB-clip connector when picked in P3.
    ctx.save();
    ctx.scale(dpr, dpr);

    const rawX = clamp((chroma / CANVAS_MAX_CHROMA) * cssW, 0, cssW);
    const rawY = clamp((1 - lightness) * cssH, 0, cssH);
    const gamutStatus = getGamutStatus({ l: lightness, c: chroma, h: hue });

    if (gamutStatus !== 'srgb') {
      const clipped = clipOklchToGamut({ l: lightness, c: chroma, h: hue }, 'srgb');
      const clipX = clamp((clipped.c / CANVAS_MAX_CHROMA) * cssW, 0, cssW);
      ctx.beginPath();
      ctx.setLineDash([2, 2]);
      ctx.moveTo(rawX, rawY);
      ctx.lineTo(clipX, rawY);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = lightness > 0.55 ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.85)';
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(clipX, rawY, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = '#09090b';
      ctx.stroke();
    }

    // Outer & inner high-contrast ring for the main cursor.
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(rawX, rawY, 7, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#09090b';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rawX, rawY, 6, 0, Math.PI * 2);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.restore();
  }, [hue, lightness, chroma, size, isDark]);

  const pickFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas)
        return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0)
        return;

      const normX = clamp((clientX - rect.left) / rect.width, 0, 1);
      const normY = clamp((clientY - rect.top) / rect.height, 0, 1);
      const nextL = clamp(1 - normY, 0.08, 0.96);
      const p3Max = maxChromaInGamut(nextL, hue, 'p3');
      const requestedC = normX * CANVAS_MAX_CHROMA;
      // Snap cleanly inside Display-P3 so users can explore both sRGB and P3 without getting lost in unrenderable space.
      const clampedC = clamp(Math.min(requestedC, p3Max), 0, CANVAS_MAX_CHROMA);
      const nextC = Math.floor(clampedC * 10000) / 10000;
      onChange(Number(nextL.toFixed(3)), nextC);
    },
    [hue, onChange],
  );

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0)
      return;
    e.preventDefault();
    isDraggingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    catch {
      // Synthetic pointer events may not support pointer capture
    }
    e.currentTarget.focus({ preventScroll: true });
    pickFromClientPoint(e.clientX, e.clientY);
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!isDraggingRef.current)
      return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current)
      return;
    pickFromClientPoint(e.clientX, e.clientY);
  }

  function handlePointerUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!isDraggingRef.current)
      return;
    isDraggingRef.current = false;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.releasePointerCapture(e.pointerId);
    }
    catch {
      // Ignore release errors
    }
  }

  function handleLostPointerCapture() {
    isDraggingRef.current = false;
    activePointerIdRef.current = null;
  }

  function handleKeyDown(e: KeyboardEvent<HTMLCanvasElement>) {
    const stepL = e.shiftKey ? 0.005 : 0.02;
    const stepC = e.shiftKey ? 0.002 : 0.01;
    let nextL = lightness;
    let nextC = chroma;

    switch (e.key) {
      case 'ArrowUp':
        nextL = clamp(lightness + stepL, 0.08, 0.96);
        break;
      case 'ArrowDown':
        nextL = clamp(lightness - stepL, 0.08, 0.96);
        break;
      case 'ArrowRight':
        nextC = clamp(chroma + stepC, 0, maxChromaInGamut(lightness, hue, 'p3'));
        break;
      case 'ArrowLeft':
        nextC = clamp(chroma - stepC, 0, CANVAS_MAX_CHROMA);
        break;
      default:
        return;
    }

    e.preventDefault();
    onChange(Number(nextL.toFixed(3)), Number(nextC.toFixed(4)));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground">
          L × C 가멋 평면 (H
          {' '}
          {Math.round(hue)}
          °)
        </span>
        <div className="flex items-center gap-3 font-mono">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 bg-foreground" aria-hidden="true" />
            sRGB
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0 w-3 border-t border-dashed border-foreground/70" aria-hidden="true" />
            P3
          </span>
        </div>
      </div>

      <div ref={frameRef} className="relative overflow-hidden rounded-lg border border-border">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label={`OKLCH Lightness and Chroma 2D picker at hue ${Math.round(hue)} degrees. Current lightness ${Math.round(lightness * 100)} percent, chroma ${chroma.toFixed(3)}. Use arrow keys or drag to adjust.`}
          data-testid="gamut-canvas"
          style={{ width: '100%', height: `${size.height}px` }}
          className="oklch-lab-canvas block cursor-crosshair touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handleLostPointerCapture}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={handleKeyDown}
        />
        <span
          className="pointer-events-none absolute top-1.5 left-2 rounded bg-background/80 px-1 py-0.5 font-mono text-[10px] text-foreground backdrop-blur-[2px]"
          aria-hidden="true"
        >
          L 1.0
        </span>
        <span
          className="pointer-events-none absolute bottom-1.5 left-2 rounded bg-background/80 px-1 py-0.5 font-mono text-[10px] text-foreground backdrop-blur-[2px]"
          aria-hidden="true"
        >
          L 0.0
        </span>
        <span
          className="pointer-events-none absolute right-2 bottom-1.5 rounded bg-background/80 px-1 py-0.5 font-mono text-[10px] text-foreground backdrop-blur-[2px]"
          aria-hidden="true"
        >
          C
          {' '}
          {CANVAS_MAX_CHROMA}
        </span>
      </div>
    </div>
  );
}
