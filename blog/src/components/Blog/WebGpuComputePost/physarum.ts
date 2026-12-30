export type PhysarumPresetId = 'veins' | 'rings' | 'web' | 'pulse';

export interface PhysarumParams {
  /** Sensor offset angle in degrees */
  sensorAngleDeg: number;
  /** Sensor distance in grid cells */
  sensorDist: number;
  /** Turn angle per step in degrees */
  turnAngleDeg: number;
  /** Forward speed in grid cells per step */
  stepSize: number;
  /** Multiplicative trail decay per step in (0, 1) */
  decay: number;
  /** Pheromone deposited by each agent per step */
  depositAmount: number;
}

export const PHYSARUM_PRESETS: Record<PhysarumPresetId, PhysarumParams> = {
  veins: {
    sensorAngleDeg: 28,
    sensorDist: 9,
    turnAngleDeg: 34,
    stepSize: 1.2,
    decay: 0.92,
    depositAmount: 0.16,
  },
  rings: {
    sensorAngleDeg: 48,
    sensorDist: 14,
    turnAngleDeg: 45,
    stepSize: 1.25,
    decay: 0.94,
    depositAmount: 0.15,
  },
  web: {
    sensorAngleDeg: 18,
    sensorDist: 6,
    turnAngleDeg: 24,
    stepSize: 1.1,
    decay: 0.90,
    depositAmount: 0.18,
  },
  pulse: {
    sensorAngleDeg: 62,
    sensorDist: 12,
    turnAngleDeg: 38,
    stepSize: 1.35,
    decay: 0.88,
    depositAmount: 0.20,
  },
};

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashUint(n: number): number {
  let x = n >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7FEB352D) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846CA68B) >>> 0;
  x ^= x >>> 16;
  return x / 4294967296;
}

/**
 * Initializes Physarum agents packed as `[x, y, angle, 0]` in grid coordinates `[0, width) x [0, height)`.
 */
export function initPhysarumAgents(
  agentCount: number,
  width: number,
  height: number,
  seed = 9001,
): Float32Array {
  const rand = mulberry32(seed);
  const agents = new Float32Array(agentCount * 4);

  // Uniform distribution with random headings lets branching veins self-organize across the full stage
  for (let i = 0; i < agentCount; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const angle = rand() * Math.PI * 2;
    const o = i * 4;
    agents[o] = ((x % width) + width) % width;
    agents[o + 1] = ((y % height) + height) % height;
    agents[o + 2] = angle;
    agents[o + 3] = 0;
  }
  return agents;
}

function wrapCoord(v: number, size: number): number {
  const m = v % size;
  return m < 0 ? m + size : m;
}

function sampleTrail(trail: Float32Array, width: number, height: number, x: number, y: number): number {
  const gx = Math.floor(wrapCoord(x, width));
  const gy = Math.floor(wrapCoord(y, height));
  return trail[gy * width + gx];
}

/**
 * Pass 1 (CPU equivalent of the Agent Compute Shader):
 * samples 3 forward sensors, steers toward higher pheromone, advances, and deposits.
 */
export function stepPhysarumAgents(
  agents: Float32Array,
  trail: Float32Array,
  deposit: Float32Array,
  width: number,
  height: number,
  params: PhysarumParams,
  frameTick = 0,
): void {
  const count = agents.length >> 2;
  const sensorAngle = (params.sensorAngleDeg * Math.PI) / 180;
  const turnAngle = (params.turnAngleDeg * Math.PI) / 180;
  const { sensorDist, stepSize, depositAmount } = params;

  for (let i = 0; i < count; i++) {
    const o = i * 4;
    let x = agents[o];
    let y = agents[o + 1];
    let angle = agents[o + 2];

    const fVal = sampleTrail(trail, width, height, x + Math.cos(angle) * sensorDist, y + Math.sin(angle) * sensorDist);
    const lVal = sampleTrail(
      trail,
      width,
      height,
      x + Math.cos(angle - sensorAngle) * sensorDist,
      y + Math.sin(angle - sensorAngle) * sensorDist,
    );
    const rVal = sampleTrail(
      trail,
      width,
      height,
      x + Math.cos(angle + sensorAngle) * sensorDist,
      y + Math.sin(angle + sensorAngle) * sensorDist,
    );

    const rnd = hashUint((i * 1973 + frameTick * 9277) ^ 0xA511E9B3);

    if (fVal > lVal && fVal > rVal) {
      // Keep current heading
    }
    else if (fVal < lVal && fVal < rVal) {
      angle += (rnd < 0.5 ? -1 : 1) * turnAngle;
    }
    else if (lVal > rVal) {
      angle -= turnAngle;
    }
    else if (rVal > lVal) {
      angle += turnAngle;
    }

    x = wrapCoord(x + Math.cos(angle) * stepSize, width);
    y = wrapCoord(y + Math.sin(angle) * stepSize, height);

    agents[o] = x;
    agents[o + 1] = y;
    agents[o + 2] = angle;

    const idx = Math.floor(y) * width + Math.floor(x);
    deposit[idx] += depositAmount;
  }
}

/**
 * Pass 2 (CPU equivalent of the Diffuse & Decay Compute Shader):
 * applies a 3x3 box blur + adds accumulated agent deposits + multiplicative decay.
 */
export function stepPhysarumDiffuse(
  trailIn: Float32Array,
  deposit: Float32Array,
  trailOut: Float32Array,
  width: number,
  height: number,
  decay: number,
): void {
  for (let y = 0; y < height; y++) {
    const ym = y === 0 ? height - 1 : y - 1;
    const yp = y === height - 1 ? 0 : y + 1;
    const rowM = ym * width;
    const rowC = y * width;
    const rowP = yp * width;

    for (let x = 0; x < width; x++) {
      const xm = x === 0 ? width - 1 : x - 1;
      const xp = x === width - 1 ? 0 : x + 1;

      const sum = trailIn[rowM + xm] + trailIn[rowM + x] + trailIn[rowM + xp]
        + trailIn[rowC + xm] + trailIn[rowC + x] + trailIn[rowC + xp]
        + trailIn[rowP + xm] + trailIn[rowP + x] + trailIn[rowP + xp];

      const idx = rowC + x;
      const blurred = trailIn[idx] * 0.45 + (sum / 9) * 0.55;
      const merged = (blurred + deposit[idx]) * decay;
      trailOut[idx] = merged > 1.0 ? 1.0 : merged < 0.0 ? 0.0 : merged;
      deposit[idx] = 0.0;
    }
  }
}

export function dropFoodSpot(
  trail: Float32Array,
  width: number,
  height: number,
  normX: number,
  normY: number,
  radiusCells = 7,
): void {
  const cx = Math.floor(Math.max(0, Math.min(0.9999, normX)) * width);
  const cy = Math.floor(Math.max(0, Math.min(0.9999, normY)) * height);
  const r2 = radiusCells * radiusCells;
  for (let dy = -radiusCells; dy <= radiusCells; dy++) {
    for (let dx = -radiusCells; dx <= radiusCells; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > r2)
        continue;
      const x = (cx + dx + width) % width;
      const y = (cy + dy + height) % height;
      const falloff = 1.0 - Math.sqrt(d2) / Math.max(1, radiusCells);
      const idx = y * width + x;
      trail[idx] = Math.min(1.0, trail[idx] + 0.85 * falloff + 0.25);
    }
  }
}

export function renderPhysarumToRgba(trail: Float32Array, rgba: Uint8ClampedArray): void {
  for (let i = 0; i < trail.length; i++) {
    const v = Math.max(0, Math.min(1, trail[i]));
    const glow = v ** 0.72;
    const core = v ** 2.2;
    const o = i * 4;
    rgba[o] = Math.round(9 + glow * 55 + core * 185);
    rgba[o + 1] = Math.round(13 + glow * 212 + core * 30);
    rgba[o + 2] = Math.round(18 + glow * 150 + core * 65);
    rgba[o + 3] = 255;
  }
}

export const WGSL_PHYSARUM_AGENTS = `struct Uniforms {
  width: u32,
  height: u32,
  agentCount: u32,
  frameTick: u32,
  sensorAngle: f32,
  sensorDist: f32,
  turnAngle: f32,
  stepSize: f32,
  decay: f32,
  depositFixed: f32,
  foodActive: f32,
  foodX: f32,
  foodY: f32,
  foodRadius: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read_write> agents: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> trailIn: array<f32>;
@group(0) @binding(3) var<storage, read_write> deposit: array<atomic<u32>>;

fn hash01(seed: u32) -> f32 {
  var x = seed;
  x = x ^ (x >> 16u);
  x = x * 0x7feb352du;
  x = x ^ (x >> 15u);
  x = x * 0x846ca68bu;
  x = x ^ (x >> 16u);
  return f32(x) / 4294967295.0;
}

fn wrapCoord(v: f32, size: f32) -> f32 {
  return v - floor(v / size) * size;
}

fn sampleTrail(pos: vec2<f32>) -> f32 {
  let w = f32(params.width);
  let h = f32(params.height);
  let gx = u32(wrapCoord(pos.x, w));
  let gy = u32(wrapCoord(pos.y, h));
  return trailIn[gy * params.width + gx];
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.agentCount) {
    return;
  }

  var a = agents[idx];
  let pos = a.xy;
  var angle = a.z;

  let fwd = sampleTrail(pos + vec2<f32>(cos(angle), sin(angle)) * params.sensorDist);
  let lft = sampleTrail(pos + vec2<f32>(cos(angle - params.sensorAngle), sin(angle - params.sensorAngle)) * params.sensorDist);
  let rgt = sampleTrail(pos + vec2<f32>(cos(angle + params.sensorAngle), sin(angle + params.sensorAngle)) * params.sensorDist);

  let rnd = hash01(idx * 1973u + params.frameTick * 9277u);
  if (fwd > lft && fwd > rgt) {
    // stay on course
  } else if (fwd < lft && fwd < rgt) {
    angle = angle + select(params.turnAngle, -params.turnAngle, rnd < 0.5);
  } else if (lft > rgt) {
    angle = angle - params.turnAngle;
  } else if (rgt > lft) {
    angle = angle + params.turnAngle;
  }

  let nextPos = vec2<f32>(
    wrapCoord(pos.x + cos(angle) * params.stepSize, f32(params.width)),
    wrapCoord(pos.y + sin(angle) * params.stepSize, f32(params.height)),
  );
  agents[idx] = vec4<f32>(nextPos, angle, 0.0);

  let cellIdx = u32(nextPos.y) * params.width + u32(nextPos.x);
  atomicAdd(&deposit[cellIdx], u32(params.depositFixed));
}`;

export const WGSL_PHYSARUM_DIFFUSE = `struct Uniforms {
  width: u32,
  height: u32,
  agentCount: u32,
  frameTick: u32,
  sensorAngle: f32,
  sensorDist: f32,
  turnAngle: f32,
  stepSize: f32,
  decay: f32,
  depositFixed: f32,
  foodActive: f32,
  foodX: f32,
  foodY: f32,
  foodRadius: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read> trailIn: array<f32>;
@group(0) @binding(2) var<storage, read_write> deposit: array<atomic<u32>>;
@group(0) @binding(3) var<storage, read_write> trailOut: array<f32>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= params.width || gid.y >= params.height) {
    return;
  }

  let w = i32(params.width);
  let h = i32(params.height);
  let x = i32(gid.x);
  let y = i32(gid.y);

  var sum: f32 = 0.0;
  for (var dy: i32 = -1; dy <= 1; dy = dy + 1) {
    let wy = (y + dy + h) % h;
    for (var dx: i32 = -1; dx <= 1; dx = dx + 1) {
      let wx = (x + dx + w) % w;
      sum = sum + trailIn[u32(wy * w + wx)];
    }
  }

  let idx = gid.y * params.width + gid.x;
  let added = f32(atomicExchange(&deposit[idx], 0u)) / 1024.0;
  let blurred = trailIn[idx] * 0.45 + (sum / 9.0) * 0.55;
  var nextVal = (blurred + added) * params.decay;

  if (params.foodActive > 0.5) {
    let fx = f32(gid.x) - params.foodX * f32(params.width);
    let fy = f32(gid.y) - params.foodY * f32(params.height);
    let dist = sqrt(fx * fx + fy * fy);
    if (dist <= params.foodRadius) {
      nextVal = nextVal + (1.0 - dist / max(1.0, params.foodRadius)) * 0.85 + 0.25;
    }
  }

  trailOut[idx] = clamp(nextVal, 0.0, 1.0);
}`;

export const WGSL_PHYSARUM_RENDER = `struct Uniforms {
  width: u32,
  height: u32,
  agentCount: u32,
  frameTick: u32,
  sensorAngle: f32,
  sensorDist: f32,
  turnAngle: f32,
  stepSize: f32,
  decay: f32,
  depositFixed: f32,
  foodActive: f32,
  foodX: f32,
  foodY: f32,
  foodRadius: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read> trail: array<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0),
  );
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  let fx = clamp(in.uv.x, 0.0, 0.9999) * f32(params.width - 1u);
  let fy = clamp(in.uv.y, 0.0, 0.9999) * f32(params.height - 1u);
  let x0 = u32(floor(fx));
  let y0 = u32(floor(fy));
  let x1 = min(x0 + 1u, params.width - 1u);
  let y1 = min(y0 + 1u, params.height - 1u);
  let tx = fx - f32(x0);
  let ty = fy - f32(y0);

  let v00 = trail[y0 * params.width + x0];
  let v10 = trail[y0 * params.width + x1];
  let v01 = trail[y1 * params.width + x0];
  let v11 = trail[y1 * params.width + x1];
  let v = clamp(mix(mix(v00, v10, tx), mix(v01, v11, tx), ty), 0.0, 1.0);

  let glow = pow(v, 0.72);
  let core = pow(v, 2.2);
  let col = vec3<f32>(
    (9.0 + glow * 55.0 + core * 185.0) / 255.0,
    (13.0 + glow * 212.0 + core * 30.0) / 255.0,
    (18.0 + glow * 150.0 + core * 65.0) / 255.0,
  );
  return vec4<f32>(col, 1.0);
}`;
