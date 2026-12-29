export const ORGANIC_SPHERE_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uDisplacement;
uniform vec3 uRippleOrigin;
uniform float uRippleAge;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vElevation;

// Compact 3D Simplex Noise (Ashima / Gustavson)
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float evalDisplacement(vec3 dir) {
  vec3 p = dir * 1.45 + vec3(uTime * 0.26, uTime * 0.19, -uTime * 0.21);
  float fbm = snoise(p) * 0.62 + snoise(p * 2.15 + 4.3) * 0.28 + snoise(p * 4.2 - 2.7) * 0.10;

  // Damped concentric ripple triggered by pointer interaction
  float ripple = 0.0;
  if (uRippleAge < 4.5) {
    float dist = distance(dir, normalize(uRippleOrigin));
    float wave = sin(dist * 18.0 - uRippleAge * 9.5);
    float envelope = exp(-uRippleAge * 1.35) * exp(-dist * 2.2);
    ripple = wave * envelope * 0.28;
  }

  return fbm * uDisplacement + ripple;
}

void main() {
  vec3 dir = normalize(position);
  float disp = evalDisplacement(dir);
  vec3 displaced = position + dir * disp;

  // Tangent-plane finite difference normal reconstruction
  vec3 up = abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangent = normalize(cross(up, dir));
  vec3 bitangent = normalize(cross(dir, tangent));

  float eps = 0.018;
  vec3 dirT = normalize(dir + tangent * eps);
  vec3 dirB = normalize(dir + bitangent * eps);
  vec3 posT = dirT * (length(position) + evalDisplacement(dirT));
  vec3 posB = dirB * (length(position) + evalDisplacement(dirB));
  vec3 approxNormal = normalize(cross(posT - displaced, posB - displaced));
  if (dot(approxNormal, dir) < 0.0) {
    approxNormal = -approxNormal;
  }

  vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * approxNormal);
  vElevation = disp;

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const ORGANIC_SPHERE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vElevation;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);

  vec3 Lkey = normalize(vec3(2.2, 2.5, 2.1));
  vec3 Lfill = normalize(vec3(-2.4, -0.4, 1.5));
  vec3 Lrim = normalize(vec3(-0.3, 1.6, -2.2));

  float diffKey = max(dot(N, Lkey), 0.0);
  float diffFill = max(dot(N, Lfill), 0.0);
  float specKey = pow(max(dot(N, normalize(Lkey + V)), 0.0), 72.0);
  float specFill = pow(max(dot(N, normalize(Lfill + V)), 0.0), 28.0);
  float fresnel = pow(1.0 - NdotV, 3.2);
  float rimBack = pow(max(dot(N, Lrim), 0.0), 2.0);

  // Elevation-driven material tint (deep slate troughs -> emerald/cobalt ridges)
  float crest = smoothstep(-0.22, 0.28, vElevation);
  vec3 baseAlbedo = mix(vec3(0.08, 0.14, 0.25), vec3(0.16, 0.72, 0.60), crest);
  baseAlbedo = mix(baseAlbedo, vec3(0.96, 0.60, 0.34), smoothstep(0.16, 0.36, vElevation) * 0.55);

  vec3 color = baseAlbedo * (0.18 + diffKey * 0.85 + diffFill * 0.32);
  color += vec3(1.0, 0.98, 0.95) * specKey * 1.15;
  color += vec3(0.32, 0.85, 1.0) * specFill * 0.42;
  color += vec3(0.26, 0.95, 0.76) * fresnel * 0.92;
  color += vec3(0.95, 0.52, 0.34) * rimBack * fresnel * 0.55;

  gl_FragColor = vec4(color, 1.0);
}
`;

export const POST_PROCESS_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const POST_PROCESS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform sampler2D uSceneTex;
uniform vec2 uResolution;
uniform int uStyle; // 0: gloss, 1: bayer, 2: halftone, 3: crt
uniform float uPixelScale;
uniform float uAberration;
uniform float uSplit;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// 4x4 Ordered Bayer threshold matrix in [0, 1)
float bayer4x4(vec2 p) {
  vec2 m = mod(floor(p), 4.0);
  int x = int(m.x);
  int y = int(m.y);
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

vec3 sampleCA(vec2 uv, float strength) {
  vec2 dir = uv - 0.5;
  vec2 shift = dir * strength * 0.022;
  float r = texture2D(uSceneTex, clamp(uv + shift, vec2(0.001), vec2(0.999))).r;
  float g = texture2D(uSceneTex, clamp(uv, vec2(0.001), vec2(0.999))).g;
  float b = texture2D(uSceneTex, clamp(uv - shift, vec2(0.001), vec2(0.999))).b;
  return vec3(r, g, b);
}

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float halftoneDot(vec2 fragCoord, float angle, float scale, float intensity) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 rot = mat2(c, -s, s, c) * fragCoord;
  vec2 cell = (fract(rot / scale) - 0.5) * 2.0;
  float dist = length(cell);
  float radius = sqrt(clamp(intensity, 0.0, 1.0)) * 1.18;
  return 1.0 - smoothstep(radius - 0.16, radius + 0.16, dist);
}

void main() {
  vec3 raw = texture2D(uSceneTex, vUv).rgb;

  // Left of split divider shows clean raw FBO render
  if (vUv.x < uSplit) {
    gl_FragColor = vec4(acesFilmic(raw), 1.0);
    return;
  }

  vec2 fragCoord = vUv * uResolution;

  if (uStyle == 0) {
    // Clean Rim Gloss: filmic boost + crisp micro-aberration + studio vignette
    vec3 col = sampleCA(vUv, uAberration * 0.75);
    col = acesFilmic(col * 1.18);
    float vig = smoothstep(0.92, 0.25, length(vUv - 0.5));
    col *= mix(0.76, 1.05, vig);
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  if (uStyle == 1) {
    // Ordered Bayer Dither on quantized luminance + tri-tone ink/emerald/ivory palette
    float cell = max(uPixelScale, 1.0);
    vec2 blockCoord = floor(fragCoord / cell);
    vec2 sampleUv = (blockCoord + 0.5) * cell / uResolution;
    vec3 sampled = sampleCA(sampleUv, uAberration);
    float lum = clamp((luma(sampled) - 0.055) * 1.38, 0.0, 1.0);
    float threshold = bayer4x4(blockCoord);

    vec3 ink = vec3(0.035, 0.048, 0.075);
    vec3 accent = vec3(0.10, 0.84, 0.62);
    vec3 ivory = vec3(0.95, 0.97, 0.96);

    vec3 dithered;
    if (lum < 0.5) {
      float t = lum * 2.0;
      dithered = t > threshold ? accent : ink;
    } else {
      float t = (lum - 0.5) * 2.0;
      dithered = t > threshold ? ivory : accent;
    }

    // Subtle RGB fringe when aberration is turned up
    if (uAberration > 0.05) {
      vec3 fringe = sampleCA(sampleUv, uAberration * 1.4);
      dithered = mix(dithered, dithered * (0.7 + fringe * 0.75), uAberration * 0.45);
    }

    gl_FragColor = vec4(dithered, 1.0);
    return;
  }

  if (uStyle == 2) {
    // Chromatic Halftone: rotated per-channel screen angles
    float dotScale = max(uPixelScale * 1.65, 3.0);
    vec3 sampled = acesFilmic(sampleCA(vUv, uAberration * 1.15) * 1.15);

    float dR = halftoneDot(fragCoord, 0.2618, dotScale, sampled.r); // 15 deg
    float dG = halftoneDot(fragCoord, 1.3090, dotScale, sampled.g); // 75 deg
    float dB = halftoneDot(fragCoord, 0.7854, dotScale, sampled.b); // 45 deg

    vec3 paper = vec3(0.045, 0.055, 0.085);
    vec3 dots = vec3(
      dR * 0.98 + dG * 0.05,
      dG * 0.95 + dB * 0.12,
      dB * 0.98 + dR * 0.08
    );
    vec3 result = mix(paper, dots, max(max(dR, dG), dB));
    gl_FragColor = vec4(result, 1.0);
    return;
  }

  // Style 3: Scanline CRT + Barrel Curvature + Chromatic Aberration
  vec2 centered = vUv * 2.0 - 1.0;
  float r2 = dot(centered, centered);
  vec2 warpedUv = centered * (1.0 + r2 * 0.09) * 0.5 + 0.5;

  if (warpedUv.x < 0.0 || warpedUv.x > 1.0 || warpedUv.y < 0.0 || warpedUv.y > 1.0) {
    gl_FragColor = vec4(vec3(0.02, 0.025, 0.035), 1.0);
    return;
  }

  vec3 crtCol = acesFilmic(sampleCA(warpedUv, 0.55 + uAberration * 1.45) * 1.25);

  float lineFreq = max(1.0, uResolution.y / max(uPixelScale * 0.65, 1.5));
  float scanline = 0.76 + 0.24 * sin(warpedUv.y * lineFreq * 3.14159);
  float grille = 0.9 + 0.1 * sin(fragCoord.x * 1.8);
  float mask = smoothstep(1.45, 0.45, length(centered));

  crtCol *= scanline * grille * mix(0.55, 1.08, mask);
  crtCol += vec3(0.015, 0.04, 0.035) * mask;

  gl_FragColor = vec4(crtCol, 1.0);
}
`;
