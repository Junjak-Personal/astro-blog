export type BoidsPointerMode = 'repel' | 'attract';

export interface BoidsParams {
  dt: number;
  perception: number;
  separationWeight: number;
  alignmentWeight: number;
  cohesionWeight: number;
  minSpeed: number;
  maxSpeed: number;
  pointerX: number;
  pointerY: number;
  /** Positive = attract, negative = repel, 0 = inactive */
  pointerStrength: number;
}

export const DEFAULT_BOIDS_PARAMS: Omit<BoidsParams, 'dt' | 'pointerX' | 'pointerY' | 'pointerStrength'> = {
  perception: 0.085,
  separationWeight: 1.45,
  alignmentWeight: 1.05,
  cohesionWeight: 0.95,
  minSpeed: 0.14,
  maxSpeed: 0.42,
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

/**
 * Initializes `count` boids packed as `[x, y, vx, vy]` in normalized `[0, 1)` space.
 */
export function initBoids(count: number, seed = 2026): Float32Array {
  const rand = mulberry32(seed);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const radius = 0.12 + rand() * 0.32;
    const x = (0.5 + Math.cos(angle) * radius + 1) % 1;
    const y = (0.5 + Math.sin(angle) * radius + 1) % 1;
    const speed = 0.2 + rand() * 0.14;
    const heading = angle + Math.PI * 0.5 + (rand() - 0.5) * 0.65;
    const o = i * 4;
    data[o] = x;
    data[o + 1] = y;
    data[o + 2] = Math.cos(heading) * speed;
    data[o + 3] = Math.sin(heading) * speed;
  }
  return data;
}

function wrapDelta(delta: number): number {
  if (delta > 0.5)
    return delta - 1.0;
  if (delta < -0.5)
    return delta + 1.0;
  return delta;
}

function wrapUnit(v: number): number {
  const r = v - Math.floor(v);
  return r >= 1.0 ? 0.0 : r;
}

export function stepBoids(
  src: Float32Array,
  dst: Float32Array,
  count: number,
  params: BoidsParams,
): void {
  const {
    dt,
    perception,
    separationWeight,
    alignmentWeight,
    cohesionWeight,
    minSpeed,
    maxSpeed,
    pointerX,
    pointerY,
    pointerStrength,
  } = params;

  const percSq = perception * perception;
  const sepRadius = perception * 0.42;
  const sepSq = sepRadius * sepRadius;
  const pointerRadius = 0.22;
  const pointerRadiusSq = pointerRadius * pointerRadius;

  for (let i = 0; i < count; i++) {
    const oi = i * 4;
    const px = src[oi];
    const py = src[oi + 1];
    let vx = src[oi + 2];
    let vy = src[oi + 3];

    let sepX = 0;
    let sepY = 0;
    let aliX = 0;
    let aliY = 0;
    let cohX = 0;
    let cohY = 0;
    let neighbors = 0;

    for (let j = 0; j < count; j++) {
      if (i === j)
        continue;
      const oj = j * 4;
      const dx = wrapDelta(src[oj] - px);
      const dy = wrapDelta(src[oj + 1] - py);
      const distSq = dx * dx + dy * dy;

      if (distSq > 0 && distSq < percSq) {
        neighbors += 1;
        aliX += src[oj + 2];
        aliY += src[oj + 3];
        cohX += dx;
        cohY += dy;

        if (distSq < sepSq) {
          const inv = 1.0 / Math.max(distSq, 1e-5);
          sepX -= dx * inv;
          sepY -= dy * inv;
        }
      }
    }

    let ax = 0;
    let ay = 0;

    if (neighbors > 0) {
      const invN = 1.0 / neighbors;
      ax += (aliX * invN - vx) * alignmentWeight * 2.4;
      ay += (aliY * invN - vy) * alignmentWeight * 2.4;
      ax += (cohX * invN) * cohesionWeight * 4.8;
      ay += (cohY * invN) * cohesionWeight * 4.8;
    }

    const sepMag = Math.hypot(sepX, sepY);
    if (sepMag > 1e-6) {
      ax += (sepX / sepMag) * separationWeight * 0.95;
      ay += (sepY / sepMag) * separationWeight * 0.95;
    }

    if (pointerStrength !== 0) {
      const dx = wrapDelta(pointerX - px);
      const dy = wrapDelta(pointerY - py);
      const distSq = dx * dx + dy * dy;
      if (distSq > 1e-6 && distSq < pointerRadiusSq) {
        const dist = Math.sqrt(distSq);
        const falloff = 1.0 - dist / pointerRadius;
        const force = pointerStrength * falloff * 2.8;
        ax += (dx / dist) * force;
        ay += (dy / dist) * force;
      }
    }

    vx += ax * dt;
    vy += ay * dt;

    const speed = Math.hypot(vx, vy);
    if (speed > maxSpeed) {
      const s = maxSpeed / speed;
      vx *= s;
      vy *= s;
    }
    else if (speed < minSpeed) {
      if (speed > 1e-6) {
        const s = minSpeed / speed;
        vx *= s;
        vy *= s;
      }
      else {
        vx = minSpeed;
        vy = 0;
      }
    }

    dst[oi] = wrapUnit(px + vx * dt);
    dst[oi + 1] = wrapUnit(py + vy * dt);
    dst[oi + 2] = vx;
    dst[oi + 3] = vy;
  }
}

export const WGSL_BOIDS_COMPUTE = `struct Boid {
  pos: vec2<f32>,
  vel: vec2<f32>,
};

struct Uniforms {
  count: u32,
  dt: f32,
  perception: f32,
  sepWeight: f32,
  aliWeight: f32,
  cohWeight: f32,
  pointerX: f32,
  pointerY: f32,
  pointerStrength: f32,
  aspect: f32,
  minSpeed: f32,
  maxSpeed: f32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read> boidsIn: array<Boid>;
@group(0) @binding(2) var<storage, read_write> boidsOut: array<Boid>;

fn wrapDelta(d: vec2<f32>) -> vec2<f32> {
  return d - round(d);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= params.count) {
    return;
  }

  let selfBoid = boidsIn[i];
  let percSq = params.perception * params.perception;
  let sepR = params.perception * 0.42;
  let sepSq = sepR * sepR;

  var sep = vec2<f32>(0.0);
  var ali = vec2<f32>(0.0);
  var coh = vec2<f32>(0.0);
  var neighbors: u32 = 0u;

  for (var j: u32 = 0u; j < params.count; j = j + 1u) {
    if (j == i) { continue; }
    let other = boidsIn[j];
    let diff = wrapDelta(other.pos - selfBoid.pos);
    let distSq = dot(diff, diff);

    if (distSq > 0.0 && distSq < percSq) {
      neighbors = neighbors + 1u;
      ali = ali + other.vel;
      coh = coh + diff;
      if (distSq < sepSq) {
        sep = sep - diff / max(distSq, 1e-5);
      }
    }
  }

  var acc = vec2<f32>(0.0);
  if (neighbors > 0u) {
    let invN = 1.0 / f32(neighbors);
    acc = acc + (ali * invN - selfBoid.vel) * params.aliWeight * 2.4;
    acc = acc + (coh * invN) * params.cohWeight * 4.8;
  }

  let sepLen = length(sep);
  if (sepLen > 1e-6) {
    acc = acc + (sep / sepLen) * params.sepWeight * 0.95;
  }

  if (abs(params.pointerStrength) > 1e-4) {
    let pDiff = wrapDelta(vec2<f32>(params.pointerX, params.pointerY) - selfBoid.pos);
    let pDist = length(pDiff);
    let pRad = 0.22;
    if (pDist > 1e-4 && pDist < pRad) {
      let falloff = 1.0 - pDist / pRad;
      acc = acc + (pDiff / pDist) * params.pointerStrength * falloff * 2.8;
    }
  }

  var vel = selfBoid.vel + acc * params.dt;
  let spd = length(vel);
  if (spd > params.maxSpeed) {
    vel = vel * (params.maxSpeed / spd);
  } else if (spd < params.minSpeed) {
    vel = select(vec2<f32>(params.minSpeed, 0.0), vel * (params.minSpeed / spd), spd > 1e-6);
  }

  let pos = fract(selfBoid.pos + vel * params.dt + vec2<f32>(1.0));
  boidsOut[i] = Boid(pos, vel);
}`;

export const WGSL_BOIDS_RENDER = `struct Boid {
  pos: vec2<f32>,
  vel: vec2<f32>,
};

struct Uniforms {
  count: u32,
  dt: f32,
  perception: f32,
  sepWeight: f32,
  aliWeight: f32,
  cohWeight: f32,
  pointerX: f32,
  pointerY: f32,
  pointerStrength: f32,
  aspect: f32,
  minSpeed: f32,
  maxSpeed: f32,
};

@group(0) @binding(0) var<uniform> params: Uniforms;
@group(0) @binding(1) var<storage, read> boids: array<Boid>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) color: vec3<f32>,
};

@vertex
fn vsMain(
  @builtin(vertex_index) vid: u32,
  @builtin(instance_index) iid: u32,
) -> VsOut {
  let b = boids[iid];
  let angle = atan2(b.vel.y, b.vel.x);
  let c = cos(angle);
  let s = sin(angle);

  var tri = array<vec2<f32>, 3>(
    vec2<f32>(0.014, 0.0),
    vec2<f32>(-0.009, 0.0055),
    vec2<f32>(-0.009, -0.0055),
  );
  let local = tri[vid];
  let rot = vec2<f32>(local.x * c - local.y * s, local.x * s + local.y * c);
  let world = vec2<f32>(b.pos.x * 2.0 - 1.0, 1.0 - b.pos.y * 2.0);
  let scaled = vec2<f32>(rot.x / max(params.aspect, 0.5), -rot.y);

  let speedRatio = clamp((length(b.vel) - params.minSpeed) / max(params.maxSpeed - params.minSpeed, 0.01), 0.0, 1.0);
  let col = mix(vec3<f32>(0.06, 0.73, 0.51), vec3<f32>(0.38, 0.90, 0.96), speedRatio);

  var out: VsOut;
  out.pos = vec4<f32>(world + scaled, 0.0, 1.0);
  out.color = col;
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  return vec4<f32>(in.color, 1.0);
}`;
