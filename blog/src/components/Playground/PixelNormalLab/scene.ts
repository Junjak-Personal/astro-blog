import type { LabWeatherLayer, LabWeatherMode } from './weather';
import type { LightingDebugMode, PixelLight, PixelLightingScene } from './webglLighting';

export const STAGE_W = 360;
export const STAGE_H = 210;
export const LAB_FRAME_COUNT = 16;
export const LAB_HORIZON_Y = 168;
export const LAB_REFLECTION_H = 42;

export type LabAssetId = 'diorama' | 'bottle' | 'cocktail' | 'trio';
export type LabViewMode = 'normal-lit' | 'flat-2d' | 'normal' | 'emission' | 'albedo';

export interface SpriteSheetTriplet {
  id: 'diorama' | 'bottle' | 'cocktail';
  frameSize: number;
  frameCount: number;
  albedo: HTMLImageElement;
  normal: HTMLImageElement;
  emission: HTMLImageElement;
}

export interface LoadedLabAssets {
  diorama: SpriteSheetTriplet;
  bottle: SpriteSheetTriplet;
  cocktail: SpriteSheetTriplet;
}

export interface NormalLabState {
  asset: LabAssetId;
  viewMode: LabViewMode;
  weather: LabWeatherMode;
  playing: boolean;
  frameFloat: number;
  cursorX: number;
  cursorY: number;
  cursorActive: boolean;
  cursorLightEnabled: boolean;
  orbitLightsEnabled: boolean;
  normalStrength: number;
  specularStrength: number;
  lightHeight: number;
  ditherSteps: number;
  time: number;
  reducedMotion: boolean;
}

const ASSET_BASE = '/images/playground/pixel-normal-lab';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite sheet: ${src}`));
    img.src = src;
  });
}

async function loadTriplet(
  id: 'diorama' | 'bottle' | 'cocktail',
  frameSize: number,
  prefix: string,
): Promise<SpriteSheetTriplet> {
  const [albedo, normal, emission] = await Promise.all([
    loadImage(`${ASSET_BASE}/${prefix}-albedo.png`),
    loadImage(`${ASSET_BASE}/${prefix}-normal.png`),
    loadImage(`${ASSET_BASE}/${prefix}-emission.png`),
  ]);
  return { id, frameSize, frameCount: LAB_FRAME_COUNT, albedo, normal, emission };
}

export async function loadNormalLabAssets(): Promise<LoadedLabAssets> {
  const [diorama, bottle, cocktail] = await Promise.all([
    loadTriplet('diorama', 128, 'midnight-bar-diorama'),
    loadTriplet('bottle', 64, 'whisky-bottle'),
    loadTriplet('cocktail', 64, 'cocktail-glass'),
  ]);
  return { diorama, bottle, cocktail };
}

const LAB_SKYLINE: ReadonlyArray<{ x: number; w: number; h: number }> = [
  { x: 0, w: 34, h: 64 },
  { x: 36, w: 26, h: 86 },
  { x: 64, w: 38, h: 52 },
  { x: 106, w: 28, h: 74 },
  { x: 224, w: 30, h: 78 },
  { x: 256, w: 34, h: 58 },
  { x: 294, w: 28, h: 92 },
  { x: 326, w: 34, h: 66 },
];

function drawLabBackdrop(
  ctx: CanvasRenderingContext2D,
  weatherLayer: LabWeatherLayer,
  state: NormalLabState,
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, LAB_HORIZON_Y);
  if (state.weather === 'snow') {
    skyGrad.addColorStop(0, '#091122');
    skyGrad.addColorStop(0.6, '#13203b');
    skyGrad.addColorStop(1, '#1d2d4d');
  }
  else if (state.weather === 'rain') {
    skyGrad.addColorStop(0, '#060a16');
    skyGrad.addColorStop(0.6, '#0d1629');
    skyGrad.addColorStop(1, '#16233d');
  }
  else {
    skyGrad.addColorStop(0, '#050814');
    skyGrad.addColorStop(0.6, '#0c1226');
    skyGrad.addColorStop(1, '#171f3b');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_W, LAB_HORIZON_Y);

  for (let i = 0; i < LAB_SKYLINE.length; i++) {
    const b = LAB_SKYLINE[i]!;
    const top = LAB_HORIZON_Y - b.h;
    ctx.fillStyle = '#0c1222';
    ctx.fillRect(b.x, top, b.w, b.h);
    ctx.fillStyle = '#18243d';
    ctx.fillRect(b.x, top, b.w, 1);
    ctx.fillStyle = i % 2 === 0 ? '#2b4066' : '#3a3559';
    for (let wy = top + 7; wy < LAB_HORIZON_Y - 12; wy += 8) {
      for (let wx = b.x + 4; wx < b.x + b.w - 5; wx += 6) {
        if ((wx * 7 + wy * 5 + i) % 4 === 0) {
          ctx.fillRect(wx, wy, 2, 2);
        }
      }
    }
  }

  weatherLayer.render(ctx);

  const floorGrad = ctx.createLinearGradient(0, LAB_HORIZON_Y, 0, STAGE_H);
  floorGrad.addColorStop(0, '#1a2236');
  floorGrad.addColorStop(0.18, '#121828');
  floorGrad.addColorStop(1, '#090d17');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, LAB_HORIZON_Y, STAGE_W, STAGE_H - LAB_HORIZON_Y);

  ctx.fillStyle = '#2d3b59';
  ctx.fillRect(0, LAB_HORIZON_Y, STAGE_W, 1);
  ctx.fillStyle = '#171f33';
  for (let y = LAB_HORIZON_Y + 10; y < STAGE_H; y += 12) {
    ctx.fillRect(0, y, STAGE_W, 1);
  }

  ctx.fillStyle = 'rgba(4, 6, 12, 0.42)';
  if (state.asset === 'trio') {
    ctx.fillRect(54, 169, 28, 3);
    ctx.fillRect(154, 170, 52, 3);
    ctx.fillRect(278, 170, 28, 3);
  }
  else {
    ctx.fillRect(152, 170, 56, 3);
  }
}

function drawSpriteTriplet(
  albedoCtx: CanvasRenderingContext2D,
  normalCtx: CanvasRenderingContext2D,
  emissionCtx: CanvasRenderingContext2D,
  sheet: SpriteSheetTriplet,
  frameIdx: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const safeFrame = ((frameIdx % sheet.frameCount) + sheet.frameCount) % sheet.frameCount;
  const sx = safeFrame * sheet.frameSize;
  const s = sheet.frameSize;
  albedoCtx.drawImage(sheet.albedo, sx, 0, s, s, dx, dy, dw, dh);
  normalCtx.drawImage(sheet.normal, sx, 0, s, s, dx, dy, dw, dh);
  emissionCtx.drawImage(sheet.emission, sx, 0, s, s, dx, dy, dw, dh);
}

function drawLightPip(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = color;
  ctx.fillRect(px - 1, py - 2, 3, 5);
  ctx.fillRect(px - 2, py - 1, 5, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px, py, 1, 1);
}

export function buildNormalLabLights(state: NormalLabState): PixelLight[] {
  const lights: PixelLight[] = [];
  const t = state.reducedMotion ? 0.65 : state.time;

  if (state.orbitLightsEnabled) {
    const a1 = t * 0.85;
    lights.push({
      x: 180 + Math.cos(a1) * 108,
      y: 94 + Math.sin(a1 * 0.7) * 34,
      radius: 175,
      color: '#ffba5c',
      intensity: 1.35,
      z: state.lightHeight,
    });

    const a2 = a1 + Math.PI;
    lights.push({
      x: 180 + Math.cos(a2) * 104,
      y: 86 + Math.sin(a2 * 0.8) * 30,
      radius: 160,
      color: '#4de8ff',
      intensity: 1.05,
      z: Math.max(0.08, state.lightHeight * 0.82),
    });
  }
  else {
    lights.push({
      x: 180,
      y: 30,
      radius: 210,
      color: '#7da4ff',
      intensity: 0.45,
      z: Math.min(1.0, state.lightHeight + 0.25),
    });
  }

  if (state.cursorLightEnabled) {
    const cx = state.cursorActive ? state.cursorX : 108;
    const cy = state.cursorActive ? state.cursorY : 96;
    lights.push({
      x: cx,
      y: cy,
      radius: 170,
      color: '#ffe2a6',
      intensity: state.orbitLightsEnabled ? 1.1 : 1.55,
      z: state.lightHeight,
    });
  }

  return lights;
}

export function renderNormalLabFrame(
  albedoCtx: CanvasRenderingContext2D,
  normalCtx: CanvasRenderingContext2D,
  emissionCtx: CanvasRenderingContext2D,
  assets: LoadedLabAssets | null,
  weatherLayer: LabWeatherLayer,
  state: NormalLabState,
): PixelLightingScene {
  albedoCtx.imageSmoothingEnabled = false;
  normalCtx.imageSmoothingEnabled = false;
  emissionCtx.imageSmoothingEnabled = false;

  normalCtx.clearRect(0, 0, STAGE_W, STAGE_H);
  emissionCtx.clearRect(0, 0, STAGE_W, STAGE_H);

  drawLabBackdrop(albedoCtx, weatherLayer, state);

  const frameIdx = Math.floor(state.frameFloat) % LAB_FRAME_COUNT;
  if (assets) {
    if (state.asset === 'diorama') {
      drawSpriteTriplet(albedoCtx, normalCtx, emissionCtx, assets.diorama, frameIdx, 116, 44, 128, 128);
    }
    else if (state.asset === 'bottle') {
      drawSpriteTriplet(albedoCtx, normalCtx, emissionCtx, assets.bottle, frameIdx, 116, 44, 128, 128);
    }
    else if (state.asset === 'cocktail') {
      drawSpriteTriplet(albedoCtx, normalCtx, emissionCtx, assets.cocktail, frameIdx, 116, 46, 128, 128);
    }
    else {
      drawSpriteTriplet(albedoCtx, normalCtx, emissionCtx, assets.bottle, (frameIdx + 3) % LAB_FRAME_COUNT, 36, 106, 64, 64);
      drawSpriteTriplet(albedoCtx, normalCtx, emissionCtx, assets.diorama, frameIdx, 116, 44, 128, 128);
      drawSpriteTriplet(albedoCtx, normalCtx, emissionCtx, assets.cocktail, (frameIdx + 11) % LAB_FRAME_COUNT, 260, 108, 64, 64);
    }
  }

  const lights = buildNormalLabLights(state);

  if (state.viewMode === 'normal-lit' || state.viewMode === 'flat-2d') {
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]!;
      const color = typeof l.color === 'string' ? l.color : '#ffe2a6';
      if (state.orbitLightsEnabled || (state.cursorLightEnabled && i === lights.length - 1)) {
        drawLightPip(albedoCtx, l.x, l.y, color);
      }
    }
  }

  const debugMode: LightingDebugMode
    = state.viewMode === 'albedo'
      ? 'albedo'
      : state.viewMode === 'normal'
        ? 'normal'
        : state.viewMode === 'emission'
          ? 'emission'
          : 'lit';

  const useNormalMap = state.viewMode !== 'flat-2d';
  const useEmissionMap = state.viewMode !== 'albedo';

  return {
    lights,
    normalCanvas: useNormalMap ? normalCtx.canvas : null,
    emissionCanvas: useEmissionMap ? emissionCtx.canvas : null,
    normalStrength: state.normalStrength,
    specularStrength: state.specularStrength,
    specularPower: 26,
    lightHeight: state.lightHeight,
    emissionBoost: 1.2,
    debugMode,
    ditherStrength: 1.0,
    ditherSteps: state.ditherSteps,
    bloomThreshold: 0.56,
    bloomIntensity: 0.48,
    ambientColor: state.weather === 'snow' ? '#2c3d66' : '#1b2647',
    ambientStrength: 0.72,
    vignetteStrength: 0.22,
    scanlineIntensity: 0.03,
    chromaticAberration: 0.25,
    highlightRolloff: 0.55,
    reflection: {
      enabled: state.viewMode === 'normal-lit' || state.viewMode === 'flat-2d',
      horizonY: LAB_HORIZON_Y,
      height: LAB_REFLECTION_H,
      opacity: state.weather === 'rain' ? 0.58 : 0.42,
      rippleAmp: state.weather === 'rain' ? 1.25 : 0.75,
      rippleSpeed: state.reducedMotion ? 0 : 1.9,
      reflectionScale: 1.9,
    },
  };
}
