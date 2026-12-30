import type { PointerEvent as ReactPointerEvent } from 'react';
import type { PhysarumPresetId } from './physarum';
import type { ComputeBackend, LabLocale } from './types';
import { Droplet, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { isMobileOrCoarseDevice, useLabVisibility, useReducedMotion } from './hooks';
import { WEBGPU_LABS_COPY } from './i18n';
import { ControlGrid, LabFrame, LabSegmented, LabSlider } from './LabFrame';
import {
  dropFoodSpot,
  initPhysarumAgents,
  PHYSARUM_PRESETS,
  renderPhysarumToRgba,
  stepPhysarumAgents,
  stepPhysarumDiffuse,
  WGSL_PHYSARUM_AGENTS,
  WGSL_PHYSARUM_DIFFUSE,
  WGSL_PHYSARUM_RENDER,
} from './physarum';
import { acquireWebGPU, configureWebGPUCanvas, createStorageBuffer, probeWebGPU } from './webgpu';

interface PhysarumSlimeLabProps {
  locale: LabLocale;
}

const COMBINED_PHYSARUM_WGSL = `// Pass 1: Agent Sensing, Steering & Atomic Pheromone Deposit
${WGSL_PHYSARUM_AGENTS}

// Pass 2: 3x3 Trail Diffusion, Atomic Read-Clear & Multiplicative Decay
${WGSL_PHYSARUM_DIFFUSE}`;

export function PhysarumSlimeLab({ locale }: PhysarumSlimeLabProps) {
  const copy = WEBGPU_LABS_COPY[locale];
  const slimeCopy = copy.slime;
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { hasEntered, isActive } = useLabVisibility(containerRef);
  const fieldId = useId();

  const [preset, setPreset] = useState<PhysarumPresetId>('veins');
  const [sensorAngleDeg, setSensorAngleDeg] = useState(PHYSARUM_PRESETS.veins.sensorAngleDeg);
  const [sensorDist, setSensorDist] = useState(PHYSARUM_PRESETS.veins.sensorDist);
  const [decay, setDecay] = useState(PHYSARUM_PRESETS.veins.decay);
  const [playing, setPlaying] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);

  const [webgpuSupported, setWebgpuSupported] = useState(false);
  const [backend, setBackend] = useState<ComputeBackend>('cpu');
  const [metricText, setMetricText] = useState('');

  const paramsRef = useRef({
    sensorAngleDeg,
    sensorDist,
    turnAngleDeg: PHYSARUM_PRESETS.veins.turnAngleDeg,
    stepSize: PHYSARUM_PRESETS.veins.stepSize,
    decay,
    depositAmount: PHYSARUM_PRESETS.veins.depositAmount,
    playing,
    pendingFood: null as { x: number; y: number } | null,
  });

  useEffect(() => {
    const base = PHYSARUM_PRESETS[preset];
    paramsRef.current.sensorAngleDeg = sensorAngleDeg;
    paramsRef.current.sensorDist = sensorDist;
    paramsRef.current.decay = decay;
    paramsRef.current.turnAngleDeg = base.turnAngleDeg;
    paramsRef.current.stepSize = base.stepSize;
    paramsRef.current.depositAmount = base.depositAmount;
    paramsRef.current.playing = playing;
  }, [preset, sensorAngleDeg, sensorDist, decay, playing]);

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

  useEffect(() => {
    if (!hasEntered)
      return;
    const canvas = canvasRef.current;
    if (!canvas)
      return;

    const mobile = isMobileOrCoarseDevice();
    const gridW = backend === 'webgpu' ? (mobile ? 192 : 240) : (mobile ? 128 : 160);
    const gridH = backend === 'webgpu' ? (mobile ? 128 : 160) : (mobile ? 88 : 108);
    const agentCount = backend === 'webgpu' ? (mobile ? 4096 : 8192) : (mobile ? 1100 : 1800);

    const agents = initPhysarumAgents(agentCount, gridW, gridH, 9001 + resetNonce * 29);
    let trailA = new Float32Array(gridW * gridH);
    let trailB = new Float32Array(gridW * gridH);
    const depositCpu = new Float32Array(gridW * gridH);

    // Pre-warm initial transport filaments so frame 0 displays crisp vascular branching
    const warmup = mobile ? 55 : 75;
    for (let s = 0; s < warmup; s++) {
      stepPhysarumAgents(agents, trailA, depositCpu, gridW, gridH, paramsRef.current, s);
      stepPhysarumDiffuse(trailA, depositCpu, trailB, gridW, gridH, paramsRef.current.decay);
      const tmp = trailA;
      trailA = trailB;
      trailB = tmp;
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
        renderPhysarumToRgba(trailA, imageData.data);
        offCtx.putImageData(imageData, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
      };

      drawFrame();

      let frameTick = warmup;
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
        let dropped = false;
        if (p.pendingFood) {
          dropFoodSpot(trailA, gridW, gridH, p.pendingFood.x, p.pendingFood.y, 7);
          p.pendingFood = null;
          dropped = true;
        }

        const shouldStep = p.playing && !reducedMotionRef.current;
        if (shouldStep || dropped) {
          const t0 = performance.now();
          if (shouldStep) {
            frameTick += 1;
            stepPhysarumAgents(agents, trailA, depositCpu, gridW, gridH, p, frameTick);
            stepPhysarumDiffuse(trailA, depositCpu, trailB, gridW, gridH, p.decay);
            const tmp = trailA;
            trailA = trailB;
            trailB = tmp;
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

      const agentsBuf = createStorageBuffer(device, agents);
      const trailBufA = createStorageBuffer(device, trailA);
      const trailBufB = createStorageBuffer(device, trailB);
      const depositBuf = createStorageBuffer(device, new Uint32Array(gridW * gridH));
      const uniformBuf = device.createBuffer({
        size: 64,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      gpuBuffers.push(agentsBuf, trailBufA, trailBufB, depositBuf, uniformBuf);

      const agentModule = device.createShaderModule({ code: WGSL_PHYSARUM_AGENTS });
      const diffuseModule = device.createShaderModule({ code: WGSL_PHYSARUM_DIFFUSE });
      const renderModule = device.createShaderModule({ code: WGSL_PHYSARUM_RENDER });

      const agentPipeline = device.createComputePipeline({
        layout: 'auto',
        compute: { module: agentModule, entryPoint: 'main' },
      });

      const diffusePipeline = device.createComputePipeline({
        layout: 'auto',
        compute: { module: diffuseModule, entryPoint: 'main' },
      });

      const renderPipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: renderModule, entryPoint: 'vsMain' },
        fragment: { module: renderModule, entryPoint: 'fsMain', targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      });

      const agentBG = [
        device.createBindGroup({
          layout: agentPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: agentsBuf } },
            { binding: 2, resource: { buffer: trailBufA } },
            { binding: 3, resource: { buffer: depositBuf } },
          ],
        }),
        device.createBindGroup({
          layout: agentPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: agentsBuf } },
            { binding: 2, resource: { buffer: trailBufB } },
            { binding: 3, resource: { buffer: depositBuf } },
          ],
        }),
      ];

      const diffuseBG = [
        device.createBindGroup({
          layout: diffusePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: trailBufA } },
            { binding: 2, resource: { buffer: depositBuf } },
            { binding: 3, resource: { buffer: trailBufB } },
          ],
        }),
        device.createBindGroup({
          layout: diffusePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: trailBufB } },
            { binding: 2, resource: { buffer: depositBuf } },
            { binding: 3, resource: { buffer: trailBufA } },
          ],
        }),
      ];

      const renderBG = [
        device.createBindGroup({
          layout: renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: trailBufA } },
          ],
        }),
        device.createBindGroup({
          layout: renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: { buffer: trailBufB } },
          ],
        }),
      ];

      const uniformBytes = new ArrayBuffer(64);
      const u32 = new Uint32Array(uniformBytes);
      const f32 = new Float32Array(uniformBytes);
      const agentWGs = Math.ceil(agentCount / 64);
      const diffWgX = Math.ceil(gridW / 8);
      const diffWgY = Math.ceil(gridH / 8);
      let ping = 0;
      let frameTick = warmup;

      const submitFrame = (runCompute: boolean) => {
        resizeCanvas();
        const p = paramsRef.current;
        const food = p.pendingFood;
        p.pendingFood = null;

        u32[0] = gridW;
        u32[1] = gridH;
        u32[2] = agentCount;
        u32[3] = frameTick;
        f32[4] = (p.sensorAngleDeg * Math.PI) / 180;
        f32[5] = p.sensorDist;
        f32[6] = (p.turnAngleDeg * Math.PI) / 180;
        f32[7] = p.stepSize;
        f32[8] = p.decay;
        f32[9] = Math.round(p.depositAmount * 1024);
        f32[10] = food ? 1.0 : 0.0;
        f32[11] = food ? food.x : 0.5;
        f32[12] = food ? food.y : 0.5;
        f32[13] = 8.0;
        f32[14] = 0;
        f32[15] = 0;
        device.queue.writeBuffer(uniformBuf, 0, uniformBytes);

        const encoder = device.createCommandEncoder();
        if (runCompute || food) {
          if (runCompute) {
            const p1 = encoder.beginComputePass();
            p1.setPipeline(agentPipeline);
            p1.setBindGroup(0, agentBG[ping]);
            p1.dispatchWorkgroups(agentWGs);
            p1.end();
          }

          const p2 = encoder.beginComputePass();
          p2.setPipeline(diffusePipeline);
          p2.setBindGroup(0, diffuseBG[ping]);
          p2.dispatchWorkgroups(diffWgX, diffWgY);
          p2.end();
          ping = 1 - ping;
        }

        const rPass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: gpuCtx.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: { r: 0.035, g: 0.05, b: 0.07, a: 1 },
            },
          ],
        });
        rPass.setPipeline(renderPipeline);
        rPass.setBindGroup(0, renderBG[ping]);
        rPass.draw(3);
        rPass.end();

        device.queue.submit([encoder.finish()]);
      };

      submitFrame(false);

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
        const shouldStep = p.playing && !reducedMotionRef.current;
        if (shouldStep)
          frameTick += 1;

        const t0 = performance.now();
        submitFrame(shouldStep);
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
  }, [hasEntered, backend, resetNonce, copy.common.fpsUnit, copy.common.msUnit]);

  const handleCanvasPointer = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    paramsRef.current.pendingFood = {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  }, []);

  const handlePresetChange = useCallback((next: PhysarumPresetId) => {
    const cfg = PHYSARUM_PRESETS[next];
    setPreset(next);
    setSensorAngleDeg(cfg.sensorAngleDeg);
    setSensorDist(cfg.sensorDist);
    setDecay(cfg.decay);
    setResetNonce((n) => n + 1);
  }, []);

  const handleReset = useCallback(() => {
    const cfg = PHYSARUM_PRESETS.veins;
    setPreset('veins');
    setSensorAngleDeg(cfg.sensorAngleDeg);
    setSensorDist(cfg.sensorDist);
    setDecay(cfg.decay);
    setPlaying(true);
    setResetNonce((n) => n + 1);
  }, []);

  const handleDropCenterFood = useCallback(() => {
    const rx = 0.25 + ((resetNonce * 37 + Math.round(sensorAngleDeg * 7)) % 50) / 100;
    const ry = 0.25 + ((resetNonce * 53 + Math.round(sensorDist * 11)) % 50) / 100;
    paramsRef.current.pendingFood = { x: rx, y: ry };
  }, [resetNonce, sensorAngleDeg, sensorDist]);

  return (
    <div ref={containerRef}>
      <LabFrame
        locale={locale}
        badge={slimeCopy.badge}
        title={slimeCopy.title}
        hint={slimeCopy.hint}
        testId="webgpu-lab-slime"
        reducedMotion={reducedMotion}
        backend={backend}
        webgpuSupported={webgpuSupported}
        onToggleBackend={() => setBackend((b) => (b === 'webgpu' ? 'cpu' : 'webgpu'))}
        metricText={metricText}
        wgslCode={COMBINED_PHYSARUM_WGSL}
        wgslLabel="physarum_2pass_compute.wgsl"
        onReset={handleReset}
        stageClassName="h-[240px] sm:h-[310px]"
        stage={(
          <canvas
            key={backend}
            ref={canvasRef}
            data-testid="webgpu-lab-slime-canvas"
            aria-label={slimeCopy.canvasLabel}
            role="img"
            className="wgpu-lab-canvas cursor-crosshair"
            onPointerDown={handleCanvasPointer}
          />
        )}
        controls={(
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                data-testid="webgpu-slime-play"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-emerald-600 bg-emerald-600 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-700 sm:h-7"
              >
                {playing
                  ? <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{playing ? copy.common.pause : copy.common.play}</span>
              </button>
              <button
                type="button"
                onClick={handleDropCenterFood}
                data-testid="webgpu-slime-food"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7"
              >
                <Droplet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{slimeCopy.dropFood}</span>
              </button>
              <LabSegmented<PhysarumPresetId>
                label={slimeCopy.preset}
                value={preset}
                onChange={handlePresetChange}
                testIdPrefix="webgpu-slime-preset"
                options={[
                  { value: 'veins', label: slimeCopy.presets.veins },
                  { value: 'rings', label: slimeCopy.presets.rings },
                  { value: 'web', label: slimeCopy.presets.web },
                  { value: 'pulse', label: slimeCopy.presets.pulse },
                ]}
              />
            </div>
            <ControlGrid>
              <LabSlider
                id={`${fieldId}-angle`}
                label={slimeCopy.sensorAngle}
                value={sensorAngleDeg}
                min={10}
                max={75}
                step={1}
                displayValue={`${sensorAngleDeg}°`}
                testId="webgpu-slime-angle"
                onChange={setSensorAngleDeg}
              />
              <LabSlider
                id={`${fieldId}-dist`}
                label={slimeCopy.sensorDist}
                value={sensorDist}
                min={3}
                max={20}
                step={1}
                displayValue={`${sensorDist} px`}
                testId="webgpu-slime-dist"
                onChange={setSensorDist}
              />
              <LabSlider
                id={`${fieldId}-decay`}
                label={slimeCopy.decayRate}
                value={decay}
                min={0.82}
                max={0.98}
                step={0.01}
                displayValue={decay.toFixed(2)}
                testId="webgpu-slime-decay"
                onChange={setDecay}
              />
            </ControlGrid>
          </div>
        )}
      />
    </div>
  );
}
