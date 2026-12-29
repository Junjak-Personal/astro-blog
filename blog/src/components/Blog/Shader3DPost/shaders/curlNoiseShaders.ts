export const CURL_PARTICLE_VERTEX_SHADER = /* glsl */ `
attribute float aSpeed;
attribute float aSeed;

uniform float uPixelRatio;

varying float vSpeed;
varying float vSeed;
varying float vDepthFade;

void main() {
  vSpeed = aSpeed;
  vSeed = aSeed;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(-mvPosition.z, 0.8);
  vDepthFade = clamp(1.25 - dist * 0.13, 0.28, 1.0);

  float baseSize = mix(3.4, 7.2, aSeed * 0.5 + aSpeed * 0.5);
  gl_PointSize = clamp(baseSize * uPixelRatio * (5.2 / dist), 2.2, 16.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const CURL_PARTICLE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying float vSpeed;
varying float vSeed;
varying float vDepthFade;

// OKLCH-inspired perceptually balanced speed ramp (cobalt -> emerald/cyan -> amber/coral)
vec3 speedPalette(float s, float seed) {
  float t = clamp(s + (seed - 0.5) * 0.14, 0.0, 1.0);
  vec3 cSlow = vec3(0.18, 0.36, 0.92);
  vec3 cMid  = vec3(0.10, 0.85, 0.66);
  vec3 cFast = vec3(0.98, 0.62, 0.24);
  vec3 cPeak = vec3(1.00, 0.88, 0.72);

  if (t < 0.45) return mix(cSlow, cMid, t / 0.45);
  if (t < 0.80) return mix(cMid, cFast, (t - 0.45) / 0.35);
  return mix(cFast, cPeak, (t - 0.80) / 0.20);
}

void main() {
  vec2 centered = gl_PointCoord - 0.5;
  float r2 = dot(centered, centered);
  if (r2 > 0.25) discard;

  float core = exp(-r2 * 14.0);
  float halo = exp(-r2 * 4.8) * 0.62;
  float alpha = clamp((core + halo) * vDepthFade * 0.96, 0.0, 1.0);

  vec3 color = speedPalette(vSpeed, vSeed);
  color += vec3(0.32, 0.36, 0.40) * core * 0.55;

  gl_FragColor = vec4(color * alpha, alpha);
}
`;
