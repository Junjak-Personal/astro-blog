import type { SampleId, SampleMeta } from './types';

export const SAMPLES: readonly SampleMeta[] = [
  {
    id: 'sphere',
    label: { ko: '조명 구체', en: 'Lit Sphere', jp: '陰影球体' },
  },
  {
    id: 'architecture',
    label: { ko: '건축 명암', en: 'Architecture', jp: '建築陰影' },
  },
  {
    id: 'alpine',
    label: { ko: '여명 산맥', en: 'Alpine Mist', jp: '夜明け山脈' },
  },
  {
    id: 'bust',
    label: { ko: '조각 톤 차트', en: 'Sculpt & Ramp', jp: '彫刻・階調' },
  },
] as const;

export const SAMPLE_WIDTH = 640;
export const SAMPLE_HEIGHT = 480;

function clampByte(value: number): number {
  if (value <= 0)
    return 0;
  if (value >= 255)
    return 255;
  return Math.round(value);
}

/**
 * Scene 1: Ray-shaded studio sphere + floating torus halo + ground shadow.
 * Smooth specular & diffuse gradients make ordered vs error-diffusion differences unmistakable.
 */
function drawSphereScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Normalized key light (upper-left-front) and subtle rim light (right-back)
  const lx = -0.56;
  const ly = -0.62;
  const lz = 0.55;
  const lLen = Math.hypot(lx, ly, lz);
  const keyX = lx / lLen;
  const keyY = ly / lLen;
  const keyZ = lz / lLen;

  const rimX = 0.72;
  const rimY = -0.25;
  const rimZ = 0.64;

  const cx = w * 0.48;
  const cy = h * 0.47;
  const radius = Math.min(w, h) * 0.30;

  // Secondary orbital sphere for composition depth
  const s2x = w * 0.78;
  const s2y = h * 0.64;
  const r2 = Math.min(w, h) * 0.125;

  for (let y = 0; y < h; y += 1) {
    const ny = y / h;
    for (let x = 0; x < w; x += 1) {
      const nx = x / w;

      // Studio backdrop radial + horizon floor
      let lum: number;
      if (ny < 0.72) {
        const dxBg = (nx - 0.36) * 1.15;
        const dyBg = (ny - 0.30) * 1.15;
        const radial = Math.max(0, 1 - Math.hypot(dxBg, dyBg) * 1.05);
        lum = 0.11 + radial * 0.52 + (1 - ny) * 0.14;
      }
      else {
        // Perspective floor with subtle grid & cast shadow
        const floorT = (ny - 0.72) / 0.28;
        const persp = 0.22 + floorT * 1.4;
        const gx = ((nx - 0.5) / persp) * 5.2;
        const gz = 1.6 / persp;
        const checker = ((Math.floor(gx) + Math.floor(gz)) & 1) === 0 ? 0.08 : -0.05;
        lum = 0.28 + (1 - floorT) * 0.34 + checker * (1 - floorT * 0.55);

        // Soft cast shadow under main sphere
        const shX = (x - (cx + radius * 0.34)) / (radius * 1.18);
        const shY = (y - (h * 0.79)) / (radius * 0.24);
        const shDist = shX * shX + shY * shY;
        if (shDist < 1.8) {
          const shadow = Math.exp(-shDist * 2.1) * 0.68;
          lum *= 1 - shadow;
        }
        // Soft shadow under small sphere
        const sh2X = (x - (s2x + r2 * 0.25)) / (r2 * 1.25);
        const sh2Y = (y - (h * 0.77)) / (r2 * 0.26);
        const sh2Dist = sh2X * sh2X + sh2Y * sh2Y;
        if (sh2Dist < 1.6) {
          lum *= 1 - Math.exp(-sh2Dist * 2.3) * 0.55;
        }
      }

      // Main sphere
      const dx = (x - cx) / radius;
      const dy = (y - cy) / radius;
      const d2 = dx * dx + dy * dy;
      if (d2 <= 1) {
        const dz = Math.sqrt(1 - d2);
        const diff = Math.max(0, dx * keyX + dy * keyY + dz * keyZ);
        // Half-vector specular
        const hx = keyX;
        const hy = keyY;
        const hz = keyZ + 1;
        const hLen = Math.hypot(hx, hy, hz);
        const specDot = Math.max(0, (dx * hx + dy * hy + dz * hz) / hLen);
        const spec = specDot ** 36;
        const rim = Math.max(0, dx * rimX + dy * rimY + dz * rimZ) * (1 - dz) ** 1.6;
        const bounce = Math.max(0, dy) * 0.12;
        lum = 0.05 + diff * 0.76 + spec * 0.92 + rim * 0.34 + bounce;
      }

      // Tilted luminous ring halo around main sphere
      const rx = (x - cx) / (radius * 1.56);
      const ry = (y - cy) / (radius * 0.44);
      const cosA = 0.92;
      const sinA = -0.39;
      const rotX = rx * cosA - ry * sinA;
      const rotY = rx * sinA + ry * cosA;
      const ringR = Math.hypot(rotX, rotY);
      const ringDist = Math.abs(ringR - 1);
      const isRingFront = rotY > 0;
      if (ringDist < 0.075 && (isRingFront || d2 > 1)) {
        const tube = Math.cos((ringDist / 0.075) * (Math.PI / 2));
        const ringLight = 0.28 + 0.65 * Math.max(0, -rotX * 0.6 + 0.55) * tube;
        lum = Math.max(lum * (1 - tube * 0.8), ringLight);
      }

      // Secondary matte sphere
      const dx2 = (x - s2x) / r2;
      const dy2 = (y - s2y) / r2;
      const d2b = dx2 * dx2 + dy2 * dy2;
      if (d2b <= 1) {
        const dz2 = Math.sqrt(1 - d2b);
        const diff2 = Math.max(0, dx2 * keyX + dy2 * keyY + dz2 * keyZ);
        const rim2 = (1 - dz2) ** 2.2 * 0.22;
        lum = 0.08 + diff2 * 0.68 + rim2;
      }

      const v = clampByte(lum * 255);
      const idx = (y * w + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
}

/**
 * Scene 2: Brutalist architectural arches, sunlit pillars, diagonal cast shadows, staircase.
 * Highlights edge sharpness, geometric rhythm, and smooth sky/wall shading.
 */
function drawArchitectureScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Smooth sunlit sky gradient
  const sky = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.68);
  sky.addColorStop(0, '#181a20');
  sky.addColorStop(0.45, '#59606d');
  sky.addColorStop(0.85, '#cfd4dc');
  sky.addColorStop(1, '#f4f5f7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun disk glow
  const sun = ctx.createRadialGradient(w * 0.78, h * 0.22, 8, w * 0.78, h * 0.22, 160);
  sun.addColorStop(0, 'rgba(255,255,255,0.95)');
  sun.addColorStop(0.35, 'rgba(235,238,242,0.45)');
  sun.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Far monolithic tower with directional side shade
  const towerLight = ctx.createLinearGradient(w * 0.52, h * 0.12, w * 0.74, h * 0.72);
  towerLight.addColorStop(0, '#e3e6ea');
  towerLight.addColorStop(1, '#9ca3af');
  ctx.fillStyle = towerLight;
  ctx.fillRect(w * 0.56, h * 0.14, w * 0.16, h * 0.62);

  ctx.fillStyle = '#363a42';
  ctx.fillRect(w * 0.48, h * 0.14, w * 0.08, h * 0.62);

  // Architectural window louvers on tower
  ctx.fillStyle = '#1f2329';
  for (let row = 0; row < 10; row += 1) {
    ctx.fillRect(w * 0.585, h * (0.18 + row * 0.048), w * 0.11, 5);
  }

  // Main concrete arcade facade with 3 deep arches
  const facadeGrad = ctx.createLinearGradient(0, h * 0.26, w * 0.8, h * 0.82);
  facadeGrad.addColorStop(0, '#c8ccd2');
  facadeGrad.addColorStop(0.6, '#7f8590');
  facadeGrad.addColorStop(1, '#434852');
  ctx.fillStyle = facadeGrad;
  ctx.fillRect(0, h * 0.30, w * 0.88, h * 0.54);

  // Cut out 3 arched colonnade bays with interior depth gradients
  const archCount = 3;
  const bayStart = w * 0.06;
  const bayGap = w * 0.265;
  const archW = w * 0.17;
  const archTop = h * 0.44;
  const archBottom = h * 0.84;

  for (let i = 0; i < archCount; i += 1) {
    const ax = bayStart + i * bayGap;
    const acx = ax + archW / 2;
    const ar = archW / 2;

    // Deep recessed interior
    const innerGrad = ctx.createLinearGradient(ax, archTop - ar, ax + archW, archBottom);
    innerGrad.addColorStop(0, '#0c0d10');
    innerGrad.addColorStop(0.55, '#252830');
    innerGrad.addColorStop(1, '#686e78');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.moveTo(ax, archBottom);
    ctx.lineTo(ax, archTop);
    ctx.arc(acx, archTop, ar, Math.PI, 0, false);
    ctx.lineTo(ax + archW, archBottom);
    ctx.closePath();
    ctx.fill();

    // Inner sunlit reveal rim
    ctx.strokeStyle = 'rgba(240, 242, 245, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(acx, archTop, ar - 2, -Math.PI * 0.42, 0.05, false);
    ctx.stroke();
  }

  // Sunlit plaza floor + strong diagonal architectural shadows
  const floorGrad = ctx.createLinearGradient(0, h * 0.80, 0, h);
  floorGrad.addColorStop(0, '#d9dde3');
  floorGrad.addColorStop(1, '#7a808a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, h * 0.80, w, h * 0.20);

  // Cast diagonal shadow beams
  ctx.fillStyle = 'rgba(14, 16, 20, 0.62)';
  for (let i = 0; i < 4; i += 1) {
    const sx = w * (0.04 + i * 0.25);
    ctx.beginPath();
    ctx.moveTo(sx, h * 0.80);
    ctx.lineTo(sx + w * 0.11, h * 0.80);
    ctx.lineTo(sx - w * 0.05, h);
    ctx.lineTo(sx - w * 0.16, h);
    ctx.closePath();
    ctx.fill();
  }

  // Foreground sculptural staircase on right
  for (let step = 0; step < 6; step += 1) {
    const sy = h * 0.72 + step * 16;
    const sx = w * 0.74 - step * 18;
    const riser = 195 - step * 20;
    ctx.fillStyle = `rgb(${riser}, ${riser}, ${riser})`;
    ctx.fillRect(sx, sy, w - sx, 6);
    const face = 58 - step * 6;
    ctx.fillStyle = `rgb(${face}, ${face}, ${face})`;
    ctx.fillRect(sx, sy + 6, w - sx, 10);
  }
}

/**
 * Scene 3: Atmospheric alpine ridges, mist gradients, rising sun, and lake reflection.
 * Classic stress test for smooth gradient banding & subtle halftone transitions.
 */
function drawAlpineScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const horizonY = h * 0.64;

  // Dawn sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#0f1218');
  sky.addColorStop(0.32, '#3c4352');
  sky.addColorStop(0.72, '#adb5c2');
  sky.addColorStop(1, '#f4f5f7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY);

  // Atmospheric sun halo
  const sunX = w * 0.62;
  const sunY = h * 0.27;
  const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 175);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.18, 'rgba(255,255,255,0.88)');
  halo.addColorStop(0.45, 'rgba(220,226,236,0.34)');
  halo.addColorStop(1, 'rgba(220,226,236,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, horizonY);

  // Layered atmospheric mountain ridges (far -> near)
  const ridges = [
    { base: 0.52, amp: 0.14, freq: 0.008, phase: 0.4, topShade: '#b8c0cc', bottomShade: '#e5e9f0' },
    { base: 0.56, amp: 0.11, freq: 0.011, phase: 2.1, topShade: '#768091', bottomShade: '#c6cdd8' },
    { base: 0.60, amp: 0.085, freq: 0.015, phase: 4.3, topShade: '#3d4452', bottomShade: '#8a92a0' },
    { base: 0.635, amp: 0.055, freq: 0.019, phase: 1.2, topShade: '#14171d', bottomShade: '#343a46' },
  ];

  for (const ridge of ridges) {
    const grad = ctx.createLinearGradient(0, h * (ridge.base - ridge.amp), 0, horizonY);
    grad.addColorStop(0, ridge.topShade);
    grad.addColorStop(1, ridge.bottomShade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    for (let x = 0; x <= w; x += 4) {
      const y
        = h * ridge.base
          - Math.sin(x * ridge.freq + ridge.phase) * h * ridge.amp
          - Math.cos(x * ridge.freq * 2.3 + ridge.phase * 1.7) * h * (ridge.amp * 0.42)
          - Math.sin(x * ridge.freq * 5.1) * h * (ridge.amp * 0.12);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();
  }

  // Calm reflective lake with vertical gradient + shimmer ripples
  const lake = ctx.createLinearGradient(0, horizonY, 0, h);
  lake.addColorStop(0, '#d8dde6');
  lake.addColorStop(0.28, '#7b8394');
  lake.addColorStop(0.75, '#2b303a');
  lake.addColorStop(1, '#0d0f14');
  ctx.fillStyle = lake;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Sun reflection path across water
  for (let y = Math.floor(horizonY) + 3; y < h; y += 5) {
    const t = (y - horizonY) / (h - horizonY);
    const halfSpan = 16 + t * 88;
    const jitter = Math.sin(y * 0.73) * (6 + t * 18);
    const alpha = (1 - t * 0.72) * 0.72;
    ctx.fillStyle = `rgba(250, 252, 255, ${alpha.toFixed(3)})`;
    ctx.fillRect(sunX - halfSpan + jitter, y, halfSpan * 2, 2.2);
  }
}

/**
 * Scene 4: Chiaroscuro geometric portrait silhouette + linear 16-step grayscale calibration strip.
 * Lets users inspect both organic shading and exact tonal linearity across every algorithm.
 */
function drawBustAndRampScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Dramatic dark studio backdrop with soft diagonal vignette
  const bg = ctx.createRadialGradient(w * 0.42, h * 0.34, 24, w * 0.5, h * 0.45, w * 0.62);
  bg.addColorStop(0, '#858a94');
  bg.addColorStop(0.45, '#3b3f47');
  bg.addColorStop(1, '#0d0e11');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sculpted stylized marble bust (faceted/smooth Rembrandt shading)
  const cx = w * 0.5;
  const headY = h * 0.34;

  // Shoulders / plinth
  const shoulderGrad = ctx.createLinearGradient(cx - 140, h * 0.54, cx + 140, h * 0.82);
  shoulderGrad.addColorStop(0, '#f0f1f3');
  shoulderGrad.addColorStop(0.45, '#9ea3ad');
  shoulderGrad.addColorStop(0.8, '#2b2e35');
  shoulderGrad.addColorStop(1, '#121317');
  ctx.fillStyle = shoulderGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 142, h * 0.80);
  ctx.quadraticCurveTo(cx - 122, h * 0.58, cx - 34, h * 0.54);
  ctx.lineTo(cx + 34, h * 0.54);
  ctx.quadraticCurveTo(cx + 122, h * 0.58, cx + 142, h * 0.80);
  ctx.closePath();
  ctx.fill();

  // Neck cylinder
  const neckGrad = ctx.createLinearGradient(cx - 32, 0, cx + 32, 0);
  neckGrad.addColorStop(0, '#d8dce2');
  neckGrad.addColorStop(0.55, '#7e838d');
  neckGrad.addColorStop(1, '#191b20');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(cx - 30, headY + 62, 60, 56);

  // Head ovoid with directional Rembrandt light
  const headGrad = ctx.createRadialGradient(cx - 28, headY - 22, 10, cx + 6, headY + 6, 106);
  headGrad.addColorStop(0, '#ffffff');
  headGrad.addColorStop(0.34, '#d3d7de');
  headGrad.addColorStop(0.68, '#5b606b');
  headGrad.addColorStop(1, '#14161a');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, headY, 72, 92, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle brow ridge & nose bridge shadow for sculptural depth
  const browGrad = ctx.createLinearGradient(cx - 48, headY - 12, cx + 48, headY + 12);
  browGrad.addColorStop(0, 'rgba(30,32,38,0.18)');
  browGrad.addColorStop(0.5, 'rgba(20,22,26,0.42)');
  browGrad.addColorStop(1, 'rgba(10,12,15,0.65)');
  ctx.fillStyle = browGrad;
  ctx.beginPath();
  ctx.ellipse(cx + 4, headY - 2, 48, 12, 0.04, 0, Math.PI * 2);
  ctx.fill();

  // Rim highlight on shadow cheek
  ctx.strokeStyle = 'rgba(235, 240, 248, 0.62)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, headY, 70, 90, 0, -Math.PI * 0.18, Math.PI * 0.34);
  ctx.stroke();

  // Bottom calibration strip: continuous linear ramp + 16 discrete luminance steps
  const rampY = h * 0.83;
  const rampH = h * 0.075;
  const rampPad = 28;
  const rampW = w - rampPad * 2;

  const continuous = ctx.createLinearGradient(rampPad, 0, rampPad + rampW, 0);
  continuous.addColorStop(0, '#000000');
  continuous.addColorStop(1, '#ffffff');
  ctx.fillStyle = continuous;
  ctx.fillRect(rampPad, rampY, rampW, rampH);

  const stepY = rampY + rampH + 4;
  const stepH = h * 0.055;
  const steps = 16;
  const stepW = rampW / steps;
  for (let i = 0; i < steps; i += 1) {
    const v = Math.round((i / (steps - 1)) * 255);
    ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
    ctx.fillRect(rampPad + i * stepW, stepY, stepW + 0.5, stepH);
  }
}

export function renderSampleToCanvas(sampleId: SampleId, canvas: HTMLCanvasElement) {
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx)
    return;

  ctx.clearRect(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
  switch (sampleId) {
    case 'sphere':
      drawSphereScene(ctx, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      break;
    case 'architecture':
      drawArchitectureScene(ctx, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      break;
    case 'alpine':
      drawAlpineScene(ctx, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      break;
    case 'bust':
      drawBustAndRampScene(ctx, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      break;
  }
}
