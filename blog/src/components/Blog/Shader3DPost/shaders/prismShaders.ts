export const PRISM_BACKDROP_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PRISM_BACKDROP_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;
uniform float uTime;
uniform float uDarkMode;

float gridLine(vec2 coord, float width) {
  vec2 g = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.0005));
  float line = min(g.x, g.y);
  return 1.0 - smoothstep(0.0, width, line);
}

void main() {
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(1.85, 1.15);

  // Subtle architectural studio base gradient
  vec3 baseDark = mix(vec3(0.045, 0.055, 0.08), vec3(0.09, 0.11, 0.16), uv.y);
  vec3 baseLight = mix(vec3(0.11, 0.135, 0.19), vec3(0.18, 0.21, 0.28), uv.y);
  vec3 color = mix(baseLight, baseDark, uDarkMode);

  // Crisp optical calibration grid
  float fineGrid = gridLine(p * 12.0, 1.15);
  float majorGrid = gridLine(p * 3.0, 1.45);
  color += vec3(0.28, 0.34, 0.44) * fineGrid * 0.16;
  color += vec3(0.55, 0.68, 0.85) * majorGrid * 0.24;

  // High-contrast studio light strips & geometric accents behind the prism
  float drift = sin(uTime * 0.35) * 0.06;

  // Diagonal luminous cyan band
  float d1 = abs((p.x + p.y * 0.65) + 0.32 + drift);
  float band1 = smoothstep(0.12, 0.015, d1);
  color += vec3(0.12, 0.78, 0.96) * band1 * 0.88;

  // Opposite warm amber-coral band
  float d2 = abs((p.x - p.y * 0.55) - 0.34 - drift * 0.8);
  float band2 = smoothstep(0.11, 0.015, d2);
  color += vec3(0.98, 0.48, 0.28) * band2 * 0.84;

  // Crisp emerald center vertical architectural slit
  float slit = smoothstep(0.032, 0.005, abs(p.x - sin(uTime * 0.25) * 0.05))
    * smoothstep(0.52, 0.12, abs(p.y));
  color += vec3(0.16, 0.92, 0.62) * slit * 0.72;

  // Concentric optical target rings for unmistakable refraction bending
  float r = length(p);
  float ring1 = smoothstep(0.014, 0.002, abs(r - 0.36));
  float ring2 = smoothstep(0.012, 0.002, abs(r - 0.58));
  color += vec3(0.92, 0.95, 1.0) * (ring1 * 0.65 + ring2 * 0.38);

  // Subtle top studio softbox glow
  float glow = exp(-length(p - vec2(0.0, 0.48)) * 3.2);
  color += vec3(0.85, 0.92, 1.0) * glow * 0.26;

  // Edge vignette
  float vig = smoothstep(1.35, 0.35, length(p));
  color *= mix(0.62, 1.0, vig);

  gl_FragColor = vec4(color, 1.0);
}
`;

export const PRISM_GLASS_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vViewNormal;
varying vec3 vWorldPos;
varying vec3 vViewPos;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  vec4 mvPosition = viewMatrix * worldPosition;
  vViewPos = mvPosition.xyz;
  vViewNormal = normalize(normalMatrix * normal);

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const PRISM_GLASS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec3 vWorldNormal;
varying vec3 vViewNormal;
varying vec3 vWorldPos;
varying vec3 vViewPos;

uniform sampler2D uBackbuffer;
uniform vec2 uResolution;
uniform float uIor;
uniform float uDispersion;
uniform float uFresnelStrength;
uniform int uDebugView; // 0: glass, 1: normals, 2: fresnel

vec3 sampleStudioReflection(vec3 R) {
  // Procedural architectural softboxes
  vec3 base = mix(vec3(0.04, 0.06, 0.1), vec3(0.18, 0.24, 0.34), clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
  float keyBox = smoothstep(0.55, 0.92, dot(R, normalize(vec3(0.55, 0.72, 0.42))));
  float fillBox = smoothstep(0.62, 0.95, dot(R, normalize(vec3(-0.75, 0.35, 0.55))));
  float rimStrip = smoothstep(0.75, 0.98, dot(R, normalize(vec3(0.1, -0.55, 0.82))));
  return base
    + vec3(1.0, 0.98, 0.95) * keyBox * 1.15
    + vec3(0.32, 0.85, 1.0) * fillBox * 0.75
    + vec3(0.98, 0.56, 0.36) * rimStrip * 0.55;
}

vec2 clampScreenUv(vec2 uv) {
  return clamp(uv, vec2(0.002), vec2(0.998));
}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) {
    N = -N;
  }
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 VN = normalize(vViewNormal);
  if (!gl_FrontFacing) {
    VN = -VN;
  }
  vec3 VV = normalize(-vViewPos);

  float NdotV = clamp(dot(N, V), 0.0, 1.0);

  // Physical Schlick Fresnel from IOR
  float f0 = pow((uIor - 1.0) / (uIor + 1.0), 2.0);
  float fresnel = f0 + (1.0 - f0) * pow(1.0 - NdotV, 5.0);

  if (uDebugView == 1) {
    vec3 normalColor = N * 0.5 + 0.5;
    gl_FragColor = vec4(normalColor, 1.0);
    return;
  }

  if (uDebugView == 2) {
    float rim = clamp(fresnel * uFresnelStrength, 0.0, 1.0);
    vec3 mapColor = mix(vec3(0.04, 0.06, 0.1), vec3(0.18, 0.95, 0.72), pow(rim, 0.75));
    mapColor += vec3(0.95, 1.0, 0.98) * smoothstep(0.65, 1.0, rim) * 0.75;
    gl_FragColor = vec4(mapColor, 1.0);
    return;
  }

  vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));

  // Six-band spectral chromatic dispersion using Snell's Law in view space
  float refrStrength = 0.24 * (uIor - 1.0) / 1.3;
  float disp = uDispersion;

  vec3 rR = refract(-VV, VN, 1.0 / max(1.01, uIor - disp * 1.15));
  vec3 rY = refract(-VV, VN, 1.0 / max(1.01, uIor - disp * 0.55));
  vec3 rG = refract(-VV, VN, 1.0 / max(1.01, uIor));
  vec3 rC = refract(-VV, VN, 1.0 / max(1.01, uIor + disp * 0.55));
  vec3 rB = refract(-VV, VN, 1.0 / max(1.01, uIor + disp * 1.05));
  vec3 rV = refract(-VV, VN, 1.0 / max(1.01, uIor + disp * 1.55));

  vec3 cR = texture2D(uBackbuffer, clampScreenUv(screenUv + rR.xy * refrStrength)).rgb;
  vec3 cY = texture2D(uBackbuffer, clampScreenUv(screenUv + rY.xy * refrStrength)).rgb;
  vec3 cG = texture2D(uBackbuffer, clampScreenUv(screenUv + rG.xy * refrStrength)).rgb;
  vec3 cC = texture2D(uBackbuffer, clampScreenUv(screenUv + rC.xy * refrStrength)).rgb;
  vec3 cB = texture2D(uBackbuffer, clampScreenUv(screenUv + rB.xy * refrStrength)).rgb;
  vec3 cV = texture2D(uBackbuffer, clampScreenUv(screenUv + rV.xy * refrStrength)).rgb;

  // Spectral recombination preserving white balance when dispersion = 0
  float red   = (cR.r * 0.55 + cY.r * 0.30 + cV.r * 0.15);
  float green = (cY.g * 0.22 + cG.g * 0.56 + cC.g * 0.22);
  float blue  = (cC.b * 0.20 + cB.b * 0.55 + cV.b * 0.25);
  vec3 refracted = vec3(red, green, blue);

  // Subtle internal optical thickness absorption & caustic boost
  float edgeThickness = pow(1.0 - NdotV, 2.0);
  refracted *= mix(vec3(1.0), vec3(0.92, 0.97, 1.04), edgeThickness * 0.45);
  refracted *= 1.08;

  // Specular reflection & Fresnel rim
  vec3 R = reflect(-V, N);
  vec3 reflected = sampleStudioReflection(R);

  // Crisp key specular highlight
  vec3 L = normalize(vec3(1.8, 2.4, 2.6));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 96.0);

  // Subtle rainbow dispersion tint along grazing Fresnel edge
  vec3 prismRim = vec3(
    0.55 + 0.45 * sin(NdotV * 8.0 + 0.0),
    0.55 + 0.45 * sin(NdotV * 8.0 + 2.1),
    0.55 + 0.45 * sin(NdotV * 8.0 + 4.2)
  );

  float reflectionWeight = clamp(fresnel * uFresnelStrength, 0.0, 0.92);
  vec3 finalColor = mix(refracted, reflected, reflectionWeight);
  finalColor += prismRim * pow(1.0 - NdotV, 4.0) * disp * 2.2 * uFresnelStrength;
  finalColor += vec3(1.0, 0.99, 0.97) * spec * 0.85;

  gl_FragColor = vec4(finalColor, 1.0);
}
`;
