import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { CompareMode, GlassSettings, LensDimensions, Point } from './types';
import { GripHorizontal } from 'lucide-react';
import { useId, useRef, useState } from 'react';

interface GlassLensProps {
  settings: GlassSettings;
  dimensions: LensDimensions;
  mapDataUrl: string;
  position: Point;
  svgBackdropSupported: boolean;
  onMove: (next: Point, announce?: string) => void;
  clampPosition: (raw: Point) => Point;
}

interface LensSurfaceStyleParams {
  mode: 'liquid' | 'blur';
  filterId: string;
  settings: GlassSettings;
  svgBackdropSupported: boolean;
}

function buildLensStyle({
  mode,
  filterId,
  settings,
  svgBackdropSupported,
}: LensSurfaceStyleParams): CSSProperties {
  const rimRatio = settings.highlight / 100;
  const topRim = (0.12 + rimRatio * 0.68).toFixed(3);
  const bottomRim = (0.06 + rimRatio * 0.34).toFixed(3);
  const outerBorder = (0.14 + rimRatio * 0.34).toFixed(3);

  if (mode === 'blur') {
    const blurPx = settings.blur + 10;
    const backdrop = `blur(${blurPx}px) saturate(1.35)`;
    return {
      backdropFilter: backdrop,
      WebkitBackdropFilter: backdrop,
      background: 'rgba(255, 255, 255, 0.14)',
      border: `1px solid rgba(255, 255, 255, ${outerBorder})`,
      boxShadow: '0 10px 28px rgba(0, 0, 0, 0.18)',
    };
  }

  // Fallback for iOS Safari / WebKit / Firefox where backdrop-filter: url(#id) does not render SVG displacement.
  if (!svgBackdropSupported) {
    const scaleRatio = Math.min(1, settings.scale / 80);
    const chromaRatio = (settings.chromatic / 100) * scaleRatio;
    const fallbackBlur = Math.max(settings.blur, 6 + Math.round(scaleRatio * 4));
    const saturate = (1.55 + scaleRatio * 0.45).toFixed(2);
    const contrast = (1.04 + scaleRatio * 0.08).toFixed(2);
    const backdrop = `blur(${fallbackBlur}px) saturate(${saturate}) contrast(${contrast})`;
    const shadows = [
      `inset 0 1.5px 2px rgba(255, 255, 255, ${topRim})`,
      `inset 0 -2px 5px rgba(255, 255, 255, ${bottomRim})`,
      `inset 2px 0 6px rgba(255, 255, 255, ${(0.12 + rimRatio * 0.28).toFixed(3)})`,
      `inset 0 0 ${Math.round(8 + scaleRatio * 14)}px rgba(255, 255, 255, ${(0.08 + scaleRatio * 0.14).toFixed(3)})`,
    ];

    if (chromaRatio > 0.02) {
      const chromaAlpha = (0.14 + chromaRatio * 0.32).toFixed(3);
      shadows.push(
        `inset 2.5px 0 6px rgba(56, 189, 248, ${chromaAlpha})`,
        `inset -2.5px 0 6px rgba(251, 113, 133, ${chromaAlpha})`,
      );
    }

    shadows.push('0 14px 36px rgba(0, 0, 0, 0.24)');

    return {
      backdropFilter: backdrop,
      WebkitBackdropFilter: backdrop,
      background:
        'linear-gradient(135deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.06) 48%, rgba(255,255,255,0.18) 100%)',
      border: `1px solid rgba(255, 255, 255, ${outerBorder})`,
      boxShadow: shadows.join(', '),
    };
  }

  const backdrop = settings.blur > 0
    ? `blur(${settings.blur}px) url(#${filterId}) saturate(1.4)`
    : `url(#${filterId}) saturate(1.4)`;

  return {
    backdropFilter: backdrop,
    WebkitBackdropFilter: backdrop,
    background: 'rgba(255, 255, 255, 0.06)',
    border: `1px solid rgba(255, 255, 255, ${outerBorder})`,
    boxShadow: [
      `inset 0 1.5px 1.5px rgba(255, 255, 255, ${topRim})`,
      `inset 0 -1.5px 2.5px rgba(255, 255, 255, ${bottomRim})`,
      `inset 1.5px 0 3px rgba(255, 255, 255, ${(rimRatio * 0.22).toFixed(3)})`,
      '0 14px 34px rgba(0, 0, 0, 0.22)',
    ].join(', '),
  };
}

function buildSpecularOverlay(highlight: number, mode: 'liquid' | 'blur'): CSSProperties {
  const ratio = highlight / 100;
  if (mode === 'blur' || ratio <= 0.01) {
    return { opacity: 0 };
  }

  const topGlint = (ratio * 0.55).toFixed(3);
  const edgeGlint = (ratio * 0.28).toFixed(3);
  return {
    opacity: 1,
    background: [
      `radial-gradient(120% 70% at 18% 0%, rgba(255, 255, 255, ${topGlint}) 0%, rgba(255, 255, 255, 0) 58%)`,
      `radial-gradient(90% 60% at 86% 100%, rgba(255, 255, 255, ${edgeGlint}) 0%, rgba(255, 255, 255, 0) 55%)`,
    ].join(', '),
  };
}

export function GlassLens({
  settings,
  dimensions,
  mapDataUrl,
  position,
  svgBackdropSupported,
  onMove,
  clampPosition,
}: GlassLensProps) {
  const rawId = useId();
  const filterId = `lg-filter-${rawId.replace(/[^a-z0-9]/gi, '')}`;

  const [isDragging, setIsDragging] = useState(false);
  const draggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const dragOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const spread = (settings.chromatic / 100) * 0.24;
  const rScale = settings.scale * (1 + spread);
  const gScale = settings.scale;
  const bScale = settings.scale * (1 - spread);
  const hasChromatic = settings.chromatic > 0 && settings.scale > 0;

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0)
      return;
    event.stopPropagation();

    const parent = containerRef.current?.parentElement;
    if (!parent)
      return;

    const parentRect = parent.getBoundingClientRect();
    const pointerX = event.clientX - parentRect.left;
    const pointerY = event.clientY - parentRect.top;

    dragOffsetRef.current = {
      x: pointerX - position.x,
      y: pointerY - position.y,
    };

    draggingRef.current = true;
    activePointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    catch {
      // Synthetic pointer events may not support pointer capture
    }
    setIsDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current)
      return;
    if (activePointerIdRef.current !== null && event.pointerId !== activePointerIdRef.current)
      return;
    const parent = containerRef.current?.parentElement;
    if (!parent)
      return;

    const parentRect = parent.getBoundingClientRect();
    const rawX = event.clientX - parentRect.left - dragOffsetRef.current.x;
    const rawY = event.clientY - parentRect.top - dragOffsetRef.current.y;
    onMove(clampPosition({ x: rawX, y: rawY }));
  }

  function endDrag(event?: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current)
      return;
    draggingRef.current = false;
    activePointerIdRef.current = null;
    if (event) {
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      }
      catch {
        // Ignore capture release errors
      }
    }
    setIsDragging(false);
  }

  function handleLostPointerCapture() {
    draggingRef.current = false;
    activePointerIdRef.current = null;
    setIsDragging(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 4 : 16;
    let dx = 0;
    let dy = 0;
    let label = '';

    switch (event.key) {
      case 'ArrowLeft':
        dx = -step;
        label = 'Lens moved left';
        break;
      case 'ArrowRight':
        dx = step;
        label = 'Lens moved right';
        break;
      case 'ArrowUp':
        dy = -step;
        label = 'Lens moved up';
        break;
      case 'ArrowDown':
        dy = step;
        label = 'Lens moved down';
        break;
      default:
        return;
    }

    event.preventDefault();
    onMove(clampPosition({ x: position.x + dx, y: position.y + dy }), label);
  }

  const compareMode: CompareMode = settings.compareMode;
  const isSplit = compareMode === 'split';

  return (
    <>
      {/* Hidden SVG filter definition — must not use display:none or Chromium skips filter resolution */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none', overflow: 'hidden' }}
      >
        <defs>
          <filter
            id={filterId}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            filterUnits="objectBoundingBox"
            colorInterpolationFilters="sRGB"
          >
            {mapDataUrl && (
              <feImage
                href={mapDataUrl}
                x="0"
                y="0"
                width={dimensions.width}
                height={dimensions.height}
                preserveAspectRatio="none"
                result="dispMap"
              />
            )}
            {hasChromatic
              ? (
                  <>
                    <feDisplacementMap
                      in="SourceGraphic"
                      in2="dispMap"
                      scale={rScale}
                      xChannelSelector="R"
                      yChannelSelector="G"
                      result="dispR"
                    />
                    <feColorMatrix
                      in="dispR"
                      type="matrix"
                      values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                      result="chanR"
                    />
                    <feDisplacementMap
                      in="SourceGraphic"
                      in2="dispMap"
                      scale={gScale}
                      xChannelSelector="R"
                      yChannelSelector="G"
                      result="dispG"
                    />
                    <feColorMatrix
                      in="dispG"
                      type="matrix"
                      values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                      result="chanG"
                    />
                    <feDisplacementMap
                      in="SourceGraphic"
                      in2="dispMap"
                      scale={bScale}
                      xChannelSelector="R"
                      yChannelSelector="G"
                      result="dispB"
                    />
                    <feColorMatrix
                      in="dispB"
                      type="matrix"
                      values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                      result="chanB"
                    />
                    <feBlend in="chanR" in2="chanG" mode="screen" result="rg" />
                    <feBlend in="rg" in2="chanB" mode="screen" />
                  </>
                )
              : (
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={gScale}
                    xChannelSelector="R"
                    yChannelSelector="G"
                  />
                )}
          </filter>
        </defs>
      </svg>

      {/* Draggable lens assembly positioned via compositor transform */}
      <div
        ref={containerRef}
        role="button"
        tabIndex={0}
        data-testid="liquid-glass-lens"
        data-dragging={isDragging ? 'true' : 'false'}
        aria-label="Draggable glass lens. Drag or use arrow keys to move."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={handleLostPointerCapture}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="lg-lens-handle lg-lens-motion absolute left-0 top-0 z-10 flex items-center gap-3 focus-visible:rounded-2xl"
        style={{
          transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        }}
      >
        {isSplit
          ? (
              <>
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    data-testid="lens-blur-surface"
                    className="relative overflow-hidden"
                    style={{
                      width: dimensions.width,
                      height: dimensions.height,
                      borderRadius: dimensions.borderRadius,
                      ...buildLensStyle({
                        mode: 'blur',
                        filterId,
                        settings,
                        svgBackdropSupported,
                      }),
                    }}
                  >
                    <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-2">
                      <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/95 backdrop-blur-sm">
                        Blur
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <div
                    data-testid="lens-liquid-surface"
                    className="relative overflow-hidden"
                    style={{
                      width: dimensions.width,
                      height: dimensions.height,
                      borderRadius: dimensions.borderRadius,
                      ...buildLensStyle({
                        mode: 'liquid',
                        filterId,
                        settings,
                        svgBackdropSupported,
                      }),
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        borderRadius: dimensions.borderRadius,
                        ...buildSpecularOverlay(settings.highlight, 'liquid'),
                      }}
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-2">
                      <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/95 backdrop-blur-sm">
                        Liquid
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )
          : (
              <div
                data-testid={compareMode === 'liquid' ? 'lens-liquid-surface' : 'lens-blur-surface'}
                className="relative overflow-hidden"
                style={{
                  width: dimensions.width,
                  height: dimensions.height,
                  borderRadius: dimensions.borderRadius,
                  ...buildLensStyle({
                    mode: compareMode === 'blur' ? 'blur' : 'liquid',
                    filterId,
                    settings,
                    svgBackdropSupported,
                  }),
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    borderRadius: dimensions.borderRadius,
                    ...buildSpecularOverlay(
                      settings.highlight,
                      compareMode === 'blur' ? 'blur' : 'liquid',
                    ),
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center opacity-50">
                  <GripHorizontal className="h-3.5 w-3.5 text-white drop-shadow" aria-hidden="true" />
                </div>
              </div>
            )}
      </div>
    </>
  );
}
