import type { PointerEvent as ReactPointerEvent } from 'react';
import type { LabComponentProps, OptionItem, PrismDebugView, PrismGeometryId } from './types';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { SHADER_LABS_COPY } from './i18n';
import { LabFrame, LabSegmented, LabSlider } from './LabFrame';
import {
  PRISM_BACKDROP_FRAGMENT_SHADER,
  PRISM_BACKDROP_VERTEX_SHADER,
  PRISM_GLASS_FRAGMENT_SHADER,
  PRISM_GLASS_VERTEX_SHADER,
} from './shaders/prismShaders';
import {
  createSafeWebGLRenderer,
  getOptimalWebGLDpr,
  isMobileOrCoarseDevice,
  safeReleasePointerCapture,
  safeSetPointerCapture,
  useLabVisibility,
  useReducedMotion,
  useSiteTheme,
} from './useLabVisibility';

const DEFAULTS = {
  geometry: 'torusKnot' as PrismGeometryId,
  debugView: 'glass' as PrismDebugView,
  ior: 1.52,
  dispersion: 0.12,
  fresnel: 1.05,
};

function createTwistedRibbonGeometry(): THREE.BufferGeometry {
  const uSegments = 160;
  const vSegments = 24;
  const radius = 1.08;
  const halfWidth = 0.44;
  const twists = 1.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= uSegments; i++) {
    const u = (i / uSegments) * Math.PI * 2;
    const twistAngle = u * twists;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);
    const cosT = Math.cos(twistAngle);
    const sinT = Math.sin(twistAngle);

    for (let j = 0; j <= vSegments; j++) {
      const vNorm = j / vSegments;
      const v = (vNorm - 0.5) * 2 * halfWidth;
      const thickness = Math.sin(vNorm * Math.PI) * 0.14;
      const radial = radius + v * cosT;
      const x = radial * cosU + thickness * sinU * 0.25;
      const y = v * sinT;
      const z = radial * sinU - thickness * cosU * 0.25;

      positions.push(x, y, z);
      uvs.push(i / uSegments, vNorm);
    }
  }

  const row = vSegments + 1;
  for (let i = 0; i < uSegments; i++) {
    for (let j = 0; j < vSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildPrismGeometry(id: PrismGeometryId, mobile = false): THREE.BufferGeometry {
  if (id === 'crystal') {
    const base = new THREE.IcosahedronGeometry(1.3, 1);
    const faceted = base.toNonIndexed();
    base.dispose();
    faceted.computeVertexNormals();
    return faceted;
  }
  if (id === 'ribbon') {
    return createTwistedRibbonGeometry();
  }
  return new THREE.TorusKnotGeometry(0.88, 0.31, mobile ? 120 : 180, mobile ? 24 : 32);
}

const DEBUG_VIEW_INDEX: Record<PrismDebugView, number> = {
  glass: 0,
  normals: 1,
  fresnel: 2,
};

export function PrismDispersionLab({ locale = 'ko' }: LabComponentProps) {
  const controlId = useId();
  const copy = SHADER_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const theme = useSiteTheme();

  const [geometryId, setGeometryId] = useState<PrismGeometryId>(DEFAULTS.geometry);
  const [debugView, setDebugView] = useState<PrismDebugView>(DEFAULTS.debugView);
  const [ior, setIor] = useState(DEFAULTS.ior);
  const [dispersion, setDispersion] = useState(DEFAULTS.dispersion);
  const [fresnel, setFresnel] = useState(DEFAULTS.fresnel);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextEpoch, setContextEpoch] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduleRef = useRef<(() => void) | null>(null);
  const visibility = useLabVisibility(stageRef);

  const paramsRef = useRef({
    geometryId,
    debugView,
    ior,
    dispersion,
    fresnel,
    reducedMotion,
    theme,
    isActive: visibility.isActive,
  });

  const dragRef = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    rotX: 0.28,
    rotY: -0.42,
    velX: 0,
    velY: 0,
  });

  const meshRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    paramsRef.current = {
      geometryId,
      debugView,
      ior,
      dispersion,
      fresnel,
      reducedMotion,
      theme,
      isActive: visibility.isActive,
    };
    if (visibility.isActive) {
      scheduleRef.current?.();
    }
  }, [geometryId, debugView, ior, dispersion, fresnel, reducedMotion, theme, visibility.isActive]);

  // Swap procedural geometry cleanly without recreating the WebGL context
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh)
      return;
    const prev = mesh.geometry;
    mesh.geometry = buildPrismGeometry(geometryId, isMobileOrCoarseDevice());
    prev.dispose();
    scheduleRef.current?.();
  }, [geometryId]);

  useEffect(() => {
    if (!visibility.hasEntered)
      return;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas)
      return;

    const createdRenderer = createSafeWebGLRenderer(canvas, {
      antialias: !isMobileOrCoarseDevice(),
      desktopDprCap: 2,
      mobileDprCap: 1.5,
    });
    if (!createdRenderer) {
      setWebglFailed(true);
      return;
    }
    const renderer: THREE.WebGLRenderer = createdRenderer;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 16 / 10, 0.1, 50);
    camera.position.set(0, 0, 4.45);

    const backbuffer = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
    });

    const backdropGeo = new THREE.PlaneGeometry(14, 9);
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: PRISM_BACKDROP_VERTEX_SHADER,
      fragmentShader: PRISM_BACKDROP_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDarkMode: { value: paramsRef.current.theme === 'dark' ? 1 : 0 },
      },
      depthWrite: false,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.z = -3.4;
    scene.add(backdropMesh);

    const glassGeo = buildPrismGeometry(paramsRef.current.geometryId, isMobileOrCoarseDevice());
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: PRISM_GLASS_VERTEX_SHADER,
      fragmentShader: PRISM_GLASS_FRAGMENT_SHADER,
      uniforms: {
        uBackbuffer: { value: backbuffer.texture },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uIor: { value: paramsRef.current.ior },
        uDispersion: { value: paramsRef.current.dispersion },
        uFresnelStrength: { value: paramsRef.current.fresnel },
        uDebugView: { value: DEBUG_VIEW_INDEX[paramsRef.current.debugView] },
      },
      side: THREE.DoubleSide,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    scene.add(glassMesh);
    meshRef.current = glassMesh;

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
      backbuffer.setSize(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr)));
      glassMat.uniforms.uResolution.value.set(width * dpr, height * dpr);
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
        if (!dragRef.current.dragging) {
          dragRef.current.rotY += dt * 0.38;
          dragRef.current.rotX += Math.sin(elapsed * 0.5) * dt * 0.06;
        }
      }

      if (!dragRef.current.dragging) {
        dragRef.current.rotX += dragRef.current.velX;
        dragRef.current.rotY += dragRef.current.velY;
        dragRef.current.velX *= 0.92;
        dragRef.current.velY *= 0.92;
      }

      glassMesh.rotation.set(dragRef.current.rotX, dragRef.current.rotY, 0);

      backdropMat.uniforms.uTime.value = elapsed;
      backdropMat.uniforms.uDarkMode.value = current.theme === 'dark' ? 1 : 0;
      glassMat.uniforms.uIor.value = current.ior;
      glassMat.uniforms.uDispersion.value = current.dispersion;
      glassMat.uniforms.uFresnelStrength.value = current.fresnel;
      glassMat.uniforms.uDebugView.value = DEBUG_VIEW_INDEX[current.debugView];

      // Pass 1: Render studio backdrop into offscreen FBO without glass mesh
      glassMesh.visible = false;
      renderer.setRenderTarget(backbuffer);
      renderer.render(scene, camera);

      // Pass 2: Render full scene with refractive glass sampling backbuffer
      glassMesh.visible = true;
      renderer.setRenderTarget(null);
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
      meshRef.current = null;
      glassMesh.geometry.dispose();
      backdropGeo.dispose();
      backdropMat.dispose();
      glassMat.dispose();
      backbuffer.dispose();
      renderer.dispose();
    };
  }, [visibility.hasEntered, contextEpoch]);

  const geometryOptions = useMemo<OptionItem<PrismGeometryId>[]>(
    () => [
      { value: 'torusKnot', label: copy.prism.geometries.torusKnot },
      { value: 'crystal', label: copy.prism.geometries.crystal },
      { value: 'ribbon', label: copy.prism.geometries.ribbon },
    ],
    [copy.prism.geometries],
  );

  const viewOptions = useMemo<OptionItem<PrismDebugView>[]>(
    () => [
      { value: 'glass', label: copy.prism.views.glass },
      { value: 'normals', label: copy.prism.views.normals },
      { value: 'fresnel', label: copy.prism.views.fresnel },
    ],
    [copy.prism.views],
  );

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    safeSetPointerCapture(event.currentTarget, event.pointerId);
    dragRef.current.dragging = true;
    dragRef.current.lastX = event.clientX;
    dragRef.current.lastY = event.clientY;
    dragRef.current.velX = 0;
    dragRef.current.velY = 0;
    scheduleRef.current?.();
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current.dragging)
      return;
    const dx = event.clientX - dragRef.current.lastX;
    const dy = event.clientY - dragRef.current.lastY;
    dragRef.current.lastX = event.clientX;
    dragRef.current.lastY = event.clientY;
    dragRef.current.rotY += dx * 0.009;
    dragRef.current.rotX = Math.max(-1.4, Math.min(1.4, dragRef.current.rotX + dy * 0.009));
    dragRef.current.velY = dx * 0.0025;
    dragRef.current.velX = dy * 0.0025;
    scheduleRef.current?.();
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    safeReleasePointerCapture(event.currentTarget, event.pointerId);
    dragRef.current.dragging = false;
  }

  function handleReset() {
    setGeometryId(DEFAULTS.geometry);
    setDebugView(DEFAULTS.debugView);
    setIor(DEFAULTS.ior);
    setDispersion(DEFAULTS.dispersion);
    setFresnel(DEFAULTS.fresnel);
    dragRef.current.rotX = 0.28;
    dragRef.current.rotY = -0.42;
    dragRef.current.velX = 0;
    dragRef.current.velY = 0;
  }

  return (
    <LabFrame
      locale={locale}
      badge={copy.prism.badge}
      title={copy.prism.title}
      hint={copy.common.dragToOrbit}
      testId="lab-prism-dispersion"
      reducedMotion={reducedMotion}
      webglFailed={webglFailed}
      onReset={handleReset}
      stage={(
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-full w-full cursor-grab active:cursor-grabbing"
        >
          <canvas
            ref={canvasRef}
            data-testid="lab-prism-canvas"
            aria-label={copy.prism.title}
          />
        </div>
      )}
      controls={(
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <LabSegmented
              label={copy.prism.geometry}
              options={geometryOptions}
              value={geometryId}
              onChange={setGeometryId}
              testIdPrefix="lab-prism-geo"
            />
            <LabSegmented
              label={copy.prism.view}
              options={viewOptions}
              value={debugView}
              onChange={setDebugView}
              testIdPrefix="lab-prism-view"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <LabSlider
              id={`${controlId}-ior`}
              label={copy.prism.ior}
              value={ior}
              min={1.05}
              max={2.3}
              step={0.01}
              displayValue={ior.toFixed(2)}
              testId="lab-prism-ior"
              onChange={setIor}
            />
            <LabSlider
              id={`${controlId}-disp`}
              label={copy.prism.dispersion}
              value={dispersion}
              min={0}
              max={0.28}
              step={0.005}
              displayValue={dispersion.toFixed(3)}
              testId="lab-prism-dispersion-slider"
              onChange={setDispersion}
            />
            <LabSlider
              id={`${controlId}-fresnel`}
              label={copy.prism.fresnel}
              value={fresnel}
              min={0}
              max={2}
              step={0.05}
              displayValue={`${Math.round(fresnel * 100)}%`}
              testId="lab-prism-fresnel"
              onChange={setFresnel}
            />
          </div>
        </div>
      )}
    />
  );
}
