import type { PointerEvent as ReactPointerEvent } from 'react';
import type { LabLocale } from './i18n';
import type { LabAssetId, LabViewMode, LoadedLabAssets, NormalLabState } from './scene';
import type { LabWeatherMode } from './weather';
import { CloudRain, Pause, Play, RotateCcw, Snowflake, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { PIXEL_NORMAL_LAB_COPY } from './i18n';
import {
  LAB_FRAME_COUNT,
  LAB_HORIZON_Y,
  loadNormalLabAssets,
  renderNormalLabFrame,
  STAGE_H,
  STAGE_W,
} from './scene';
import { LabWeatherLayer } from './weather';
import { PixelLightingRenderer } from './webglLighting';
import './pixel-normal-lab.css';

interface PixelNormalLabProps {
  locale?: LabLocale;
}

interface LabSettings {
  asset: LabAssetId;
  viewMode: LabViewMode;
  weather: LabWeatherMode;
  playing: boolean;
  frame: number;
  cursorLightEnabled: boolean;
  orbitLightsEnabled: boolean;
  normalStrength: number;
  lightHeight: number;
  specularStrength: number;
  ditherSteps: number;
}

const DEFAULT_SETTINGS: LabSettings = {
  asset: 'diorama',
  viewMode: 'normal-lit',
  weather: 'rain',
  playing: true,
  frame: 0,
  cursorLightEnabled: true,
  orbitLightsEnabled: true,
  normalStrength: 1.35,
  lightHeight: 0.28,
  specularStrength: 0.55,
  ditherSteps: 6,
};

export function PixelNormalLab({ locale = 'ko' }: PixelNormalLabProps) {
  const controlId = useId();
  const copy = PIXEL_NORMAL_LAB_COPY[locale];

  const [settings, setSettings] = useState<LabSettings>(DEFAULT_SETTINGS);
  const [rendererKind, setRendererKind] = useState<'WebGL2' | 'Canvas 2D'>('WebGL2');
  const [fps, setFps] = useState<number>(60);
  const [activeFrame, setActiveFrame] = useState<number>(0);
  const [lightCoords, setLightCoords] = useState<{ x: number; y: number }>({ x: 108, y: 96 });
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef<LabSettings>(settings);
  settingsRef.current = settings;

  const runtimeRef = useRef<{
    frameFloat: number;
    cursorX: number;
    cursorY: number;
    cursorActive: boolean;
    time: number;
    reducedMotion: boolean;
    assets: LoadedLabAssets | null;
    weather: LabWeatherLayer | null;
  }>({
    frameFloat: 0,
    cursorX: 108,
    cursorY: 96,
    cursorActive: false,
    time: 0,
    reducedMotion: false,
    assets: null,
    weather: null,
  });

  useEffect(() => {
    runtimeRef.current.weather?.setMode(settings.weather);
  }, [settings.weather]);

  useEffect(() => {
    if (!settings.playing) {
      runtimeRef.current.frameFloat = settings.frame;
    }
  }, [settings.frame, settings.playing]);

  useEffect(() => {
    const displayCanvas = displayCanvasRef.current;
    if (!displayCanvas)
      return;

    let cancelled = false;
    const mql = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    runtimeRef.current.reducedMotion = mql?.matches ?? false;
    const onMotionChange = (event: MediaQueryListEvent) => {
      runtimeRef.current.reducedMotion = event.matches;
    };
    mql?.addEventListener('change', onMotionChange);

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = STAGE_W;
    albedoCanvas.height = STAGE_H;
    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = STAGE_W;
    normalCanvas.height = STAGE_H;
    const emissionCanvas = document.createElement('canvas');
    emissionCanvas.width = STAGE_W;
    emissionCanvas.height = STAGE_H;

    const albedoCtx = albedoCanvas.getContext('2d');
    const normalCtx = normalCanvas.getContext('2d');
    const emissionCtx = emissionCanvas.getContext('2d');
    if (!albedoCtx || !normalCtx || !emissionCtx) {
      setLoadState('error');
      return () => {
        mql?.removeEventListener('change', onMotionChange);
      };
    }

    const weatherLayer = new LabWeatherLayer(STAGE_W, LAB_HORIZON_Y, settingsRef.current.weather);
    runtimeRef.current.weather = weatherLayer;

    const renderer = new PixelLightingRenderer(
      displayCanvas,
      runtimeRef.current.reducedMotion ? 'medium' : 'high',
    );
    setRendererKind(renderer.isWebGLAvailable() ? 'WebGL2' : 'Canvas 2D');

    loadNormalLabAssets()
      .then((assets) => {
        if (cancelled)
          return;
        runtimeRef.current.assets = assets;
        setLoadState('ready');
      })
      .catch(() => {
        if (cancelled)
          return;
        setLoadState('error');
      });

    let rafId = 0;
    let lastTime = performance.now();
    let fpsCounter = 0;
    let fpsClock = lastTime;
    let lastReportedFrame = -1;

    const tick = (now: number) => {
      if (cancelled)
        return;
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;

      const cur = settingsRef.current;
      const rt = runtimeRef.current;
      renderer.setQuality(rt.reducedMotion ? 'medium' : 'high');

      rt.time += rt.reducedMotion ? 0 : dt;
      if (cur.playing && !rt.reducedMotion) {
        rt.frameFloat = (rt.frameFloat + dt * 3.6) % LAB_FRAME_COUNT;
      }

      const shownFrame = Math.floor(rt.frameFloat) % LAB_FRAME_COUNT;
      if (shownFrame !== lastReportedFrame) {
        lastReportedFrame = shownFrame;
        setActiveFrame(shownFrame);
      }

      weatherLayer.update(dt, rt.reducedMotion);

      const labState: NormalLabState = {
        asset: cur.asset,
        viewMode: cur.viewMode,
        weather: cur.weather,
        playing: cur.playing,
        frameFloat: rt.frameFloat,
        cursorX: rt.cursorX,
        cursorY: rt.cursorY,
        cursorActive: rt.cursorActive,
        cursorLightEnabled: cur.cursorLightEnabled,
        orbitLightsEnabled: cur.orbitLightsEnabled,
        normalStrength: cur.normalStrength,
        specularStrength: cur.specularStrength,
        lightHeight: cur.lightHeight,
        ditherSteps: cur.ditherSteps,
        time: rt.time,
        reducedMotion: rt.reducedMotion,
      };

      const scene = renderNormalLabFrame(
        albedoCtx,
        normalCtx,
        emissionCtx,
        rt.assets,
        weatherLayer,
        labState,
      );

      renderer.render(albedoCanvas, scene, rt.time);

      fpsCounter += 1;
      if (now - fpsClock >= 500) {
        const measured = Math.round((fpsCounter * 1000) / Math.max(now - fpsClock, 1));
        setFps(measured);
        fpsCounter = 0;
        fpsClock = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      mql?.removeEventListener('change', onMotionChange);
      renderer.dispose();
    };
  }, []);

  const updatePointerLight = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas)
      return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    const x = Math.max(0, Math.min(STAGE_W, ((event.clientX - rect.left) / rect.width) * STAGE_W));
    const y = Math.max(0, Math.min(STAGE_H, ((event.clientY - rect.top) / rect.height) * STAGE_H));
    runtimeRef.current.cursorX = x;
    runtimeRef.current.cursorY = y;
    runtimeRef.current.cursorActive = true;
    setLightCoords({ x: Math.round(x), y: Math.round(y) });
  }, []);

  const handleReset = useCallback(() => {
    runtimeRef.current.frameFloat = 0;
    runtimeRef.current.cursorX = 108;
    runtimeRef.current.cursorY = 96;
    runtimeRef.current.cursorActive = false;
    setLightCoords({ x: 108, y: 96 });
    setActiveFrame(0);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const activeLightCount = (settings.orbitLightsEnabled ? 2 : 1) + (settings.cursorLightEnabled ? 1 : 0);
  const angleDeg = ((activeFrame * 360) / LAB_FRAME_COUNT).toFixed(1).replace(/\.0$/, '');

  const assetButtons: ReadonlyArray<{ id: LabAssetId; label: string }> = [
    { id: 'diorama', label: copy.assetDiorama },
    { id: 'bottle', label: copy.assetBottle },
    { id: 'cocktail', label: copy.assetCocktail },
    { id: 'trio', label: copy.assetTrio },
  ];

  const viewModeButtons: ReadonlyArray<{ id: LabViewMode; label: string }> = [
    { id: 'normal-lit', label: copy.modeNormalLit },
    { id: 'flat-2d', label: copy.modeFlat2d },
    { id: 'normal', label: copy.modeNormal },
    { id: 'emission', label: copy.modeEmission },
    { id: 'albedo', label: copy.modeAlbedo },
  ];

  const weatherButtons: ReadonlyArray<{ id: LabWeatherMode; label: string }> = [
    { id: 'clear', label: copy.weatherClear },
    { id: 'rain', label: copy.weatherRain },
    { id: 'snow', label: copy.weatherSnow },
  ];

  return (
    <section className="pixel-normal-lab my-6 w-full text-foreground" data-pixel-normal-lab>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-medium text-foreground">
            <span>{copy.rendererLabel}</span>
            <strong className="font-mono text-sky-600 dark:text-sky-400" data-renderer-kind>{rendererKind}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-mono">
            <span>{copy.fpsLabel}</span>
            <strong className="text-foreground">{fps}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-mono">
            <span>{copy.lightsLabel}</span>
            <strong className="text-foreground">{activeLightCount}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="pixel-normal-lab-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{copy.resetLabel}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0 rounded-xl border border-border bg-card p-3 shadow-xs">
          <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#050814]">
            <canvas
              ref={displayCanvasRef}
              width={STAGE_W}
              height={STAGE_H}
              aria-label={copy.stageAriaLabel}
              className="pixel-normal-lab-canvas"
              data-pixel-normal-canvas
              onPointerMove={updatePointerLight}
              onPointerDown={updatePointerLight}
            />
            {loadState !== 'ready' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70 px-4 text-center text-xs text-slate-200">
                {loadState === 'loading' ? copy.loadingLabel : copy.loadErrorLabel}
              </div>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p className="m-0">{copy.stageHint}</p>
            <span className="font-mono text-[11px] tabular-nums">
              {`(${lightCoords.x}, ${lightCoords.y}) · ${angleDeg}° · F${activeFrame}`}
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <div className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {copy.sectionAsset}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {assetButtons.map((item) => {
                const active = settings.asset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSettings((prev) => ({ ...prev, asset: item.id }))}
                    className={cn(
                      'pixel-normal-lab-btn rounded-lg border px-2.5 py-2 text-xs font-medium text-center',
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-200'
                        : 'border-border bg-background text-foreground hover:bg-accent',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <div className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {copy.sectionViewMode}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {viewModeButtons.map((item, idx) => {
                const active = settings.viewMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    data-view-mode={item.id}
                    onClick={() => setSettings((prev) => ({ ...prev, viewMode: item.id }))}
                    className={cn(
                      'pixel-normal-lab-btn rounded-lg border px-2.5 py-2 text-xs font-medium text-center',
                      idx === viewModeButtons.length - 1 && 'col-span-2',
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-200'
                        : 'border-border bg-background text-foreground hover:bg-accent',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <div className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {copy.sectionTurntable}
            </div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({
                    ...prev,
                    playing: !prev.playing,
                    frame: Math.floor(runtimeRef.current.frameFloat) % LAB_FRAME_COUNT,
                  }))}
                className="pixel-normal-lab-btn inline-flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-500/20 dark:text-sky-200"
              >
                {settings.playing
                  ? <Pause className="size-3.5" aria-hidden="true" />
                  : <Play className="size-3.5" aria-hidden="true" />}
                <span>{settings.playing ? copy.pauseRotation : copy.playRotation}</span>
              </button>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {`${copy.frameLabel} ${angleDeg}°`}
              </span>
            </div>

            <input
              id={`${controlId}-frame`}
              type="range"
              min={0}
              max={LAB_FRAME_COUNT - 1}
              step={1}
              value={activeFrame}
              aria-label={copy.frameLabel}
              className="pixel-normal-lab-range mb-2.5"
              onChange={(event) => {
                const nextFrame = Number(event.target.value);
                runtimeRef.current.frameFloat = nextFrame;
                setActiveFrame(nextFrame);
                setSettings((prev) => ({ ...prev, playing: false, frame: nextFrame }));
              }}
            />

            <div className="mb-3 flex flex-col gap-1.5 text-xs">
              <label className="flex items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  checked={settings.cursorLightEnabled}
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, cursorLightEnabled: event.target.checked }))}
                  className="size-4 accent-sky-500"
                />
                <span>{copy.cursorLight}</span>
              </label>
              <label className="flex items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  checked={settings.orbitLightsEnabled}
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, orbitLightsEnabled: event.target.checked }))}
                  className="size-4 accent-sky-500"
                />
                <span>{copy.orbitLights}</span>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {weatherButtons.map((item) => {
                const active = settings.weather === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSettings((prev) => ({ ...prev, weather: item.id }))}
                    className={cn(
                      'pixel-normal-lab-btn inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium',
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-200'
                        : 'border-border bg-background text-foreground hover:bg-accent',
                    )}
                  >
                    {item.id === 'clear' && <Sparkles className="size-3" aria-hidden="true" />}
                    {item.id === 'rain' && <CloudRain className="size-3" aria-hidden="true" />}
                    {item.id === 'snow' && <Snowflake className="size-3" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <div className="mb-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {copy.sectionTuning}
            </div>
            <div className="flex flex-col gap-2.5 text-xs">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor={`${controlId}-normal`}>{copy.normalStrength}</label>
                  <span className="font-mono text-muted-foreground tabular-nums">{settings.normalStrength.toFixed(2)}</span>
                </div>
                <input
                  id={`${controlId}-normal`}
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={settings.normalStrength}
                  className="pixel-normal-lab-range"
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, normalStrength: Number(event.target.value) }))}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor={`${controlId}-height`}>{copy.lightHeight}</label>
                  <span className="font-mono text-muted-foreground tabular-nums">{settings.lightHeight.toFixed(2)}</span>
                </div>
                <input
                  id={`${controlId}-height`}
                  type="range"
                  min={0.06}
                  max={0.9}
                  step={0.02}
                  value={settings.lightHeight}
                  className="pixel-normal-lab-range"
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, lightHeight: Number(event.target.value) }))}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor={`${controlId}-spec`}>{copy.specularStrength}</label>
                  <span className="font-mono text-muted-foreground tabular-nums">{settings.specularStrength.toFixed(2)}</span>
                </div>
                <input
                  id={`${controlId}-spec`}
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={settings.specularStrength}
                  className="pixel-normal-lab-range"
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, specularStrength: Number(event.target.value) }))}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor={`${controlId}-steps`}>{copy.ditherSteps}</label>
                  <span className="font-mono text-muted-foreground tabular-nums">{settings.ditherSteps}</span>
                </div>
                <input
                  id={`${controlId}-steps`}
                  type="range"
                  min={2}
                  max={12}
                  step={1}
                  value={settings.ditherSteps}
                  className="pixel-normal-lab-range"
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, ditherSteps: Number(event.target.value) }))}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default PixelNormalLab;
