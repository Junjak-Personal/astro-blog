import type { ChangeEvent, CSSProperties, DragEvent, KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { DitherAlgorithm, DitherParams, LabLocale, PaletteId, SampleId } from './types';
import {
  Check,
  Columns2,
  Contrast,
  Copy,
  Download,
  MoveHorizontal,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { paintDitherResult, processDither } from './ditherEngine';
import { LAB_COPY } from './i18n';
import { ALGORITHMS, PALETTE_PRESETS } from './palettes';
import { renderSampleToCanvas, SAMPLE_HEIGHT, SAMPLE_WIDTH, SAMPLES } from './samples';
import './dithering-lab.css';

const MAX_IMAGE_EDGE = 960;
const MOBILE_MAX_IMAGE_EDGE = 720;
const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|avif|heic|heif|svg)$/i;

const DEFAULT_PARAMS: DitherParams = {
  algorithm: 'atkinson',
  paletteId: 'classic-mac',
  customForeground: '#059669',
  customBackground: '#f8fafc',
  cellSize: 2,
  contrast: 0,
  brightness: 0,
  threshold: 0,
  invert: false,
};

type SourceImageState = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  label: string;
};

type CopyFeedbackState = {
  status: 'idle' | 'copied' | 'failed';
  announcement: string;
};

interface DitheringLabProps {
  locale?: LabLocale;
}

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  }
  finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export function DitheringLab({ locale = 'ko' }: DitheringLabProps) {
  const controlId = useId();
  const copy = LAB_COPY[locale];

  const [sampleId, setSampleId] = useState<SampleId | null>('sphere');
  const [params, setParams] = useState<DitherParams>(DEFAULT_PARAMS);
  const [splitEnabled, setSplitEnabled] = useState(true);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [sourceInfo, setSourceInfo] = useState<{ width: number; height: number; label: string }>({
    width: SAMPLE_WIDTH,
    height: SAMPLE_HEIGHT,
    label: SAMPLES[0].label[locale],
  });
  const [renderMs, setRenderMs] = useState<number>(0);
  const [textPreview, setTextPreview] = useState<{ text: string; cols: number; rows: number } | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState>({
    status: 'idle',
    announcement: '',
  });

  const canvasFrameRef = useRef<HTMLDivElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ditherCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceRef = useRef<SourceImageState | null>(null);
  const paramsRef = useRef<DitherParams>(params);
  paramsRef.current = params;
  const isDraggingSplitRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef<string>('');

  const groupedAlgorithms = useMemo(() => {
    return [
      {
        title: copy.groupOrdered,
        items: ALGORITHMS.filter((item) => item.group === 'ordered'),
      },
      {
        title: copy.groupDiffusion,
        items: ALGORITHMS.filter((item) => item.group === 'diffusion'),
      },
      {
        title: copy.groupNoiseText,
        items: ALGORITHMS.filter((item) => item.group === 'noise' || item.group === 'text'),
      },
    ];
  }, [copy]);

  const runRender = useCallback((nextParams: DitherParams) => {
    const source = sourceRef.current;
    const outputCanvas = ditherCanvasRef.current;
    if (!source || !outputCanvas)
      return;

    if (!scratchCanvasRef.current)
      scratchCanvasRef.current = document.createElement('canvas');

    const result = processDither(source.data, source.width, source.height, nextParams);
    paintDitherResult(
      outputCanvas,
      scratchCanvasRef.current,
      source.width,
      source.height,
      result,
    );

    setRenderMs(result.durationMs);
    if (result.textOutput !== null) {
      setTextPreview({
        text: result.textOutput,
        cols: result.textCols,
        rows: result.textRows,
      });
    }
    else {
      setTextPreview(null);
    }
  }, []);

  const loadSample = useCallback((nextSampleId: SampleId, nextParams: DitherParams) => {
    const origCanvas = originalCanvasRef.current;
    if (!origCanvas)
      return;

    renderSampleToCanvas(nextSampleId, origCanvas);
    const ctx = origCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx)
      return;

    const imageData = ctx.getImageData(0, 0, origCanvas.width, origCanvas.height);
    const meta = SAMPLES.find((item) => item.id === nextSampleId) ?? SAMPLES[0];
    sourceRef.current = {
      width: origCanvas.width,
      height: origCanvas.height,
      data: imageData.data,
      label: meta.label[locale],
    };
    setSampleId(nextSampleId);
    setSourceInfo({
      width: origCanvas.width,
      height: origCanvas.height,
      label: meta.label[locale],
    });
    runRender(nextParams);
  }, [locale, runRender]);

  const commitLoadedSource = useCallback((
    sourceDrawable: CanvasImageSource,
    naturalW: number,
    naturalH: number,
    fileName: string,
  ) => {
    const origCanvas = originalCanvasRef.current;
    if (!origCanvas || naturalW <= 0 || naturalH <= 0)
      return;

    const maxEdge = typeof window !== 'undefined' && window.innerWidth < 640
      ? MOBILE_MAX_IMAGE_EDGE
      : MAX_IMAGE_EDGE;
    const scale = Math.min(1, maxEdge / Math.max(naturalW, naturalH));
    const targetW = Math.max(32, Math.round(naturalW * scale));
    const targetH = Math.max(32, Math.round(naturalH * scale));

    origCanvas.width = targetW;
    origCanvas.height = targetH;
    const ctx = origCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx)
      return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(sourceDrawable, 0, 0, targetW, targetH);
    const imageData = ctx.getImageData(0, 0, targetW, targetH);

    const label = fileName || copy.customImage;
    sourceRef.current = {
      width: targetW,
      height: targetH,
      data: imageData.data,
      label,
    };
    setSampleId(null);
    setSourceInfo({ width: targetW, height: targetH, label });
    runRender(paramsRef.current);
  }, [copy.customImage, runRender]);

  const loadImageFile = useCallback((file: File) => {
    const isImage = file.type.startsWith('image/') || IMAGE_EXT_RE.test(file.name);
    if (!isImage)
      return;

    const loadViaHtmlImage = () => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        commitLoadedSource(img, img.naturalWidth, img.naturalHeight, file.name);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
      };
      img.src = url;
    };

    // Prefer createImageBitmap for large smartphone photos so full-res bitmaps can be closed immediately after downscaling
    if (typeof createImageBitmap === 'function' && file.type !== 'image/svg+xml') {
      void createImageBitmap(file)
        .then((bitmap) => {
          try {
            commitLoadedSource(bitmap, bitmap.width, bitmap.height, file.name);
          }
          finally {
            bitmap.close();
          }
        })
        .catch(() => {
          loadViaHtmlImage();
        });
      return;
    }

    loadViaHtmlImage();
  }, [commitLoadedSource]);

  // Initial mount: render default sample once
  useEffect(() => {
    if (!sourceRef.current)
      loadSample('sphere', DEFAULT_PARAMS);
  }, [loadSample]);

  // Re-render whenever parameters change (after initial source is loaded)
  useEffect(() => {
    if (!sourceRef.current)
      return;
    const rafId = window.requestAnimationFrame(() => {
      runRender(params);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [params, runRender]);

  // Global clipboard paste support for images
  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items;
      if (!items)
        return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            loadImageFile(file);
            break;
          }
        }
      }
    }
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadImageFile]);

  // Clear copy timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null)
        window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  function handleSelectSample(nextId: SampleId) {
    loadSample(nextId, params);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file)
      loadImageFile(file);
    event.target.value = '';
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDraggingFile)
      setIsDraggingFile(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null))
      return;
    setIsDraggingFile(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file)
      loadImageFile(file);
  }

  function updateSplitFromClientX(clientX: number) {
    const frame = canvasFrameRef.current;
    if (!frame)
      return;
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0)
      return;
    const ratio = (clientX - rect.left) / rect.width;
    setSplitRatio(Math.max(0.02, Math.min(0.98, ratio)));
  }

  function handleSplitPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0)
      return;
    event.preventDefault();
    isDraggingSplitRef.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    catch {
      // Synthetic pointer events may not support pointer capture
    }
    updateSplitFromClientX(event.clientX);
  }

  function handleSplitPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isDraggingSplitRef.current)
      return;
    updateSplitFromClientX(event.clientX);
  }

  function handleSplitPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    isDraggingSplitRef.current = false;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
    }
    catch {
      // Ignore capture release errors
    }
  }

  function handleSplitLostCapture() {
    isDraggingSplitRef.current = false;
  }

  function handleSplitKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.1 : 0.02;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitRatio((prev) => Math.max(0, prev - step));
    }
    else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitRatio((prev) => Math.min(1, prev + step));
    }
    else if (event.key === 'Home') {
      event.preventDefault();
      setSplitRatio(0);
    }
    else if (event.key === 'End') {
      event.preventDefault();
      setSplitRatio(1);
    }
  }

  function handleDownloadPng() {
    const canvas = ditherCanvasRef.current;
    if (!canvas)
      return;
    const filename = `dither-${params.algorithm}-${params.paletteId}.png`;

    const triggerAnchorDownload = (href: string, revokeAfter?: () => void) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (revokeAfter) {
        window.setTimeout(revokeAfter, 10_000);
      }
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) {
          triggerAnchorDownload(canvas.toDataURL('image/png'));
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
        triggerAnchorDownload(objectUrl, () => URL.revokeObjectURL(objectUrl));
      }, 'image/png');
      return;
    }

    triggerAnchorDownload(canvas.toDataURL('image/png'));
  }

  async function handleCopyText() {
    if (!textPreview)
      return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(textPreview.text);
      ok = true;
    }
    catch {
      ok = legacyCopyText(textPreview.text);
    }

    if (copyTimerRef.current !== null)
      window.clearTimeout(copyTimerRef.current);

    let message = ok ? copy.copied : copy.copyFailed;
    // Append no-break space if repeating identical announcement so VoiceOver re-announces
    if (message === lastAnnouncementRef.current)
      message += '\u00A0';
    lastAnnouncementRef.current = message;

    setCopyFeedback({
      status: ok ? 'copied' : 'failed',
      announcement: message,
    });

    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback({ status: 'idle', announcement: '' });
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleResetAdjustments() {
    setParams((prev) => ({
      ...prev,
      cellSize: DEFAULT_PARAMS.cellSize,
      contrast: DEFAULT_PARAMS.contrast,
      brightness: DEFAULT_PARAMS.brightness,
      threshold: DEFAULT_PARAMS.threshold,
      invert: DEFAULT_PARAMS.invert,
    }));
  }

  function setAlgorithm(algorithm: DitherAlgorithm) {
    setParams((prev) => ({ ...prev, algorithm }));
  }

  function setPalette(paletteId: PaletteId) {
    setParams((prev) => ({ ...prev, paletteId }));
  }

  const splitPercent = Math.round(splitRatio * 100);
  const isTextMode = params.algorithm === 'braille' || params.algorithm === 'ascii';

  return (
    <section
      className="dithering-lab my-4 overflow-hidden rounded-lg border border-border bg-card text-foreground"
      aria-label="Dithering Lab"
      data-testid="dithering-lab"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
        {/* Left: Sample presets + Upload */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label="Sample scenes">
            {SAMPLES.map((sample) => {
              const active = sampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  data-testid={`sample-${sample.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectSample(sample.id)}
                  className={cn(
                    'dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center rounded-md border px-2.5 text-[0.8125rem] font-medium sm:h-8 sm:min-h-0',
                    active
                      ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-border bg-background text-foreground hover:bg-muted',
                  )}
                >
                  {sample.label[locale]}
                </button>
              );
            })}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
            aria-label={copy.upload}
          />
          <button
            type="button"
            data-testid="upload-btn"
            onClick={() => fileInputRef.current?.click()}
            className="dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[0.8125rem] font-medium text-foreground hover:bg-muted sm:h-8 sm:min-h-0"
          >
            <Upload className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.upload}</span>
          </button>
          <span className="hidden text-[0.8125rem] text-muted-foreground xl:inline">
            {copy.pasteHint}
          </span>
        </div>

        {/* Right: Performance readout + Split toggle + Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-testid="render-timing"
            className="inline-flex min-h-[36px] items-center rounded-md border border-border bg-background px-2 font-mono text-xs tabular-nums text-muted-foreground sm:h-8 sm:min-h-0 sm:text-[0.8125rem]"
          >
            {`${renderMs.toFixed(1)} ms · ${sourceInfo.width}×${sourceInfo.height}`}
          </span>

          <button
            type="button"
            data-testid="split-toggle"
            aria-pressed={splitEnabled}
            onClick={() => setSplitEnabled((prev) => !prev)}
            className={cn(
              'dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center gap-1.5 rounded-md border px-2.5 text-[0.8125rem] font-medium sm:h-8 sm:min-h-0',
              splitEnabled
                ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-border bg-background text-foreground hover:bg-muted',
            )}
          >
            <Columns2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.splitCompare}</span>
          </button>

          {isTextMode && (
            <span className="relative inline-flex items-center">
              <button
                type="button"
                data-testid="copy-text-btn"
                onClick={handleCopyText}
                className="dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[0.8125rem] font-medium text-foreground hover:bg-muted sm:h-8 sm:min-h-0"
              >
                {copyFeedback.status === 'copied'
                  ? <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  : <Copy className="size-3.5 shrink-0" aria-hidden="true" />}
                <span>{copyFeedback.status === 'copied' ? copy.copied : copy.copyText}</span>
              </button>
              <span
                role="status"
                aria-live="polite"
                className="sr-only"
              >
                {copyFeedback.announcement}
              </span>
            </span>
          )}

          <button
            type="button"
            data-testid="download-png-btn"
            onClick={handleDownloadPng}
            className="dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-600 px-3 text-[0.8125rem] font-medium text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500 sm:h-8 sm:min-h-0"
          >
            <Download className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.downloadPng}</span>
          </button>
        </div>
      </div>

      {/* Main Workbench: Stage + Control Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_292px]">
        {/* Left: Canvas Stage & Optional Text Preview */}
        <div className="flex min-w-0 flex-col border-b border-border lg:border-b-0 lg:border-r">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              'dithering-lab-stage relative flex min-h-[240px] flex-1 select-none items-center justify-center overflow-hidden bg-zinc-100 p-2.5 dark:bg-zinc-950 sm:min-h-[260px] sm:p-4',
              isDraggingFile && 'outline-2 outline-dashed -outline-offset-4 outline-emerald-500',
            )}
          >
            <div
              ref={canvasFrameRef}
              className="relative w-full max-w-[720px] overflow-hidden rounded border border-border bg-background shadow-sm"
            >
              {/* Base layer: Dithered result */}
              <canvas
                ref={ditherCanvasRef}
                data-testid="dither-canvas"
                className="block w-full"
              />

              {/* Overlay layer: Original image clipped by split ratio */}
              <canvas
                ref={originalCanvasRef}
                data-testid="original-canvas"
                className="pointer-events-none absolute inset-0 block size-full"
                style={{
                  clipPath: splitEnabled ? `inset(0 ${100 - splitRatio * 100}% 0 0)` : 'inset(0 100% 0 0)',
                }}
              />

              {/* Before / After Corner Labels */}
              {splitEnabled && (
                <>
                  <span className="pointer-events-none absolute left-2 top-2 rounded border border-white/20 bg-zinc-900/75 px-2 py-0.5 text-[0.8125rem] font-medium text-zinc-100">
                    {copy.before}
                  </span>
                  <span className="pointer-events-none absolute right-2 top-2 rounded border border-white/20 bg-zinc-900/75 px-2 py-0.5 text-[0.8125rem] font-medium text-zinc-100">
                    {copy.after}
                  </span>
                </>
              )}

              {/* Split Comparison Divider & Handle */}
              {splitEnabled && (
                <div
                  role="slider"
                  tabIndex={0}
                  data-testid="split-slider"
                  aria-label={copy.splitAria}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={splitPercent}
                  onPointerDown={handleSplitPointerDown}
                  onPointerMove={handleSplitPointerMove}
                  onPointerUp={handleSplitPointerUp}
                  onPointerCancel={handleSplitPointerUp}
                  onLostPointerCapture={handleSplitLostCapture}
                  onContextMenu={(e) => e.preventDefault()}
                  onKeyDown={handleSplitKeyDown}
                  className="dithering-lab-split group absolute inset-y-0 z-10 w-11 -translate-x-1/2 cursor-ew-resize touch-none select-none focus-visible:outline-none sm:w-8"
                  style={{ left: `${splitRatio * 100}%` }}
                >
                  <div className="mx-auto h-full w-0.5 bg-emerald-500 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]" />
                  <div className="dithering-lab-handle absolute left-1/2 top-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-emerald-600 bg-background text-foreground shadow-md group-focus-visible:ring-2 group-focus-visible:ring-emerald-500 group-focus-visible:ring-offset-2 sm:size-7">
                    <MoveHorizontal className="size-4 sm:size-3.5" aria-hidden="true" />
                  </div>
                </div>
              )}

              {/* Drag-and-drop overlay */}
              {isDraggingFile && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-background/85">
                  <div className="flex items-center gap-2 rounded-md border border-emerald-600 bg-card px-4 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <Upload className="size-4" aria-hidden="true" />
                    <span>{copy.dropHere}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Braille / ASCII Text Preview */}
          {isTextMode && textPreview && (
            <div className="min-w-0 max-w-full overflow-hidden border-t border-border bg-muted/20" data-testid="text-preview-panel">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-1.5">
                <span className="text-[0.8125rem] font-medium text-muted-foreground">
                  {copy.textPreview}
                  {' · '}
                  <span className="font-mono tabular-nums">
                    {`${textPreview.cols}×${textPreview.rows}`}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <span
                    data-visible={copyFeedback.status !== 'idle'}
                    className="dithering-lab-status text-[0.8125rem] font-medium text-emerald-600 dark:text-emerald-400"
                  >
                    {copyFeedback.status === 'failed' ? copy.copyFailed : copy.copied}
                  </span>
                  <button
                    type="button"
                    data-testid="preview-copy-btn"
                    onClick={handleCopyText}
                    className="dithering-lab-btn inline-flex min-h-[36px] touch-manipulation items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[0.8125rem] font-medium text-foreground hover:bg-muted sm:h-7 sm:min-h-0 sm:px-2"
                  >
                    {copyFeedback.status === 'copied'
                      ? <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      : <Copy className="size-3.5" aria-hidden="true" />}
                    <span>{copy.copyText}</span>
                  </button>
                </div>
              </div>
              <pre
                data-testid="text-preview-output"
                tabIndex={0}
                className="!m-0 max-h-56 max-w-full overflow-x-auto overflow-y-auto bg-background px-3 py-2 font-mono text-[10px] leading-[1.08] tracking-normal text-foreground"
              >
                {textPreview.text}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Control Rail */}
        <aside className="flex flex-col divide-y divide-border bg-card">
          {/* 1. Algorithm */}
          <div className="p-3">
            <div className="mb-2 text-[0.8125rem] font-semibold text-foreground">
              {copy.algorithm}
            </div>
            <div className="flex flex-col gap-2">
              {groupedAlgorithms.map((group) => (
                <div key={group.title}>
                  <div className="mb-1 text-[0.8125rem] text-muted-foreground">
                    {group.title}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-1">
                    {group.items.map((algo) => {
                      const active = params.algorithm === algo.id;
                      return (
                        <button
                          key={algo.id}
                          type="button"
                          data-testid={`algo-${algo.id}`}
                          aria-pressed={active}
                          onClick={() => setAlgorithm(algo.id)}
                          title={algo.label}
                          className={cn(
                            'dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center justify-center truncate rounded-md border px-1.5 text-xs font-medium sm:h-8 sm:min-h-0 sm:text-[0.8125rem]',
                            active
                              ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'border-border bg-background text-foreground hover:bg-muted',
                          )}
                        >
                          {algo.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Palette */}
          <div className="p-3">
            <div className="mb-2 text-[0.8125rem] font-semibold text-foreground">
              {copy.palette}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PALETTE_PRESETS.map((preset) => {
                const active = params.paletteId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`palette-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => setPalette(preset.id)}
                    className={cn(
                      'dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center gap-2 rounded-md border px-2 text-[0.8125rem] font-medium sm:h-8 sm:min-h-0',
                      active
                        ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border-border bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    <span className="inline-flex h-3 w-5 shrink-0 overflow-hidden rounded-[3px] border border-border">
                      {preset.hexColors.map((hex) => (
                        <span
                          key={hex}
                          className="block h-full flex-1"
                          style={{ backgroundColor: hex }}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="palette-custom"
                aria-pressed={params.paletteId === 'custom'}
                onClick={() => setPalette('custom')}
                className={cn(
                  'dithering-lab-btn inline-flex min-h-[38px] touch-manipulation items-center gap-2 rounded-md border px-2 text-[0.8125rem] font-medium sm:h-8 sm:min-h-0',
                  params.paletteId === 'custom'
                    ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-border bg-background text-foreground hover:bg-muted',
                )}
              >
                <span className="inline-flex h-3 w-5 shrink-0 overflow-hidden rounded-[3px] border border-border">
                  <span
                    className="block h-full flex-1"
                    style={{ backgroundColor: params.customForeground }}
                    aria-hidden="true"
                  />
                  <span
                    className="block h-full flex-1"
                    style={{ backgroundColor: params.customBackground }}
                    aria-hidden="true"
                  />
                </span>
                <span className="truncate">{copy.custom}</span>
              </button>
            </div>

            {/* Custom 2-color pickers */}
            {params.paletteId === 'custom' && (
              <div className="mt-2 grid grid-cols-2 gap-1.5" data-testid="custom-color-controls">
                <label className="flex min-h-[40px] cursor-pointer touch-manipulation items-center justify-between gap-1.5 rounded-md border border-border bg-background px-2.5 text-[0.8125rem] sm:h-8 sm:min-h-0 sm:px-2">
                  <span className="text-muted-foreground">{copy.foreground}</span>
                  <input
                    type="color"
                    data-testid="custom-fg-input"
                    value={params.customForeground}
                    onChange={(e) => setParams((prev) => ({ ...prev, customForeground: e.target.value }))}
                    className="size-6 cursor-pointer border-0 bg-transparent p-0 sm:size-5"
                  />
                </label>
                <label className="flex min-h-[40px] cursor-pointer touch-manipulation items-center justify-between gap-1.5 rounded-md border border-border bg-background px-2.5 text-[0.8125rem] sm:h-8 sm:min-h-0 sm:px-2">
                  <span className="text-muted-foreground">{copy.background}</span>
                  <input
                    type="color"
                    data-testid="custom-bg-input"
                    value={params.customBackground}
                    onChange={(e) => setParams((prev) => ({ ...prev, customBackground: e.target.value }))}
                    className="size-6 cursor-pointer border-0 bg-transparent p-0 sm:size-5"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 3. Adjustments */}
          <div className="p-3">
            <div className="mb-2 text-[0.8125rem] font-semibold text-foreground">
              {copy.adjustments}
            </div>

            <div className="flex flex-col gap-2.5">
              {/* Pixel Scale */}
              <div>
                <div className="mb-0.5 flex items-center justify-between text-[0.8125rem]">
                  <label htmlFor={`${controlId}-cell`} className="text-muted-foreground">
                    {copy.cellSize}
                  </label>
                  <span className="font-mono tabular-nums text-foreground">
                    {`${params.cellSize}px`}
                  </span>
                </div>
                <input
                  id={`${controlId}-cell`}
                  data-testid="slider-cell-size"
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={params.cellSize}
                  onChange={(e) => setParams((prev) => ({ ...prev, cellSize: Number(e.target.value) }))}
                  className="dithering-lab-range"
                  style={{ '--range-progress': `${((params.cellSize - 1) / 7) * 100}%` } as CSSProperties}
                />
              </div>

              {/* Contrast */}
              <div>
                <div className="mb-0.5 flex items-center justify-between text-[0.8125rem]">
                  <label htmlFor={`${controlId}-contrast`} className="text-muted-foreground">
                    {copy.contrast}
                  </label>
                  <span className="font-mono tabular-nums text-foreground">
                    {params.contrast > 0 ? `+${params.contrast}` : `${params.contrast}`}
                  </span>
                </div>
                <input
                  id={`${controlId}-contrast`}
                  data-testid="slider-contrast"
                  type="range"
                  min={-100}
                  max={100}
                  step={1}
                  value={params.contrast}
                  onChange={(e) => setParams((prev) => ({ ...prev, contrast: Number(e.target.value) }))}
                  className="dithering-lab-range"
                  style={{ '--range-progress': `${((params.contrast + 100) / 200) * 100}%` } as CSSProperties}
                />
              </div>

              {/* Brightness */}
              <div>
                <div className="mb-0.5 flex items-center justify-between text-[0.8125rem]">
                  <label htmlFor={`${controlId}-brightness`} className="text-muted-foreground">
                    {copy.brightness}
                  </label>
                  <span className="font-mono tabular-nums text-foreground">
                    {params.brightness > 0 ? `+${params.brightness}` : `${params.brightness}`}
                  </span>
                </div>
                <input
                  id={`${controlId}-brightness`}
                  data-testid="slider-brightness"
                  type="range"
                  min={-100}
                  max={100}
                  step={1}
                  value={params.brightness}
                  onChange={(e) => setParams((prev) => ({ ...prev, brightness: Number(e.target.value) }))}
                  className="dithering-lab-range"
                  style={{ '--range-progress': `${((params.brightness + 100) / 200) * 100}%` } as CSSProperties}
                />
              </div>

              {/* Threshold */}
              <div>
                <div className="mb-0.5 flex items-center justify-between text-[0.8125rem]">
                  <label htmlFor={`${controlId}-threshold`} className="text-muted-foreground">
                    {copy.threshold}
                  </label>
                  <span className="font-mono tabular-nums text-foreground">
                    {params.threshold > 0 ? `+${params.threshold}` : `${params.threshold}`}
                  </span>
                </div>
                <input
                  id={`${controlId}-threshold`}
                  data-testid="slider-threshold"
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  value={params.threshold}
                  onChange={(e) => setParams((prev) => ({ ...prev, threshold: Number(e.target.value) }))}
                  className="dithering-lab-range"
                  style={{ '--range-progress': `${((params.threshold + 50) / 100) * 100}%` } as CSSProperties}
                />
              </div>

              {/* Invert + Reset */}
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  data-testid="invert-btn"
                  aria-pressed={params.invert}
                  onClick={() => setParams((prev) => ({ ...prev, invert: !prev.invert }))}
                  className={cn(
                    'dithering-lab-btn inline-flex min-h-[40px] touch-manipulation items-center justify-center gap-1.5 rounded-md border px-2 text-[0.8125rem] font-medium sm:h-8 sm:min-h-0',
                    params.invert
                      ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-border bg-background text-foreground hover:bg-muted',
                  )}
                >
                  <Contrast className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{copy.invert}</span>
                </button>
                <button
                  type="button"
                  data-testid="reset-btn"
                  onClick={handleResetAdjustments}
                  className="dithering-lab-btn inline-flex min-h-[40px] touch-manipulation items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2 text-[0.8125rem] font-medium text-foreground hover:bg-muted sm:h-8 sm:min-h-0"
                >
                  <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{copy.reset}</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

export default DitheringLab;
