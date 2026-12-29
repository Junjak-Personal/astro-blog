import type { PointerEvent as ReactPointerEvent } from 'react';
import type { LabComponentProps, OptionItem, RaymarchDebugMode } from './types';
import { Magnet } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { cn } from '@/lib/utils';
import { SHADER_LABS_COPY } from './i18n';
import { LabFrame, LabSegmented, LabSlider } from './LabFrame';
import { RAYMARCH_FRAGMENT_SHADER, RAYMARCH_VERTEX_SHADER } from './shaders/raymarchShaders';
import { createSafeWebGLRenderer, useLabVisibility, useReducedMotion } from './useLabVisibility';

const DEFAULTS = {
  debugMode: 'iridescent' as RaymarchDebugMode,
  smoothK: 0.56,
  maxSteps: 64,
  iridescence: 1.35,
  pointerAttract: true,
};

const DEBUG_MODE_INDEX: Record<RaymarchDebugMode, number> = {
  iridescent: 0,
  normals: 1,
  steps: 2,
  depth: 3,
};

export function RaymarchingMetaballsLab({ locale = 'ko' }: LabComponentProps) {
  const controlId = useId();
  const copy = SHADER_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();

  const [debugMode, setDebugMode] = useState<RaymarchDebugMode>(DEFAULTS.debugMode);
  const [smoothK, setSmoothK] = useState(DEFAULTS.smoothK);
  const [maxSteps, setMaxSteps] = useState(DEFAULTS.maxSteps);
  const [iridescence, setIridescence] = useState(DEFAULTS.iridescence);
  const [pointerAttract, setPointerAttract] = useState(DEFAULTS.pointerAttract);
  const [webglFailed, setWebglFailed] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visibility = useLabVisibility(stageRef);

  const pointerRef = useRef({
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    hovering: false,
    strength: 0,
  });

  const paramsRef = useRef({
    debugMode,
    smoothK,
    maxSteps,
    iridescence,
    pointerAttract,
    reducedMotion,
    isActive: visibility.isActive,
  });

  useEffect(() => {
    paramsRef.current = {
      debugMode,
      smoothK,
      maxSteps,
      iridescence,
      pointerAttract,
      reducedMotion,
      isActive: visibility.isActive,
    };
  }, [debugMode, smoothK, maxSteps, iridescence, pointerAttract, reducedMotion, visibility.isActive]);

  useEffect(() => {
    if (!visibility.hasEntered)
      return;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas)
      return;

    const renderer = createSafeWebGLRenderer(canvas, { antialias: false });
    if (!renderer) {
      setWebglFailed(true);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: RAYMARCH_VERTEX_SHADER,
      fragmentShader: RAYMARCH_FRAGMENT_SHADER,
      uniforms: {
        uResolution: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 2.2 },
        uSmoothK: { value: paramsRef.current.smoothK },
        uMaxSteps: { value: paramsRef.current.maxSteps },
        uIridescence: { value: paramsRef.current.iridescence },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uPointerActive: { value: 0 },
        uDebugMode: { value: DEBUG_MODE_INDEX[paramsRef.current.debugMode] },
      },
      depthWrite: false,
      depthTest: false,
    });

    const quad = new THREE.Mesh(geometry, material);
    scene.add(quad);

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      // Cap raymarch internal DPR to 1.5 for silky 60fps across retina displays
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      material.uniforms.uResolution.value.set(width * dpr, height * dpr);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    let rafId = 0;
    let lastNow = performance.now();
    let elapsed = 2.2;
    let hasRenderedInitial = false;

    const renderFrame = (now: number) => {
      rafId = window.requestAnimationFrame(renderFrame);
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;

      const current = paramsRef.current;
      if (!current.isActive && hasRenderedInitial)
        return;

      if (!current.reducedMotion) {
        elapsed += dt;
      }

      const ptr = pointerRef.current;
      const targetStrength = current.pointerAttract && ptr.hovering ? 1 : 0;
      ptr.strength += (targetStrength - ptr.strength) * Math.min(1, dt * 7.5);
      ptr.currentX += (ptr.targetX - ptr.currentX) * Math.min(1, dt * 9);
      ptr.currentY += (ptr.targetY - ptr.currentY) * Math.min(1, dt * 9);

      material.uniforms.uTime.value = elapsed;
      material.uniforms.uSmoothK.value = current.smoothK;
      material.uniforms.uMaxSteps.value = current.maxSteps;
      material.uniforms.uIridescence.value = current.iridescence;
      material.uniforms.uPointer.value.set(ptr.currentX, ptr.currentY);
      material.uniforms.uPointerActive.value = ptr.strength;
      material.uniforms.uDebugMode.value = DEBUG_MODE_INDEX[current.debugMode];

      renderer.render(scene, camera);
      hasRenderedInitial = true;
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, [visibility.hasEntered]);

  const debugOptions = useMemo<OptionItem<RaymarchDebugMode>[]>(
    () => [
      { value: 'iridescent', label: copy.raymarch.modes.iridescent },
      { value: 'normals', label: copy.raymarch.modes.normals },
      { value: 'steps', label: copy.raymarch.modes.steps },
      { value: 'depth', label: copy.raymarch.modes.depth },
    ],
    [copy.raymarch.modes],
  );

  function updatePointer(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    pointerRef.current.targetX = nx;
    pointerRef.current.targetY = ny;
    pointerRef.current.hovering = true;
  }

  function handlePointerLeave() {
    pointerRef.current.hovering = false;
  }

  function handleReset() {
    setDebugMode(DEFAULTS.debugMode);
    setSmoothK(DEFAULTS.smoothK);
    setMaxSteps(DEFAULTS.maxSteps);
    setIridescence(DEFAULTS.iridescence);
    setPointerAttract(DEFAULTS.pointerAttract);
  }

  return (
    <LabFrame
      locale={locale}
      badge={copy.raymarch.badge}
      title={copy.raymarch.title}
      hint={copy.common.movePointer}
      testId="lab-raymarching"
      reducedMotion={reducedMotion}
      webglFailed={webglFailed}
      onReset={handleReset}
      stage={(
        <div
          ref={stageRef}
          onPointerMove={updatePointer}
          onPointerDown={updatePointer}
          onPointerLeave={handlePointerLeave}
          className="h-full w-full cursor-crosshair"
        >
          <canvas
            ref={canvasRef}
            data-testid="lab-raymarch-canvas"
            aria-label={copy.raymarch.title}
          />
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <LabSegmented
              label={copy.raymarch.debugMode}
              options={debugOptions}
              value={debugMode}
              onChange={setDebugMode}
              testIdPrefix="lab-raymarch-mode"
            />
            <button
              type="button"
              aria-pressed={pointerAttract}
              data-testid="lab-raymarch-pointer-toggle"
              onClick={() => setPointerAttract((prev) => !prev)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                pointerAttract
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              <Magnet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.raymarch.pointerAttract}</span>
              <span className="font-mono text-[11px] uppercase">
                {pointerAttract ? copy.raymarch.on : copy.raymarch.off}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <LabSlider
              id={`${controlId}-k`}
              label={copy.raymarch.smoothBlend}
              value={smoothK}
              min={0.05}
              max={1.1}
              step={0.01}
              displayValue={smoothK.toFixed(2)}
              testId="lab-raymarch-k"
              onChange={setSmoothK}
            />
            <LabSlider
              id={`${controlId}-steps`}
              label={copy.raymarch.maxSteps}
              value={maxSteps}
              min={12}
              max={96}
              step={1}
              displayValue={`${maxSteps}`}
              testId="lab-raymarch-steps"
              onChange={setMaxSteps}
            />
            <LabSlider
              id={`${controlId}-irid`}
              label={copy.raymarch.iridescence}
              value={iridescence}
              min={0}
              max={2.5}
              step={0.05}
              displayValue={`${Math.round(iridescence * 360)}nm`}
              testId="lab-raymarch-iridescence"
              onChange={setIridescence}
            />
          </div>
        </div>
      )}
    />
  );
}
