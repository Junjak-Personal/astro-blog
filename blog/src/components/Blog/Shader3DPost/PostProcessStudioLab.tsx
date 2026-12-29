import type { PointerEvent as ReactPointerEvent } from 'react';
import type { LabComponentProps, OptionItem, PostProcessStyleId } from './types';
import { MoveHorizontal } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { SHADER_LABS_COPY } from './i18n';
import { LabFrame, LabSegmented, LabSlider } from './LabFrame';
import {
  ORGANIC_SPHERE_FRAGMENT_SHADER,
  ORGANIC_SPHERE_VERTEX_SHADER,
  POST_PROCESS_FRAGMENT_SHADER,
  POST_PROCESS_VERTEX_SHADER,
} from './shaders/postProcessShaders';
import {
  createSafeWebGLRenderer,
  getOptimalWebGLDpr,
  isMobileOrCoarseDevice,
  safeReleasePointerCapture,
  safeSetPointerCapture,
  useLabVisibility,
  useReducedMotion,
} from './useLabVisibility';

const DEFAULTS = {
  style: 'bayer' as PostProcessStyleId,
  displacement: 0.22,
  pixelScale: 4,
  aberration: 0.45,
  split: 0.48,
};

const STYLE_INDEX: Record<PostProcessStyleId, number> = {
  gloss: 0,
  bayer: 1,
  halftone: 2,
  crt: 3,
};

export function PostProcessStudioLab({ locale = 'ko' }: LabComponentProps) {
  const controlId = useId();
  const copy = SHADER_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();

  const [style, setStyle] = useState<PostProcessStyleId>(DEFAULTS.style);
  const [displacement, setDisplacement] = useState(DEFAULTS.displacement);
  const [pixelScale, setPixelScale] = useState(DEFAULTS.pixelScale);
  const [aberration, setAberration] = useState(DEFAULTS.aberration);
  const [split, setSplit] = useState(DEFAULTS.split);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextEpoch, setContextEpoch] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduleRef = useRef<(() => void) | null>(null);
  const visibility = useLabVisibility(stageRef);

  const draggingSplitRef = useRef(false);
  const rippleRef = useRef({
    origin: new THREE.Vector3(0, 0, 1),
    age: 5.0,
  });

  const paramsRef = useRef({
    style,
    displacement,
    pixelScale,
    aberration,
    split,
    reducedMotion,
    isActive: visibility.isActive,
  });

  useEffect(() => {
    paramsRef.current = {
      style,
      displacement,
      pixelScale,
      aberration,
      split,
      reducedMotion,
      isActive: visibility.isActive,
    };
    if (visibility.isActive) {
      scheduleRef.current?.();
    }
  }, [style, displacement, pixelScale, aberration, split, reducedMotion, visibility.isActive]);

  useEffect(() => {
    if (!visibility.hasEntered)
      return;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas)
      return;

    const mobile = isMobileOrCoarseDevice();
    const createdRenderer = createSafeWebGLRenderer(canvas, {
      antialias: !mobile,
      desktopDprCap: 2,
      mobileDprCap: 1.5,
    });
    if (!createdRenderer) {
      setWebglFailed(true);
      return;
    }
    const renderer: THREE.WebGLRenderer = createdRenderer;

    // Pass 1: Organic fBM sphere rendered to FBO
    const scene3D = new THREE.Scene();
    scene3D.background = new THREE.Color('#090d16');
    const camera3D = new THREE.PerspectiveCamera(40, 16 / 10, 0.1, 30);
    camera3D.position.set(0, 0, 4.25);

    const sphereGeo = new THREE.IcosahedronGeometry(1.36, mobile ? 24 : 36);
    const sphereMat = new THREE.ShaderMaterial({
      vertexShader: ORGANIC_SPHERE_VERTEX_SHADER,
      fragmentShader: ORGANIC_SPHERE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDisplacement: { value: paramsRef.current.displacement },
        uRippleOrigin: { value: new THREE.Vector3(0, 0, 1) },
        uRippleAge: { value: 5.0 },
      },
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    scene3D.add(sphereMesh);

    const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });

    // Pass 2: Full-screen Post-Processing Quad
    const postScene = new THREE.Scene();
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postGeo = new THREE.PlaneGeometry(2, 2);
    const postMat = new THREE.ShaderMaterial({
      vertexShader: POST_PROCESS_VERTEX_SHADER,
      fragmentShader: POST_PROCESS_FRAGMENT_SHADER,
      uniforms: {
        uSceneTex: { value: renderTarget.texture },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uStyle: { value: STYLE_INDEX[paramsRef.current.style] },
        uPixelScale: { value: paramsRef.current.pixelScale },
        uAberration: { value: paramsRef.current.aberration },
        uSplit: { value: paramsRef.current.split },
      },
      depthWrite: false,
      depthTest: false,
    });
    const postQuad = new THREE.Mesh(postGeo, postMat);
    postScene.add(postQuad);

    let rafId = 0;
    let running = false;
    let disposed = false;
    let lastNow = performance.now();
    let elapsed = 0;
    let hasRenderedInitial = false;

    const schedule = () => {
      if (disposed || running)
        return;
      running = true;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = getOptimalWebGLDpr(2, 1.5);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      const rtW = Math.max(1, Math.floor(width * dpr));
      const rtH = Math.max(1, Math.floor(height * dpr));
      renderTarget.setSize(rtW, rtH);
      postMat.uniforms.uResolution.value.set(rtW, rtH);
      camera3D.aspect = width / height;
      camera3D.updateProjectionMatrix();
      schedule();
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      if (rafId)
        window.cancelAnimationFrame(rafId);
      running = false;
      setWebglFailed(true);
    };

    const onContextRestored = () => {
      setWebglFailed(false);
      setContextEpoch((prev) => prev + 1);
    };

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    function renderFrame(now: number) {
      running = false;
      if (disposed)
        return;
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;

      const current = paramsRef.current;
      if (!current.isActive && hasRenderedInitial)
        return;

      if (!current.reducedMotion) {
        elapsed += dt;
        sphereMesh.rotation.y = elapsed * 0.34;
        sphereMesh.rotation.x = Math.sin(elapsed * 0.25) * 0.22;
      }

      if (rippleRef.current.age < 5.0) {
        rippleRef.current.age += dt;
      }

      sphereMat.uniforms.uTime.value = elapsed;
      sphereMat.uniforms.uDisplacement.value = current.displacement;
      sphereMat.uniforms.uRippleOrigin.value.copy(rippleRef.current.origin);
      sphereMat.uniforms.uRippleAge.value = rippleRef.current.age;

      postMat.uniforms.uStyle.value = STYLE_INDEX[current.style];
      postMat.uniforms.uPixelScale.value = current.pixelScale;
      postMat.uniforms.uAberration.value = current.aberration;
      postMat.uniforms.uSplit.value = current.split;

      // Pass 1 -> FBO
      renderer.setRenderTarget(renderTarget);
      renderer.render(scene3D, camera3D);

      // Pass 2 -> Screen
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
      hasRenderedInitial = true;

      if (current.isActive) {
        schedule();
      }
    }

    scheduleRef.current = schedule;
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);

    return () => {
      disposed = true;
      scheduleRef.current = null;
      if (rafId)
        window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      sphereGeo.dispose();
      sphereMat.dispose();
      postGeo.dispose();
      postMat.dispose();
      renderTarget.dispose();
      renderer.dispose();
    };
  }, [visibility.hasEntered, contextEpoch]);

  const styleOptions = useMemo<OptionItem<PostProcessStyleId>[]>(
    () => [
      { value: 'gloss', label: copy.postProcess.styles.gloss },
      { value: 'bayer', label: copy.postProcess.styles.bayer },
      { value: 'halftone', label: copy.postProcess.styles.halftone },
      { value: 'crt', label: copy.postProcess.styles.crt },
    ],
    [copy.postProcess.styles],
  );

  function triggerRippleFromEvent(event: ReactPointerEvent<HTMLDivElement>) {
    if (draggingSplitRef.current)
      return;
    const targetEl = event.target as HTMLElement | null;
    if (targetEl?.closest('[data-testid="lab-postprocess-split-handle"]'))
      return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    const z = Math.sqrt(Math.max(0.05, 1 - nx * nx * 0.5 - ny * ny * 0.5));
    rippleRef.current.origin.set(nx, ny, z).normalize();
    rippleRef.current.age = 0;
    scheduleRef.current?.();
  }

  function updateSplitFromClientX(clientX: number) {
    const stage = stageRef.current;
    if (!stage)
      return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0)
      return;
    const ratio = (clientX - rect.left) / rect.width;
    setSplit(Math.max(0, Math.min(1, Number(ratio.toFixed(3)))));
  }

  function handleHandlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    event.stopPropagation();
    event.preventDefault();
    safeSetPointerCapture(event.currentTarget, event.pointerId);
    draggingSplitRef.current = true;
  }

  function handleHandlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingSplitRef.current)
      return;
    event.stopPropagation();
    updateSplitFromClientX(event.clientX);
  }

  function handleHandlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    event.stopPropagation();
    safeReleasePointerCapture(event.currentTarget, event.pointerId);
    draggingSplitRef.current = false;
  }

  function handleReset() {
    setStyle(DEFAULTS.style);
    setDisplacement(DEFAULTS.displacement);
    setPixelScale(DEFAULTS.pixelScale);
    setAberration(DEFAULTS.aberration);
    setSplit(DEFAULTS.split);
  }

  const splitPercent = `${Math.round(split * 100)}%`;

  return (
    <LabFrame
      locale={locale}
      badge={copy.postProcess.badge}
      title={copy.postProcess.title}
      hint={copy.common.dragSplitOrHover}
      testId="lab-post-process"
      reducedMotion={reducedMotion}
      webglFailed={webglFailed}
      onReset={handleReset}
      stageClassName="shader-lab-stage--pan-y"
      stage={(
        <div
          ref={stageRef}
          onPointerDown={triggerRippleFromEvent}
          className="relative h-full w-full cursor-pointer"
        >
          <canvas
            ref={canvasRef}
            data-testid="lab-postprocess-canvas"
            aria-label={copy.postProcess.title}
          />

          {/* Subtle corner pass labels */}
          {split > 0.14 && (
            <span className="pointer-events-none absolute top-2.5 left-2.5 rounded bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">
              {copy.postProcess.originalLabel}
            </span>
          )}
          {split < 0.86 && (
            <span className="pointer-events-none absolute top-2.5 right-2.5 rounded bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
              {copy.postProcess.styles[style]}
            </span>
          )}

          {/* Split comparison divider line & handle */}
          <div
            aria-hidden="true"
            style={{ left: `${split * 100}%` }}
            className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-white/75 shadow-[0_0_8px_rgba(0,0,0,0.75)]"
          />
          <button
            type="button"
            aria-label={copy.postProcess.splitCompare}
            data-testid="lab-postprocess-split-handle"
            style={{ left: `${split * 100}%` }}
            onPointerDown={handleHandlePointerDown}
            onPointerMove={handleHandlePointerMove}
            onPointerUp={handleHandlePointerUp}
            onPointerCancel={handleHandlePointerUp}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setSplit((s) => Math.max(0, Number((s - 0.05).toFixed(2))));
              }
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                setSplit((s) => Math.min(1, Number((s + 0.05).toFixed(2))));
              }
            }}
            className="shader-lab-split-handle absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:h-9 sm:w-9"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/60 bg-zinc-950/85 text-white shadow-md backdrop-blur-xs">
              <MoveHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <LabSegmented
              label={copy.postProcess.style}
              options={styleOptions}
              value={style}
              onChange={setStyle}
              testIdPrefix="lab-postprocess-style"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <LabSlider
              id={`${controlId}-disp`}
              label={copy.postProcess.displacement}
              value={displacement}
              min={0}
              max={0.45}
              step={0.01}
              displayValue={displacement.toFixed(2)}
              testId="lab-postprocess-displacement"
              onChange={setDisplacement}
            />
            <LabSlider
              id={`${controlId}-scale`}
              label={copy.postProcess.pixelScale}
              value={pixelScale}
              min={2}
              max={12}
              step={0.5}
              displayValue={`${pixelScale.toFixed(1)}px`}
              testId="lab-postprocess-scale"
              onChange={setPixelScale}
            />
            <LabSlider
              id={`${controlId}-ca`}
              label={copy.postProcess.aberration}
              value={aberration}
              min={0}
              max={1}
              step={0.02}
              displayValue={`${Math.round(aberration * 100)}%`}
              testId="lab-postprocess-aberration"
              onChange={setAberration}
            />
            <LabSlider
              id={`${controlId}-split`}
              label={copy.postProcess.splitCompare}
              value={split}
              min={0}
              max={1}
              step={0.01}
              displayValue={splitPercent}
              testId="lab-postprocess-split"
              onChange={setSplit}
            />
          </div>
        </div>
      )}
    />
  );
}
