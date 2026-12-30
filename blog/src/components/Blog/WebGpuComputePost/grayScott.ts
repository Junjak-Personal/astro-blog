export type GrayScottPresetId = 'coral' | 'mitosis' | 'labyrinth' | 'spots';
export type GrayScottColormap = 'ink' | 'thermal' | 'bio';

export interface GrayScottParams {
  feed: number;
  kill: number;
  du: number;
  dv: number;
  dt: number;
}

export const GRAY_SCOTT_PRESETS: Record<GrayScottPresetId, { feed: number; kill: number }> = {
  coral: { feed: 0.0545, kill: 0.062 },
  mitosis: { feed: 0.0367, kill: 0.0649 },
  labyrinth: { feed: 0.029, kill: 0.057 },
  spots: { feed: 0.035, kill: 0.065 },
};

export const DEFAULT_GRAY_SCOTT_DIFFUSION = {
  du: 1.0,
  dv: 0.5,
  dt: 1.0,
} as const;

export const LAPLACIAN_WEIGHTS = {
  center: -1.0,
  orthogonal: 0.2,
  diagonal: 0.05,
} as const;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGrayScottBuffer(width: number, height: number): Float32Array {
  const buf = new Float32Array(width * height * 2);
  for (let i = 0; i < width * height; i++) {
    buf[i * 2] = 1.0;
    buf[i * 2 + 1] = 0.0;
  }
  return buf;
}

export function seedGrayScott(
  state: Float32Array,
  width: number,
  height: number,
  seed = 1337,
): void {
  const total = width * height;
  for (let i = 0; i < total; i++) {
    state[i * 2] = 1.0;
    state[i * 2 + 1] = 0.0;
  }

  const rand = mulberry32(seed);
  const stampDisc = (cx: number, cy: number, radius: number) => {
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= r2) {
          const x = (cx + dx + width) % width;
          const y = (cy + dy + height) % height;
          const idx = (y * width + x) * 2;
          state[idx] = 0.5 + (rand() - 0.5) * 0.04;
          state[idx + 1] = 0.28 + rand() * 0.05;
        }
      }
    }
  };

  // Seed a rich constellation of asymmetric clusters across the field so Turing branches fill the stage
  const coreRadius = Math.max(3, Math.floor(Math.min(width, height) * 0.055));
  stampDisc(Math.floor(width * 0.5), Math.floor(height * 0.5), coreRadius);

  const spots = 14;
  for (let s = 0; s < spots; s++) {
    const sx = Math.floor((0.14 + rand() * 0.72) * width);
    const sy = Math.floor((0.14 + rand() * 0.72) * height);
    const r = Math.max(3, Math.floor(coreRadius * (0.7 + rand() * 0.5)));
    stampDisc(sx, sy, r);
  }
}

export function paintGrayScott(
  state: Float32Array,
  width: number,
  height: number,
  normX: number,
  normY: number,
  radiusCells = 5,
): void {
  const cx = Math.floor(Math.max(0, Math.min(0.9999, normX)) * width);
  const cy = Math.floor(Math.max(0, Math.min(0.9999, normY)) * height);
  const r2 = radiusCells * radiusCells;
  for (let dy = -radiusCells; dy <= radiusCells; dy++) {
    for (let dx = -radiusCells; dx <= radiusCells; dx++) {
      if (dx * dx + dy * dy > r2)
        continue;
      const x = (cx + dx + width) % width;
      const y = (cy + dy + height) % height;
      const idx = (y * width + x) * 2;
      state[idx] = 0.5;
      state[idx + 1] = 0.32;
    }
  }
}

/**
 * Evaluates the 9-point isotropic Laplacian at cell (x, y) for both U and V channels.
 */
export function computeLaplacian9(
  src: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
): [number, number] {
  const xm = x === 0 ? width - 1 : x - 1;
  const xp = x === width - 1 ? 0 : x + 1;
  const ym = y === 0 ? height - 1 : y - 1;
  const yp = y === height - 1 ? 0 : y + 1;

  const rowM = ym * width;
  const rowC = y * width;
  const rowP = yp * width;

  const c = (rowC + x) * 2;
  const n = (rowM + x) * 2;
  const s = (rowP + x) * 2;
  const w = (rowC + xm) * 2;
  const e = (rowC + xp) * 2;
  const nw = (rowM + xm) * 2;
  const ne = (rowM + xp) * 2;
  const sw = (rowP + xm) * 2;
  const se = (rowP + xp) * 2;

  const lapU = src[c] * LAPLACIAN_WEIGHTS.center
    + (src[n] + src[s] + src[w] + src[e]) * LAPLACIAN_WEIGHTS.orthogonal
    + (src[nw] + src[ne] + src[sw] + src[se]) * LAPLACIAN_WEIGHTS.diagonal;

  const lapV = src[c + 1] * LAPLACIAN_WEIGHTS.center
    + (src[n + 1] + src[s + 1] + src[w + 1] + src[e + 1]) * LAPLACIAN_WEIGHTS.orthogonal
    + (src[nw + 1] + src[ne + 1] + src[sw + 1] + src[se + 1]) * LAPLACIAN_WEIGHTS.diagonal;

  return [lapU, lapV];
}

export function stepGrayScott(
  src: Float32Array,
  dst: Float32Array,
  width: number,
  height: number,
  params: GrayScottParams,
): void {
  const { feed, kill, du, dv, dt } = params;
  const fk = feed + kill;

  for (let y = 0; y < height; y++) {
    const ym = y === 0 ? height - 1 : y - 1;
    const yp = y === height - 1 ? 0 : y + 1;
    const rowM = ym * width;
    const rowC = y * width;
    const rowP = yp * width;

    for (let x = 0; x < width; x++) {
      const xm = x === 0 ? width - 1 : x - 1;
      const xp = x === width - 1 ? 0 : x + 1;

      const c = (rowC + x) * 2;
      const n = (rowM + x) * 2;
      const s = (rowP + x) * 2;
      const w = (rowC + xm) * 2;
      const e = (rowC + xp) * 2;
      const nw = (rowM + xm) * 2;
      const ne = (rowM + xp) * 2;
      const sw = (rowP + xm) * 2;
      const se = (rowP + xp) * 2;

      const u = src[c];
      const v = src[c + 1];

      const lapU = -u
        + (src[n] + src[s] + src[w] + src[e]) * 0.2
        + (src[nw] + src[ne] + src[sw] + src[se]) * 0.05;

      const lapV = -v
        + (src[n + 1] + src[s + 1] + src[w + 1] + src[e + 1]) * 0.2
        + (src[nw + 1] + src[ne + 1] + src[sw + 1] + src[se + 1]) * 0.05;

      const uvv = u * v * v;
      const nextU = u + (du * lapU - uvv + feed * (1.0 - u)) * dt;
      const nextV = v + (dv * lapV + uvv - fk * v) * dt;

      dst[c] = nextU < 0 ? 0 : nextU > 1 ? 1 : nextU;
      dst[c + 1] = nextV < 0 ? 0 : nextV > 1 ? 1 : nextV;
    }
  }
}

export function mapGrayScottColor(v: number, colormap: GrayScottColormap): [number, number, number] {
  const t = Math.max(0, Math.min(1, v * 2.4));

  if (colormap === 'ink') {
    // Deep zinc ground -> crisp emerald edge -> bright porcelain crest
    const r = Math.round(14 + t * t * 218);
    const g = Math.round(16 + (t ** 0.78) * 228);
    const b = Math.round(20 + (t ** 0.9) * 204);
    return [r, g, b];
  }

  if (colormap === 'thermal') {
    // Obsidian -> crimson -> amber -> warm ivory
    const r = Math.round(12 + Math.min(1, t * 1.65) * 240);
    const g = Math.round(10 + (t ** 1.45) * 214);
    const b = Math.round(20 + (t ** 2.4) * 165);
    return [r, g, b];
  }

  // bio: deep abyss -> emerald -> bioluminescent cyan
  const r = Math.round(7 + (t ** 1.9) * 135);
  const g = Math.round(18 + (t ** 0.72) * 224);
  const b = Math.round(24 + (t ** 0.85) * 192);
  return [r, g, b];
}

export function renderGrayScottToRgba(
  state: Float32Array,
  rgba: Uint8ClampedArray,
  colormap: GrayScottColormap,
): void {
  const cells = state.length >> 1;
  for (let i = 0; i < cells; i++) {
    const [r, g, b] = mapGrayScottColor(state[i * 2 + 1], colormap);
    const o = i * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = 255;
  }
}

export const WGSL_GRAY_SCOTT_COMPUTE = `struct Uniforms {
  width: u32,
  height: u32,
  feed: f32,
  kill: f32,
  du: f32,
  dv: f32,
  dt: f32,
  brushActive: f32,
  brushX: f32,
  brushY: f32,
  brushRadius: f32,
  colormap: u32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read> stateIn: array<vec2<f32>>;
@group(0) @binding(2) var<storage, read_write> stateOut: array<vec2<f32>>;

fn sampleCell(x: i32, y: i32) -> vec2<f32> {
  let w = i32(params.width);
  let h = i32(params.height);
  let wx = (x + w) % w;
  let wy = (y + h) % h;
  return stateIn[u32(wy * w + wx)];
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= params.width || gid.y >= params.height) {
    return;
  }

  let x = i32(gid.x);
  let y = i32(gid.y);
  let c = sampleCell(x, y);

  // 9-point isotropic Laplacian stencil
  let ortho = sampleCell(x - 1, y) + sampleCell(x + 1, y)
            + sampleCell(x, y - 1) + sampleCell(x, y + 1);
  let diag  = sampleCell(x - 1, y - 1) + sampleCell(x + 1, y - 1)
            + sampleCell(x - 1, y + 1) + sampleCell(x + 1, y + 1);
  let lap = -c + ortho * 0.2 + diag * 0.05;

  let u = c.x;
  let v = c.y;
  let uvv = u * v * v;

  var nextU = u + (params.du * lap.x - uvv + params.feed * (1.0 - u)) * params.dt;
  var nextV = v + (params.dv * lap.y + uvv - (params.feed + params.kill) * v) * params.dt;

  if (params.brushActive > 0.5) {
    let dx = f32(gid.x) - params.brushX * f32(params.width);
    let dy = f32(gid.y) - params.brushY * f32(params.height);
    if (dx * dx + dy * dy <= params.brushRadius * params.brushRadius) {
      nextU = 0.5;
      nextV = 0.32;
    }
  }

  let idx = gid.y * params.width + gid.x;
  stateOut[idx] = clamp(vec2<f32>(nextU, nextV), vec2<f32>(0.0), vec2<f32>(1.0));
}`;

export const WGSL_GRAY_SCOTT_RENDER = `struct Uniforms {
  width: u32,
  height: u32,
  feed: f32,
  kill: f32,
  du: f32,
  dv: f32,
  dt: f32,
  brushActive: f32,
  brushX: f32,
  brushY: f32,
  brushRadius: f32,
  colormap: u32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read> state: array<vec2<f32>>;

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

  let v00 = state[y0 * params.width + x0].y;
  let v10 = state[y0 * params.width + x1].y;
  let v01 = state[y1 * params.width + x0].y;
  let v11 = state[y1 * params.width + x1].y;
  let v = mix(mix(v00, v10, tx), mix(v01, v11, tx), ty);
  let t = clamp(v * 2.4, 0.0, 1.0);

  var col: vec3<f32>;
  if (params.colormap == 1u) {
    col = vec3<f32>(
      (12.0 + min(1.0, t * 1.65) * 240.0) / 255.0,
      (10.0 + pow(t, 1.45) * 214.0) / 255.0,
      (20.0 + pow(t, 2.4) * 165.0) / 255.0,
    );
  } else if (params.colormap == 2u) {
    col = vec3<f32>(
      (7.0 + pow(t, 1.9) * 135.0) / 255.0,
      (18.0 + pow(t, 0.72) * 224.0) / 255.0,
      (24.0 + pow(t, 0.85) * 192.0) / 255.0,
    );
  } else {
    col = vec3<f32>(
      (14.0 + t * t * 218.0) / 255.0,
      (16.0 + pow(t, 0.78) * 228.0) / 255.0,
      (20.0 + pow(t, 0.9) * 204.0) / 255.0,
    );
  }
  return vec4<f32>(col, 1.0);
}`;
