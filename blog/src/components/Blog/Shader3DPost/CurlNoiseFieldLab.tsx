import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CurlDensityId, CurlPointerMode, LabComponentProps, OptionItem } from './types';
import { Sparkles } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createParticleBuffers,
  CURL_DENSITY_COUNTS,
  resetParticleBurst,
  stepParticles,
} from './curlField';
import { SHADER_LABS_COPY } from './i18n';
import { LabFrame, LabSegmented, LabSlider } from './LabFrame';
import {
  CURL_PARTICLE_FRAGMENT_SHADER,
  CURL_PARTICLE_VERTEX_SHADER,
} from './shaders/curlNoiseShaders';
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
  density: '14k' as CurlDensityId,
  mobileDensity: '3k' as CurlDensityId,
  pointerMode: 'vortex' as CurlPointerMode,
  frequency: 0.82,
  turbulence: 1.05,
};

export function CurlNoiseFieldLab({ locale = 'ko' }: LabComponentProps) {
  const controlId = useId();
  const copy = SHADER_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();

  const [density, setDensity] = useState<CurlDensityId>(DEFAULTS.density);
  const [pointerMode, setPointerMode] = useState<CurlPointerMode>(DEFAULTS.pointerMode);
  const [frequency, setFrequency] = useState(DEFAULTS.frequency);
  const [turbulence, setTurbulence] = useState(DEFAULTS.turbulence);
  const [burstCounter, setBurstCounter] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextEpoch, setContextEpoch] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduleRef = useRef<(() => void) | null>(null);
  const userAdjustedDensityRef = useRef(false);
  const visibility = useLabVisibility(stageRef);

  // Default to lighter particle count on mobile/coarse pointer devices; users can still switch to 8K/14K
  useEffect(() => {
    if (!userAdjustedDensityRef.current && isMobileOrCoarseDevice()) {
      setDensity(DEFAULTS.mobileDensity);
    }
  }, []);

  const paramsRef = useRef({
    density,
    pointerMode,
    frequency,
    turbulence,
    reducedMotion,
    isActive: visibility.isActive,
  });

  const pointerRef = useRef({
    ndcX: 0,
    ndcY: 0,
    active: false,
  });

  const buffersRef = useRef<ReturnType<typeof createParticleBuffers> | null>(null);
  const positionAttrRef = useRef<THREE.BufferAttribute | null>(null);
  const speedAttrRef = useRef<THREE.BufferAttribute | null>(null);

  useEffect(() => {
    paramsRef.current = {
      density,
      pointerMode,
      frequency,
      turbulence,
      reducedMotion,
      isActive: visibility.isActive,
    };
    if (visibility.isActive) {
      scheduleRef.current?.();
    }
  }, [density, pointerMode, frequency, turbulence, reducedMotion, visibility.isActive]);

  // Trigger radial burst whenever burstCounter increments
  useEffect(() => {
    if (burstCounter === 0)
      return;
    const buffers = buffersRef.current;
    if (!buffers)
      return;
    resetParticleBurst(buffers, true);
    if (positionAttrRef.current)
      positionAttrRef.current.needsUpdate = true;
    if (speedAttrRef.current)
      speedAttrRef.current.needsUpdate = true;
    scheduleRef.current?.();
  }, [burstCounter]);

  useEffect(() => {
    if (!visibility.hasEntered)
      return;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas)
      return;

    const createdRenderer = createSafeWebGLRenderer(canvas, {
      antialias: false,
      desktopDprCap: 2,
      mobileDprCap: 1.5,
    });
    if (!createdRenderer) {
      setWebglFailed(true);
      return;
    }
    const renderer: THREE.WebGLRenderer = createdRenderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070a10');

    const camera = new THREE.PerspectiveCamera(46, 16 / 10, 0.1, 40);
    camera.position.set(0, 0, 5.15);

    const maxCount = CURL_DENSITY_COUNTS['14k'];
    const buffers = createParticleBuffers(maxCount);
    buffersRef.current = buffers;

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(buffers.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const speedAttr = new THREE.BufferAttribute(buffers.speeds, 1);
    speedAttr.setUsage(THREE.DynamicDrawUsage);
    const seedAttr = new THREE.BufferAttribute(buffers.seeds, 1);

    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('aSpeed', speedAttr);
    geometry.setAttribute('aSeed', seedAttr);
    geometry.setDrawRange(0, CURL_DENSITY_COUNTS[paramsRef.current.density]);

    positionAttrRef.current = posAttr;
    speedAttrRef.current = speedAttr;

    const material = new THREE.ShaderMaterial({
      vertexShader: CURL_PARTICLE_VERTEX_SHADER,
      fragmentShader: CURL_PARTICLE_FRAGMENT_SHADER,
      uniforms: {
        uPixelRatio: { value: getOptimalWebGLDpr(2, 1.5) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // Subtle 3D cursor force ring indicator
    const ringGeo = new THREE.RingGeometry(0.24, 0.275, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.visible = false;
    scene.add(ringMesh);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const planeHit = new THREE.Vector3();
    const localHit = new THREE.Vector3();
    const invMatrix = new THREE.Matrix4();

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
      material.uniforms.uPixelRatio.value = dpr;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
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

    // Warm-up steps so the initial frame immediately displays swirling fluid filaments
    for (let w = 0; w < 28; w++) {
      stepParticles(buffers, {
        dt: 0.032,
        time: w * 0.032,
        frequency: DEFAULTS.frequency,
        turbulence: DEFAULTS.turbulence,
        pointerMode: DEFAULTS.pointerMode,
        pointerActive: false,
        pointerX: 0,
        pointerY: 0,
        pointerZ: 0,
        reducedMotion: false,
      });
    }
    posAttr.needsUpdate = true;
    speedAttr.needsUpdate = true;

    function renderFrame(now: number) {
      running = false;
      if (disposed)
        return;
      const dt = Math.min((now - lastNow) / 1000, 0.04);
      lastNow = now;

      const current = paramsRef.current;
      if (!current.isActive && hasRenderedInitial)
        return;

      if (!current.reducedMotion) {
        elapsed += dt;
        points.rotation.y = Math.sin(elapsed * 0.22) * 0.35;
        points.rotation.x = Math.cos(elapsed * 0.18) * 0.14;
      }

      const activeCount = CURL_DENSITY_COUNTS[current.density];
      geometry.setDrawRange(0, activeCount);

      let pointerActive = false;
      if (pointerRef.current.active) {
        pointerNdc.set(pointerRef.current.ndcX, pointerRef.current.ndcY);
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(interactionPlane, planeHit)) {
          pointerActive = true;
          ringMesh.visible = true;
          ringMesh.position.copy(planeHit);
          ringMat.color.set(
            current.pointerMode === 'repel'
              ? '#fb7185'
              : current.pointerMode === 'attract'
                ? '#38bdf8'
                : '#34d399',
          );
          points.updateMatrixWorld();
          invMatrix.copy(points.matrixWorld).invert();
          localHit.copy(planeHit).applyMatrix4(invMatrix);
        }
      }
      else {
        ringMesh.visible = false;
      }

      stepParticles(
        {
          count: activeCount,
          positions: buffers.positions,
          velocities: buffers.velocities,
          speeds: buffers.speeds,
          seeds: buffers.seeds,
        },
        {
          dt,
          time: elapsed,
          frequency: current.frequency,
          turbulence: current.turbulence,
          pointerMode: current.pointerMode,
          pointerActive,
          pointerX: localHit.x,
          pointerY: localHit.y,
          pointerZ: localHit.z,
          reducedMotion: current.reducedMotion,
        },
      );

      posAttr.needsUpdate = true;
      speedAttr.needsUpdate = true;

      renderer.render(scene, camera);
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
      buffersRef.current = null;
      positionAttrRef.current = null;
      speedAttrRef.current = null;
      geometry.dispose();
      material.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, [visibility.hasEntered, contextEpoch]);

  const densityOptions = useMemo<OptionItem<CurlDensityId>[]>(
    () => [
      { value: '3k', label: copy.curl.densities['3k'] },
      { value: '8k', label: copy.curl.densities['8k'] },
      { value: '14k', label: copy.curl.densities['14k'] },
    ],
    [copy.curl.densities],
  );

  const modeOptions = useMemo<OptionItem<CurlPointerMode>[]>(
    () => [
      { value: 'attract', label: copy.curl.modes.attract },
      { value: 'repel', label: copy.curl.modes.repel },
      { value: 'vortex', label: copy.curl.modes.vortex },
    ],
    [copy.curl.modes],
  );

  function updatePointer(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0)
      return;
    pointerRef.current.ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerRef.current.ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    pointerRef.current.active = true;
    scheduleRef.current?.();
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') {
      safeSetPointerCapture(event.currentTarget, event.pointerId);
    }
    updatePointer(event);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') {
      safeReleasePointerCapture(event.currentTarget, event.pointerId);
      pointerRef.current.active = false;
    }
  }

  function handlePointerLeave() {
    pointerRef.current.active = false;
  }

  function handleReset() {
    userAdjustedDensityRef.current = false;
    setDensity(isMobileOrCoarseDevice() ? DEFAULTS.mobileDensity : DEFAULTS.density);
    setPointerMode(DEFAULTS.pointerMode);
    setFrequency(DEFAULTS.frequency);
    setTurbulence(DEFAULTS.turbulence);
    setBurstCounter((c) => c + 1);
  }

  return (
    <LabFrame
      locale={locale}
      badge={copy.curl.badge}
      title={copy.curl.title}
      hint={copy.common.movePointer}
      testId="lab-curl-noise"
      reducedMotion={reducedMotion}
      webglFailed={webglFailed}
      onReset={handleReset}
      extraHeaderAction={(
        <button
          type="button"
          onClick={() => setBurstCounter((c) => c + 1)}
          data-testid="lab-curl-burst"
          className="inline-flex h-8 shrink-0 touch-manipulation items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7 dark:text-emerald-300"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.curl.burst}</span>
        </button>
      )}
      stage={(
        <div
          ref={stageRef}
          onPointerMove={updatePointer}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          className="relative h-full w-full cursor-crosshair"
        >
          <canvas
            ref={canvasRef}
            data-testid="lab-curl-canvas"
            aria-label={copy.curl.title}
          />
          <span className="pointer-events-none absolute right-2.5 bottom-2 rounded bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-300">
            {CURL_DENSITY_COUNTS[density].toLocaleString()}
            {' '}
            {copy.curl.particlesUnit}
          </span>
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <LabSegmented
              label={copy.curl.density}
              options={densityOptions}
              value={density}
              onChange={(next) => {
                userAdjustedDensityRef.current = true;
                setDensity(next);
              }}
              testIdPrefix="lab-curl-density"
            />
            <LabSegmented
              label={copy.curl.pointerMode}
              options={modeOptions}
              value={pointerMode}
              onChange={setPointerMode}
              testIdPrefix="lab-curl-mode"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <LabSlider
              id={`${controlId}-freq`}
              label={copy.curl.frequency}
              value={frequency}
              min={0.3}
              max={1.6}
              step={0.02}
              displayValue={frequency.toFixed(2)}
              testId="lab-curl-freq"
              onChange={setFrequency}
            />
            <LabSlider
              id={`${controlId}-turb`}
              label={copy.curl.turbulence}
              value={turbulence}
              min={0.2}
              max={2.2}
              step={0.05}
              displayValue={turbulence.toFixed(2)}
              testId="lab-curl-turb"
              onChange={setTurbulence}
            />
          </div>
        </div>
      )}
    />
  );
}
