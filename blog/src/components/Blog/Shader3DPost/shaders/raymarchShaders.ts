export const RAYMARCH_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const RAYMARCH_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uSmoothK;
uniform int uMaxSteps;
uniform float uIridescence;
uniform vec2 uPointer;
uniform float uPointerActive;
uniform int uDebugMode; // 0: iridescent, 1: normals, 2: steps, 3: depth

float smin(float a, float b, float k) {
  float kk = max(k, 0.001);
  float h = clamp(0.5 + 0.5 * (b - a) / kk, 0.0, 1.0);
  return mix(b, a, h) - kk * h * (1.0 - h);
}

float sdSphere(vec3 p, float r) {
  return length(p) - r;
}

float mapScene(vec3 p) {
  float t = uTime * 0.72;
  float k = uSmoothK;

  // Core pulsing liquid drop
  float d = sdSphere(p - vec3(0.0, sin(t * 0.9) * 0.14, 0.0), 0.62);

  // Orbiting metaball cluster
  vec3 p1 = vec3(cos(t * 1.1) * 1.05, sin(t * 1.4) * 0.58, sin(t * 0.85) * 0.62);
  vec3 p2 = vec3(sin(t * 0.9 + 1.8) * 1.12, cos(t * 1.2) * 0.62, cos(t * 1.05) * 0.55);
  vec3 p3 = vec3(cos(t * 0.75 + 3.6) * 0.88, sin(t * 1.65 + 0.9) * 0.72, sin(t * 1.25 + 2.1) * 0.68);
  vec3 p4 = vec3(sin(t * 1.35 + 4.8) * 0.76, cos(t * 0.85 + 2.4) * 0.82, cos(t * 0.95 + 1.2) * 0.72);
  vec3 p5 = vec3(cos(t * 1.55 + 2.2) * 0.66, sin(t * 0.95 + 4.0) * 0.48, cos(t * 1.35 + 3.8) * 0.85);

  d = smin(d, sdSphere(p - p1, 0.46), k);
  d = smin(d, sdSphere(p - p2, 0.42), k);
  d = smin(d, sdSphere(p - p3, 0.38), k);
  d = smin(d, sdSphere(p - p4, 0.34), k);
  d = smin(d, sdSphere(p - p5, 0.31), k);

  // Interactive pointer-attracted metaball
  if (uPointerActive > 0.01) {
    vec3 cursorPos = vec3(uPointer.x * 1.45, uPointer.y * 0.95, 0.25);
    float dPointer = sdSphere(p - cursorPos, 0.38 * uPointerActive);
    d = smin(d, dPointer, k * 1.25);
  }

  return d;
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(0.0018, -0.0018);
  return normalize(
    e.xyy * mapScene(p + e.xyy) +
    e.yyx * mapScene(p + e.yyx) +
    e.yxy * mapScene(p + e.yxy) +
    e.xxx * mapScene(p + e.xxx)
  );
}

float calcAO(vec3 pos, vec3 nor) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.04 + 0.14 * float(i);
    float d = mapScene(pos + h * nor);
    occ += (h - d) * sca;
    sca *= 0.72;
  }
  return clamp(1.0 - 2.4 * occ, 0.12, 1.0);
}

// Thin-film optical interference iridescence
vec3 thinFilmIridescence(float cosTheta, float filmThickness) {
  // Optical path difference scaled across RGB wavelengths (650nm, 532nm, 460nm)
  float opd = 2.0 * 1.38 * filmThickness * cosTheta;
  vec3 wavelengths = vec3(0.65, 0.532, 0.46);
  vec3 phase = 6.2831853 * opd / wavelengths + vec3(0.0, 0.35, 0.7);
  return 0.5 + 0.5 * cos(phase);
}

vec3 sampleStudioEnv(vec3 R) {
  vec3 sky = mix(vec3(0.03, 0.04, 0.065), vec3(0.14, 0.18, 0.26), smoothstep(-0.4, 0.8, R.y));
  float strip1 = smoothstep(0.55, 0.94, dot(R, normalize(vec3(0.65, 0.65, 0.4))));
  float strip2 = smoothstep(0.6, 0.95, dot(R, normalize(vec3(-0.75, 0.25, 0.58))));
  float floorBounce = smoothstep(0.35, 0.9, dot(R, normalize(vec3(0.0, -0.85, 0.52))));
  return sky
    + vec3(1.0, 0.97, 0.93) * strip1 * 1.45
    + vec3(0.30, 0.86, 0.95) * strip2 * 0.92
    + vec3(0.14, 0.62, 0.48) * floorBounce * 0.42;
}

vec3 heatmapPalette(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.05, 0.04, 0.14);
  vec3 c1 = vec3(0.45, 0.09, 0.42);
  vec3 c2 = vec3(0.90, 0.30, 0.16);
  vec3 c3 = vec3(0.99, 0.86, 0.28);
  vec3 c4 = vec3(1.0, 0.99, 0.94);
  if (t < 0.25) return mix(c0, c1, t / 0.25);
  if (t < 0.55) return mix(c1, c2, (t - 0.25) / 0.30);
  if (t < 0.82) return mix(c2, c3, (t - 0.55) / 0.27);
  return mix(c3, c4, (t - 0.82) / 0.18);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / max(uResolution.y, 1.0);

  vec3 ro = vec3(0.0, 0.0, 4.15);
  vec3 rd = normalize(vec3(uv, -1.52));

  float t = 0.0;
  float maxDist = 10.0;
  bool hit = false;
  int stepsTaken = 0;

  for (int i = 0; i < 96; i++) {
    if (i >= uMaxSteps) break;
    stepsTaken = i + 1;
    vec3 p = ro + rd * t;
    float d = mapScene(p);
    if (d < 0.0018) {
      hit = true;
      break;
    }
    t += d;
    if (t > maxDist) break;
  }

  // Ray Step Heatmap renders across the whole viewport (miss rays glow along grazing silhouettes!)
  if (uDebugMode == 2) {
    float normSteps = float(stepsTaken) / max(float(uMaxSteps), 1.0);
    vec3 heat = heatmapPalette(pow(normSteps, 0.78));
    if (hit) {
      vec3 N = calcNormal(ro + rd * t);
      float contour = 1.0 - abs(dot(N, -rd));
      heat += vec3(0.22, 0.18, 0.1) * pow(contour, 2.5);
    }
    gl_FragColor = vec4(heat, 1.0);
    return;
  }

  // Subtle dark studio backdrop
  vec3 bg = mix(vec3(0.035, 0.04, 0.06), vec3(0.085, 0.1, 0.145), clamp(1.0 - length(uv) * 0.95, 0.0, 1.0));
  if (!hit) {
    if (uDebugMode == 3) {
      gl_FragColor = vec4(vec3(0.03, 0.035, 0.05), 1.0);
      return;
    }
    // Faint halo around near-miss silhouette
    float halo = pow(float(stepsTaken) / max(float(uMaxSteps), 1.0), 1.6);
    bg += vec3(0.08, 0.22, 0.24) * halo * 0.5;
    gl_FragColor = vec4(bg, 1.0);
    return;
  }

  vec3 pos = ro + rd * t;
  vec3 N = calcNormal(pos);
  vec3 V = -rd;

  if (uDebugMode == 1) {
    gl_FragColor = vec4(N * 0.5 + 0.5, 1.0);
    return;
  }

  if (uDebugMode == 3) {
    float depthNorm = 1.0 - clamp((t - 2.1) / 3.4, 0.0, 1.0);
    vec3 depthColor = mix(vec3(0.05, 0.08, 0.13), vec3(0.92, 0.98, 0.96), depthNorm);
    gl_FragColor = vec4(depthColor, 1.0);
    return;
  }

  // Iridescent Liquid Metal shading
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float ao = calcAO(pos, N);
  vec3 R = reflect(-V, N);
  vec3 env = sampleStudioEnv(R);

  // Metallic Fresnel (high base reflectance F0)
  float fresnel = 0.65 + 0.35 * pow(1.0 - NdotV, 4.0);
  vec3 irid = thinFilmIridescence(NdotV, uIridescence);
  vec3 filmTint = mix(vec3(0.88, 0.91, 0.96), mix(vec3(0.82), irid * 1.28, 0.72), clamp(uIridescence * 0.65, 0.0, 1.0));

  vec3 L1 = normalize(vec3(1.8, 2.2, 2.4));
  vec3 L2 = normalize(vec3(-2.1, -0.6, 1.5));
  float diff1 = max(dot(N, L1), 0.0);
  float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 84.0);
  float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 36.0);

  vec3 metalColor = env * filmTint * fresnel * ao;
  metalColor += vec3(0.16, 0.2, 0.28) * diff1 * ao;
  metalColor += vec3(1.0, 0.98, 0.96) * spec1 * 1.1;
  metalColor += irid * spec2 * 0.55;
  metalColor += irid * pow(1.0 - NdotV, 3.2) * 0.45 * clamp(uIridescence, 0.2, 1.5);

  // Filmic tone compression
  metalColor = metalColor / (metalColor + vec3(0.82));
  metalColor = pow(max(metalColor, vec3(0.0)), vec3(0.95));

  gl_FragColor = vec4(metalColor, 1.0);
}
`;
