import type { PointerEvent as ReactPointerEvent } from 'react';
import type { BoidsPointerMode } from './boids';
import type { ComputeBackend, LabLocale } from './types';
import { Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  DEFAULT_BOIDS_PARAMS,
  initBoids,
  stepBoids,
  WGSL_BOIDS_COMPUTE,
  WGSL_BOIDS_RENDER,
} from './boids';
import {
  isMobileOrCoarseDevice,
  safeReleasePointerCapture,
  safeSetPointerCapture,
  useLabVisibility,
  useMediaQuery,
  useReducedMotion,
} from './hooks';
import { WEBGPU_LABS_COPY } from './i18n';
import { ControlGrid, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import { acquireWebGPU, configureWebGPUCanvas, createStorageBuffer, probeWebGPU } from './webgpu';

interface BoidsComputeLabProps {
  locale: LabLocale;
}

type BoidCountOption = '256' | '512' | '1024';

export function BoidsComputeLab({ locale }: BoidsComputeLabProps) {
  const copy = WEBGPU_LABS_COPY[locale];
  const boidsCopy = copy.boids;
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { hasEntered, isActive } = useLabVisibility(containerRef);
  const fieldId = useId();
  const isDesktopPointer = useMediaQuery('(min-width: 768px) and (pointer: fine)', false);

  const [countOverride, setCountOverride] = useState<BoidCountOption | null>(null);
  const countOption: BoidCountOption = countOverride ?? (isDesktopPointer ? '512' : '256');
  const [pointerMode, setPointerMode] = useState<BoidsPointerMode>('repel');
  const [perception, setPerception] = useState(DEFAULT_BOIDS_PARAMS.perception);
  const [separation, setSeparation] = useState(DEFAULT_BOIDS_PARAMS.separationWeight);
  const [alignment, setAlignment] = useState(DEFAULT_BOIDS_PARAMS.alignmentWeight);
  const [cohesion, setCohesion] = useState(DEFAULT_BOIDS_PARAMS.cohesionWeight);
  const [playing, setPlaying] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);

  const [webgpuSupported, setWebgpuSupported] = useState(false);
  const [backend, setBackend] = useState<ComputeBackend>('cpu');
  const [metricText, setMetricText] = useState('');

  const paramsRef = useRef({
    perception,
    separation,
    alignment,
    cohesion,
    pointerMode,
    playing,
    pointerActive: false,
    pointerX: 0.5,
    pointerY: 0.5,
  });

  useEffect(() => {
    paramsRef.current.perception = perception;
    paramsRef.current.separation = separation;
    paramsRef.current.alignment = alignment;
    paramsRef.current.cohesion = cohesion;
    paramsRef.current.pointerMode = pointerMode;
    paramsRef.current.playing = playing;
  }, [perception, separation, alignment, cohesion, pointerMode, playing]);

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

  const count = Number(countOption);

  useEffect(() => {
    if (!hasEntered)
      return;
    const canvas = canvasRef.current;
    if (!canvas)
      return;

    const mobile = isMobileOrCoarseDevice();
    let bufA = initBoids(count, 2026 + resetNonce * 13);
    let bufB = new Float32Array(bufA.length);

    // Pre-warm 18 steps so flock ribbons are already cohesive on frame 0
    for (let s = 0; s < 18; s++) {
      stepBoids(bufA, bufB, count, {
        ...DEFAULT_BOIDS_PARAMS,
        dt: 0.025,
        perception: paramsRef.current.perception,
        separationWeight: paramsRef.current.separation,
        alignmentWeight: paramsRef.current.alignment,
        cohesionWeight: paramsRef.current.cohesion,
        pointerX: 0.5,
        pointerY: 0.5,
        pointerStrength: 0,
      });
      const tmp = bufA;
      bufA = bufB;
      bufB = tmp;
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
      return dpr;
    };
    resizeCanvas();

    const startCpuLoop = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx)
        return;

      const drawBoids = (clearHard: boolean) => {
        const dpr = resizeCanvas();
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = clearHard ? '#09090b' : 'rgba(9, 9, 11, 0.34)';
        ctx.fillRect(0, 0, w, h);

        const p = paramsRef.current;
        if (p.pointerActive) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(p.pointerX * w, p.pointerY * h, Math.min(w, h) * 0.14, 0, Math.PI * 2);
          ctx.strokeStyle = p.pointerMode === 'repel' ? 'rgba(244, 63, 94, 0.55)' : 'rgba(16, 185, 129, 0.6)';
          ctx.lineWidth = 1.5 * dpr;
          ctx.setLineDash([4 * dpr, 4 * dpr]);
          ctx.stroke();
          ctx.restore();
        }

        const dartLen = (mobile ? 5.2 : 6.2) * dpr;
        const dartHalf = (mobile ? 2.4 : 2.8) * dpr;
        const speedSpan = DEFAULT_BOIDS_PARAMS.maxSpeed - DEFAULT_BOIDS_PARAMS.minSpeed;

        for (let i = 0; i < count; i++) {
          const o = i * 4;
          const x = bufA[o] * w;
          const y = bufA[o + 1] * h;
          const vx = bufA[o + 2];
          const vy = bufA[o + 3];
          const spd = Math.hypot(vx, vy);
          const inv = spd > 1e-6 ? 1 / spd : 1;
          const ux = vx * inv;
          const uy = vy * inv;
          const px = -uy;
          const py = ux;

          const ratio = Math.max(0, Math.min(1, (spd - DEFAULT_BOIDS_PARAMS.minSpeed) / speedSpan));
          const r = Math.round(16 + ratio * 84);
          const g = Math.round(185 + ratio * 45);
          const b = Math.round(129 + ratio * 116);

          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.beginPath();
          ctx.moveTo(x + ux * dartLen, y + uy * dartLen);
          ctx.lineTo(x - ux * dartLen * 0.65 + px * dartHalf, y - uy * dartLen * 0.65 + py * dartHalf);
          ctx.lineTo(x - ux * dartLen * 0.65 - px * dartHalf, y - uy * dartLen * 0.65 - py * dartHalf);
          ctx.closePath();
          ctx.fill();
        }
      };

      drawBoids(true);

      let lastTime = performance.now();
      let lastMetricTime = lastTime;
      let frameCount = 0;
      let accumMs = 0;

      const tick = (now: number) => {
        if (cancelled)
          return;
        rafId = window.requestAnimationFrame(tick);
        const rawDt = Math.min(0.035, Math.max(0.008, (now - lastTime) / 1000));
        lastTime = now;

        if (!isActiveRef.current)
          return;

        const p = paramsRef.current;
        if (!p.playing || reducedMotionRef.current)
          return;

        const t0 = performance.now();
        stepBoids(bufA, bufB, count, {
          ...DEFAULT_BOIDS_PARAMS,
          dt: rawDt,
          perception: p.perception,
          separationWeight: p.separation,
          alignmentWeight: p.alignment,
          cohesionWeight: p.cohesion,
          pointerX: p.pointerX,
          pointerY: p.pointerY,
          pointerStrength: p.pointerActive ? (p.pointerMode === 'repel' ? -1.4 : 1.3) : 0,
        });
        const tmp = bufA;
        bufA = bufB;
        bufB = tmp;
        drawBoids(false);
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

      const boidsA = createStorageBuffer(device, bufA);
      const boidsB = createStorageBuffer(device, bufB);
      const uniformBuf = device.createBuffer({
        size: 48,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      gpuBuffers.push(boidsA, boidsB, uniformBuf);

      const computeModule = device.createShaderModule({ code: WGSL_BOIDS_COMPUTE });
      const renderModule = device.createShaderModule({ code: WGSL_BOIDS_RENDER });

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
            { binding: 1, resource: { buffer: boidsA } },
            { binding: 2, resource: { buffer: boidsB } },
          ],
        }),
        device.createBindGroup({
          layout: computePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: boidsB } },
            { binding: 2, resource: { buffer: boidsA } },
          ],
        }),
      ];

      const renderBG = [
        device.createBindGroup({
          layout: renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: boidsA } },
          ],
        }),
        device.createBindGroup({
          layout: renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: boidsB } },
          ],
        }),
      ];

      const uniformBytes = new ArrayBuffer(48);
      const u32 = new Uint32Array(uniformBytes);
      const f32 = new Float32Array(uniformBytes);
      const workgroups = Math.ceil(count / 64);
      let ping = 0;

      const submitFrame = (dt: number, runCompute: boolean) => {
        resizeCanvas();
        const aspect = canvas.width / Math.max(1, canvas.height);
        const p = paramsRef.current;

        u32[0] = count;
        f32[1] = dt;
        f32[2] = p.perception;
        f32[3] = p.separation;
        f32[4] = p.alignment;
        f32[5] = p.cohesion;
        f32[6] = p.pointerX;
        f32[7] = p.pointerY;
        f32[8] = p.pointerActive ? (p.pointerMode === 'repel' ? -1.4 : 1.3) : 0.0;
        f32[9] = aspect;
        f32[10] = DEFAULT_BOIDS_PARAMS.minSpeed;
        f32[11] = DEFAULT_BOIDS_PARAMS.maxSpeed;
        device.queue.writeBuffer(uniformBuf, 0, uniformBytes);

        const encoder = device.createCommandEncoder();
        if (runCompute) {
          const cPass = encoder.beginComputePass();
          cPass.setPipeline(computePipeline);
          cPass.setBindGroup(0, computeBG[ping]);
          cPass.dispatchWorkgroups(workgroups);
          cPass.end();
          ping = 1 - ping;
        }

        const rPass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: gpuCtx.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: { r: 0.035, g: 0.035, b: 0.043, a: 1 },
            },
          ],
        });
        rPass.setPipeline(renderPipeline);
        rPass.setBindGroup(0, renderBG[ping]);
        rPass.draw(3, count);
        rPass.end();

        device.queue.submit([encoder.finish()]);
      };

      submitFrame(0.016, false);

      let lastTime = performance.now();
      let lastMetricTime = lastTime;
      let frameCount = 0;
      let accumMs = 0;

      const tick = (now: number) => {
        if (cancelled)
          return;
        rafId = window.requestAnimationFrame(tick);
        const dt = Math.min(0.035, Math.max(0.008, (now - lastTime) / 1000));
        lastTime = now;

        if (!isActiveRef.current)
          return;

        const p = paramsRef.current;
        const shouldStep = p.playing && !reducedMotionRef.current;
        const t0 = performance.now();
        submitFrame(dt, shouldStep);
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
  }, [hasEntered, backend, count, resetNonce, copy.common.fpsUnit, copy.common.msUnit]);

  const updatePointer = useCallback((event: ReactPointerEvent<HTMLCanvasElement>, active: boolean) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    paramsRef.current.pointerX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    paramsRef.current.pointerY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    paramsRef.current.pointerActive = active;
  }, []);

  const handleReset = useCallback(() => {
    setCountOverride(null);
    setPointerMode('repel');
    setPerception(DEFAULT_BOIDS_PARAMS.perception);
    setSeparation(DEFAULT_BOIDS_PARAMS.separationWeight);
    setAlignment(DEFAULT_BOIDS_PARAMS.alignmentWeight);
    setCohesion(DEFAULT_BOIDS_PARAMS.cohesionWeight);
    setPlaying(true);
    setResetNonce((n) => n + 1);
  }, []);

  return (
    <div ref={containerRef}>
      <LabFrame
        locale={locale}
        badge={boidsCopy.badge}
        title={boidsCopy.title}
        hint={boidsCopy.hint}
        testId="webgpu-lab-boids"
        reducedMotion={reducedMotion}
        backend={backend}
        webgpuSupported={webgpuSupported}
        onToggleBackend={() => setBackend((b) => (b === 'webgpu' ? 'cpu' : 'webgpu'))}
        metricText={metricText}
        wgslCode={WGSL_BOIDS_COMPUTE}
        wgslLabel="boids_compute.wgsl"
        onReset={handleReset}
        stageClassName="h-[240px] sm:h-[310px]"
        stage={(
          <canvas
            key={`${backend}-${count}`}
            ref={canvasRef}
            data-testid="webgpu-lab-boids-canvas"
            aria-label={boidsCopy.canvasLabel}
            role="img"
            className="wgpu-lab-canvas cursor-pointer"
            onPointerDown={(e) => {
              safeSetPointerCapture(e.currentTarget, e.pointerId);
              updatePointer(e, true);
            }}
            onPointerMove={(e) => {
              if (paramsRef.current.pointerActive || e.pointerType === 'mouse')
                updatePointer(e, true);
            }}
            onPointerUp={(e) => {
              safeReleasePointerCapture(e.currentTarget, e.pointerId);
              paramsRef.current.pointerActive = false;
            }}
            onPointerLeave={() => {
              paramsRef.current.pointerActive = false;
            }}
            onPointerCancel={(e) => {
              safeReleasePointerCapture(e.currentTarget, e.pointerId);
              paramsRef.current.pointerActive = false;
            }}
          />
        )}
        controls={(
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                data-testid="webgpu-boids-play"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-emerald-600 bg-emerald-600 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-700 sm:h-7"
              >
                {playing
                  ? <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{playing ? copy.common.pause : copy.common.play}</span>
              </button>
              <LabSegmented<BoidCountOption>
                label={boidsCopy.count}
                value={countOption}
                onChange={setCountOverride}
                testIdPrefix="webgpu-boids-count"
                options={[
                  { value: '256', label: '256' },
                  { value: '512', label: '512' },
                  { value: '1024', label: '1024' },
                ]}
              />
              <LabSegmented<BoidsPointerMode>
                label={boidsCopy.pointerMode}
                value={pointerMode}
                onChange={setPointerMode}
                testIdPrefix="webgpu-boids-mode"
                options={[
                  { value: 'repel', label: boidsCopy.repel },
                  { value: 'attract', label: boidsCopy.attract },
                ]}
              />
            </div>
            <ControlGrid>
              <LabSlider
                id={`${fieldId}-perc`}
                label={boidsCopy.perception}
                value={perception}
                min={0.04}
                max={0.18}
                step={0.005}
                displayValue={perception.toFixed(3)}
                testId="webgpu-boids-perception"
                onChange={setPerception}
              />
              <LabSlider
                id={`${fieldId}-sep`}
                label={boidsCopy.separation}
                value={separation}
                min={0}
                max={3}
                step={0.05}
                displayValue={separation.toFixed(2)}
                testId="webgpu-boids-sep"
                onChange={setSeparation}
              />
              <LabSlider
                id={`${fieldId}-ali`}
                label={boidsCopy.alignment}
                value={alignment}
                min={0}
                max={3}
                step={0.05}
                displayValue={alignment.toFixed(2)}
                testId="webgpu-boids-ali"
                onChange={setAlignment}
              />
              <LabSlider
                id={`${fieldId}-coh`}
                label={boidsCopy.cohesion}
                value={cohesion}
                min={0}
                max={3}
                step={0.05}
                displayValue={cohesion.toFixed(2)}
                testId="webgpu-boids-coh"
                onChange={setCohesion}
              />
            </ControlGrid>
          </div>
        )}
      />
    </div>
  );
}
