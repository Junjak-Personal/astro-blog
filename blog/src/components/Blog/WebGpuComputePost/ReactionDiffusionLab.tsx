import type { PointerEvent as ReactPointerEvent } from 'react';
import type { GrayScottColormap, GrayScottPresetId } from './grayScott';
import type { ComputeBackend, LabLocale } from './types';
import { Pause, Play, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  createGrayScottBuffer,
  DEFAULT_GRAY_SCOTT_DIFFUSION,
  GRAY_SCOTT_PRESETS,
  paintGrayScott,
  renderGrayScottToRgba,
  seedGrayScott,
  stepGrayScott,
  WGSL_GRAY_SCOTT_COMPUTE,
  WGSL_GRAY_SCOTT_RENDER,
} from './grayScott';
import {
  isMobileOrCoarseDevice,
  safeReleasePointerCapture,
  safeSetPointerCapture,
  useLabVisibility,
  useReducedMotion,
} from './hooks';
import { WEBGPU_LABS_COPY } from './i18n';
import { ControlGrid, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import { acquireWebGPU, configureWebGPUCanvas, createStorageBuffer, probeWebGPU } from './webgpu';

interface ReactionDiffusionLabProps {
  locale: LabLocale;
}

const COLORMAP_INDEX: Record<GrayScottColormap, number> = {
  ink: 0,
  thermal: 1,
  bio: 2,
};

export function ReactionDiffusionLab({ locale }: ReactionDiffusionLabProps) {
  const copy = WEBGPU_LABS_COPY[locale];
  const rdCopy = copy.rd;
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { hasEntered, isActive } = useLabVisibility(containerRef);
  const fieldId = useId();

  const [preset, setPreset] = useState<GrayScottPresetId>('coral');
  const [colormap, setColormap] = useState<GrayScottColormap>('bio');
  const [feed, setFeed] = useState(GRAY_SCOTT_PRESETS.coral.feed);
  const [kill, setKill] = useState(GRAY_SCOTT_PRESETS.coral.kill);
  const [playing, setPlaying] = useState(true);
  const [reseedNonce, setReseedNonce] = useState(0);

  const [webgpuSupported, setWebgpuSupported] = useState(false);
  const [backend, setBackend] = useState<ComputeBackend>('cpu');
  const [metricText, setMetricText] = useState('');

  const paramsRef = useRef({
    feed,
    kill,
    colormap,
    playing,
    brushActive: false,
    brushX: 0.5,
    brushY: 0.5,
  });

  useEffect(() => {
    paramsRef.current.feed = feed;
    paramsRef.current.kill = kill;
    paramsRef.current.colormap = colormap;
    paramsRef.current.playing = playing;
  }, [feed, kill, colormap, playing]);

  const isActiveRef = useRef(isActive);
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    isActiveRef.current = isActive;
    reducedMotionRef.current = reducedMotion;
  }, [isActive, reducedMotion]);

  useEffect(() => {
    if (!hasEntered)
      return;
    let cancelled = false;
    void probeWebGPU().then((res) => {
      if (cancelled)
        return;
      setWebgpuSupported(res.supported);
      if (res.supported)
        setBackend('webgpu');
    });
    return () => {
      cancelled = true;
    };
  }, [hasEntered]);

  // Simulation engine lifecycle (WebGPU compute ping-pong OR Float32Array CPU fallback)
  useEffect(() => {
    if (!hasEntered)
      return;
    const canvas = canvasRef.current;
    if (!canvas)
      return;

    const mobile = isMobileOrCoarseDevice();
    const gridW = backend === 'webgpu' ? (mobile ? 160 : 192) : (mobile ? 112 : 128);
    const gridH = backend === 'webgpu' ? (mobile ? 112 : 128) : (mobile ? 80 : 96);

    // Pre-warm initial state so frame 0 already renders an unmistakable Turing pattern
    let stateA = createGrayScottBuffer(gridW, gridH);
    let stateB = createGrayScottBuffer(gridW, gridH);
    seedGrayScott(stateA, gridW, gridH, 1337 + reseedNonce * 31);
    const initParams = {
      ...DEFAULT_GRAY_SCOTT_DIFFUSION,
      feed: paramsRef.current.feed,
      kill: paramsRef.current.kill,
    };
    const warmupSteps = mobile ? 340 : 460;
    for (let s = 0; s < warmupSteps; s++) {
      stepGrayScott(stateA, stateB, gridW, gridH, initParams);
      const tmp = stateA;
      stateA = stateB;
      stateB = tmp;
    }

    let cancelled = false;
    let rafId = 0;
    let gpuDevice: GPUDevice | null = null;
    const gpuBuffers: GPUBuffer[] = [];

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    resizeCanvas();

    const startCpuLoop = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx)
        return;

      const offscreen = document.createElement('canvas');
      offscreen.width = gridW;
      offscreen.height = gridH;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx)
        return;
      const imageData = offCtx.createImageData(gridW, gridH);

      const drawFrame = () => {
        resizeCanvas();
        renderGrayScottToRgba(stateA, imageData.data, paramsRef.current.colormap);
        offCtx.putImageData(imageData, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
      };

      drawFrame();

      let lastMetricTime = performance.now();
      let frameCount = 0;
      let accumMs = 0;

      const tick = (now: number) => {
        if (cancelled)
          return;
        rafId = window.requestAnimationFrame(tick);

        if (!isActiveRef.current)
          return;

        const p = paramsRef.current;
        if (p.brushActive) {
          paintGrayScott(stateA, gridW, gridH, p.brushX, p.brushY, 4);
        }

        const shouldStep = p.playing && !reducedMotionRef.current;
        if (shouldStep || p.brushActive) {
          const t0 = performance.now();
          const substeps = shouldStep ? (mobile ? 3 : 5) : 1;
          const stepParams = {
            ...DEFAULT_GRAY_SCOTT_DIFFUSION,
            feed: p.feed,
            kill: p.kill,
          };
          for (let s = 0; s < substeps; s++) {
            stepGrayScott(stateA, stateB, gridW, gridH, stepParams);
            const tmp = stateA;
            stateA = stateB;
            stateB = tmp;
          }
          drawFrame();
          accumMs += performance.now() - t0;
          frameCount += 1;

          if (now - lastMetricTime >= 400 && frameCount > 0) {
            const avgMs = accumMs / frameCount;
            const fps = Math.round((frameCount * 1000) / Math.max(1, now - lastMetricTime));
            setMetricText(`${avgMs.toFixed(1)} ${copy.common.msUnit} · ${fps} ${copy.common.fpsUnit}`);
            lastMetricTime = now;
            frameCount = 0;
            accumMs = 0;
          }
        }
        else {
          drawFrame();
        }
      };

      rafId = window.requestAnimationFrame(tick);
    };

    const startWebGpuLoop = async () => {
      const acquired = await acquireWebGPU();
      if (!acquired || cancelled) {
        if (!cancelled) {
          setWebgpuSupported(false);
          setBackend('cpu');
        }
        return;
      }

      const { device, format } = acquired;
      gpuDevice = device;
      const gpuCtx = configureWebGPUCanvas(canvas, device, format);
      if (!gpuCtx) {
        device.destroy();
        gpuDevice = null;
        if (!cancelled)
          setBackend('cpu');
        return;
      }

      void device.lost.then(() => {
        if (!cancelled)
          setBackend('cpu');
      });

      const bufA = createStorageBuffer(device, stateA);
      const bufB = createStorageBuffer(device, stateB);
      const uniformBuf = device.createBuffer({
        size: 48,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      gpuBuffers.push(bufA, bufB, uniformBuf);

      const computeModule = device.createShaderModule({ code: WGSL_GRAY_SCOTT_COMPUTE });
      const renderModule = device.createShaderModule({ code: WGSL_GRAY_SCOTT_RENDER });

      const computePipeline = device.createComputePipeline({
        layout: 'auto',
        compute: { module: computeModule, entryPoint: 'main' },
      });

      const renderPipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: renderModule, entryPoint: 'vsMain' },
        fragment: { module: renderModule, entryPoint: 'fsMain', targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      });

      const computeBG = [
        device.createBindGroup({
          layout: computePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: bufA } },
            { binding: 2, resource: { buffer: bufB } },
          ],
        }),
        device.createBindGroup({
          layout: computePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: bufB } },
            { binding: 2, resource: { buffer: bufA } },
          ],
        }),
      ];

      const renderBG = [
        device.createBindGroup({
          layout: renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: bufA } },
          ],
        }),
        device.createBindGroup({
          layout: renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: bufB } },
          ],
        }),
      ];

      const uniformBytes = new ArrayBuffer(48);
      const u32 = new Uint32Array(uniformBytes);
      const f32 = new Float32Array(uniformBytes);
      const wgX = Math.ceil(gridW / 8);
      const wgY = Math.ceil(gridH / 8);
      let ping = 0;

      let lastMetricTime = performance.now();
      let frameCount = 0;
      let accumMs = 0;

      const encodeAndSubmit = (substeps: number) => {
        resizeCanvas();
        const p = paramsRef.current;
        u32[0] = gridW;
        u32[1] = gridH;
        f32[2] = p.feed;
        f32[3] = p.kill;
        f32[4] = DEFAULT_GRAY_SCOTT_DIFFUSION.du;
        f32[5] = DEFAULT_GRAY_SCOTT_DIFFUSION.dv;
        f32[6] = DEFAULT_GRAY_SCOTT_DIFFUSION.dt;
        f32[7] = p.brushActive ? 1.0 : 0.0;
        f32[8] = p.brushX;
        f32[9] = p.brushY;
        f32[10] = 5.5;
        u32[11] = COLORMAP_INDEX[p.colormap];
        device.queue.writeBuffer(uniformBuf, 0, uniformBytes);

        const encoder = device.createCommandEncoder();
        for (let s = 0; s < substeps; s++) {
          const pass = encoder.beginComputePass();
          pass.setPipeline(computePipeline);
          pass.setBindGroup(0, computeBG[ping]);
          pass.dispatchWorkgroups(wgX, wgY);
          pass.end();
          ping = 1 - ping;
        }

        const rPass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: gpuCtx.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: { r: 0.04, g: 0.05, b: 0.07, a: 1 },
            },
          ],
        });
        rPass.setPipeline(renderPipeline);
        rPass.setBindGroup(0, renderBG[ping]);
        rPass.draw(3);
        rPass.end();

        device.queue.submit([encoder.finish()]);
      };

      encodeAndSubmit(0);

      const tick = (now: number) => {
        if (cancelled)
          return;
        rafId = window.requestAnimationFrame(tick);
        if (!isActiveRef.current)
          return;

        const p = paramsRef.current;
        const shouldStep = p.playing && !reducedMotionRef.current;
        const substeps = shouldStep ? (mobile ? 6 : 10) : (p.brushActive ? 2 : 0);

        const t0 = performance.now();
        encodeAndSubmit(substeps);
        accumMs += performance.now() - t0;
        frameCount += 1;

        if (now - lastMetricTime >= 400 && frameCount > 0) {
          const avgMs = accumMs / frameCount;
          const fps = Math.round((frameCount * 1000) / Math.max(1, now - lastMetricTime));
          setMetricText(`${avgMs.toFixed(2)} ${copy.common.msUnit} · ${fps} ${copy.common.fpsUnit}`);
          lastMetricTime = now;
          frameCount = 0;
          accumMs = 0;
        }
      };

      rafId = window.requestAnimationFrame(tick);
    };

    if (backend === 'webgpu') {
      void startWebGpuLoop();
    }
    else {
      startCpuLoop();
    }

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      for (const b of gpuBuffers) b.destroy();
      gpuDevice?.destroy();
    };
  }, [hasEntered, backend, reseedNonce, copy.common.fpsUnit, copy.common.msUnit]);

  const updatePointer = useCallback((event: ReactPointerEvent<HTMLCanvasElement>, active: boolean) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    paramsRef.current.brushX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    paramsRef.current.brushY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    paramsRef.current.brushActive = active;
  }, []);

  const handlePresetChange = useCallback((next: GrayScottPresetId) => {
    setPreset(next);
    setFeed(GRAY_SCOTT_PRESETS[next].feed);
    setKill(GRAY_SCOTT_PRESETS[next].kill);
    setReseedNonce((n) => n + 1);
  }, []);

  const handleReset = useCallback(() => {
    setPreset('coral');
    setColormap('bio');
    setFeed(GRAY_SCOTT_PRESETS.coral.feed);
    setKill(GRAY_SCOTT_PRESETS.coral.kill);
    setPlaying(true);
    setReseedNonce((n) => n + 1);
  }, []);

  return (
    <div ref={containerRef}>
      <LabFrame
        locale={locale}
        badge={rdCopy.badge}
        title={rdCopy.title}
        hint={rdCopy.hint}
        testId="webgpu-lab-rd"
        reducedMotion={reducedMotion}
        backend={backend}
        webgpuSupported={webgpuSupported}
        onToggleBackend={() => setBackend((b) => (b === 'webgpu' ? 'cpu' : 'webgpu'))}
        metricText={metricText}
        wgslCode={WGSL_GRAY_SCOTT_COMPUTE}
        wgslLabel="gray_scott_compute.wgsl"
        onReset={handleReset}
        stageClassName="h-[240px] sm:h-[310px]"
        stage={(
          <canvas
            key={backend}
            ref={canvasRef}
            data-testid="webgpu-lab-rd-canvas"
            aria-label={rdCopy.canvasLabel}
            role="img"
            className="wgpu-lab-canvas cursor-crosshair"
            onPointerDown={(e) => {
              safeSetPointerCapture(e.currentTarget, e.pointerId);
              updatePointer(e, true);
            }}
            onPointerMove={(e) => {
              if (paramsRef.current.brushActive)
                updatePointer(e, true);
            }}
            onPointerUp={(e) => {
              safeReleasePointerCapture(e.currentTarget, e.pointerId);
              paramsRef.current.brushActive = false;
            }}
            onPointerCancel={(e) => {
              safeReleasePointerCapture(e.currentTarget, e.pointerId);
              paramsRef.current.brushActive = false;
            }}
          />
        )}
        controls={(
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                data-testid="webgpu-rd-play"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-emerald-600 bg-emerald-600 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-700 sm:h-7"
              >
                {playing
                  ? <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{playing ? copy.common.pause : copy.common.play}</span>
              </button>
              <button
                type="button"
                onClick={() => setReseedNonce((n) => n + 1)}
                data-testid="webgpu-rd-seed"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{rdCopy.seedBurst}</span>
              </button>
              <LabSegmented<GrayScottPresetId>
                label={rdCopy.preset}
                value={preset}
                onChange={handlePresetChange}
                testIdPrefix="webgpu-rd-preset"
                options={[
                  { value: 'coral', label: rdCopy.presets.coral },
                  { value: 'mitosis', label: rdCopy.presets.mitosis },
                  { value: 'labyrinth', label: rdCopy.presets.labyrinth },
                  { value: 'spots', label: rdCopy.presets.spots },
                ]}
              />
              <LabSegmented<GrayScottColormap>
                label={rdCopy.colormap}
                value={colormap}
                onChange={setColormap}
                testIdPrefix="webgpu-rd-cmap"
                options={[
                  { value: 'ink', label: rdCopy.colormaps.ink },
                  { value: 'thermal', label: rdCopy.colormaps.thermal },
                  { value: 'bio', label: rdCopy.colormaps.bio },
                ]}
              />
            </div>
            <ControlGrid>
              <LabSlider
                id={`${fieldId}-feed`}
                label={rdCopy.feedRate}
                value={feed}
                min={0.015}
                max={0.075}
                step={0.0005}
                displayValue={feed.toFixed(4)}
                testId="webgpu-rd-feed"
                onChange={setFeed}
              />
              <LabSlider
                id={`${fieldId}-kill`}
                label={rdCopy.killRate}
                value={kill}
                min={0.045}
                max={0.070}
                step={0.0005}
                displayValue={kill.toFixed(4)}
                testId="webgpu-rd-kill"
                onChange={setKill}
              />
            </ControlGrid>
          </div>
        )}
      />
    </div>
  );
}
