export type FxQuality = 'high' | 'medium' | 'off';
export type LightingDebugMode = 'lit' | 'albedo' | 'normal' | 'emission';
export type ColorInput = readonly [number, number, number] | string;

export interface PixelLight {
  x: number;
  y: number;
  radius: number;
  color: ColorInput;
  intensity: number;
  z?: number;
  flickerSpeed?: number;
  flickerAmp?: number;
  phase?: number;
}

export interface ReflectionBandConfig {
  enabled: boolean;
  horizonY: number;
  height: number;
  opacity?: number;
  rippleAmp?: number;
  rippleSpeed?: number;
  reflectionScale?: number;
}

export interface PixelLightingScene {
  lights: readonly PixelLight[];
  normalCanvas?: HTMLCanvasElement | null;
  emissionCanvas?: HTMLCanvasElement | null;
  normalStrength?: number;
  specularStrength?: number;
  specularPower?: number;
  lightHeight?: number;
  emissionBoost?: number;
  debugMode?: LightingDebugMode;
  ditherStrength?: number;
  ditherSteps?: number;
  bloomThreshold?: number;
  bloomIntensity?: number;
  ambientColor?: ColorInput;
  ambientStrength?: number;
  vignetteStrength?: number;
  scanlineIntensity?: number;
  chromaticAberration?: number;
  highlightRolloff?: number;
  reflection?: ReflectionBandConfig;
}

const MAX_POINT_LIGHTS = 16;
const EMPTY_NORMAL_PIXEL = new Uint8Array([128, 128, 255, 0]);
const EMPTY_EMISSION_PIXEL = new Uint8Array([0, 0, 0, 0]);

const VERTEX_SHADER = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uStageTex;
uniform sampler2D uNormalTex;
uniform sampler2D uEmissionTex;
uniform vec2 uResolution;
uniform float uTime;
uniform int uQualityMode;
uniform int uLightCount;
uniform vec4 uLightPosRadius[16];
uniform vec4 uLightColorFlicker[16];
uniform vec2 uLightFlickerTiming[16];
uniform float uLightZ[16];
uniform vec4 uAmbient;
uniform vec2 uDitherParams;
uniform vec2 uBloomParams;
uniform vec4 uReflectionBand;
uniform vec2 uReflectionAnim;
uniform vec4 uPostFx;
uniform vec4 uNormalParams;
uniform int uHasNormalMap;
uniform int uHasEmissionMap;
uniform int uDebugMode;

float bayer4x4(ivec2 p) {
  int x = p.x & 3;
  int y = p.y & 3;
  int x0 = x & 1;
  int y0 = y & 1;
  int x1 = (x >> 1) & 1;
  int y1 = (y >> 1) & 1;
  int v = ((x0 ^ y0) << 3) | (y0 << 2) | ((x1 ^ y1) << 1) | y1;
  return (float(v) + 0.5) / 16.0;
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 sampleStage(vec2 uv) {
  return texture(uStageTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
}

void main() {
  vec4 raw = texture(uStageTex, vUv);
  vec4 normalSample = (uHasNormalMap == 1) ? texture(uNormalTex, vUv) : vec4(0.5, 0.5, 1.0, 0.0);
  vec4 emissionSample = (uHasEmissionMap == 1) ? texture(uEmissionTex, vUv) : vec4(0.0);

  bool hasPixelNormal = (uHasNormalMap == 1 && normalSample.a > 0.05);
  float normalStrength = max(uNormalParams.x, 0.0);
  vec3 N = vec3(0.0, 0.0, 1.0);
  if (hasPixelNormal) {
    vec3 rawN = normalize(vec3(normalSample.rg * 2.0 - 1.0, max(normalSample.b * 2.0 - 1.0, 0.05)));
    N = normalize(vec3(rawN.xy * normalStrength, mix(1.0, rawN.z, min(normalStrength, 1.0))));
  }

  if (uDebugMode == 1) {
    fragColor = raw;
    return;
  }
  if (uDebugMode == 2) {
    if (uHasNormalMap == 1) {
      fragColor = hasPixelNormal ? vec4(N * 0.5 + 0.5, 1.0) : vec4(0.04, 0.06, 0.11, 1.0);
    } else {
      fragColor = vec4(0.5, 0.5, 1.0, 1.0);
    }
    return;
  }
  if (uDebugMode == 3) {
    vec3 em = (uHasEmissionMap == 1)
      ? clamp(emissionSample.rgb * emissionSample.a * uNormalParams.w, 0.0, 1.0)
      : vec3(0.0);
    fragColor = vec4(em, 1.0);
    return;
  }

  if (uQualityMode <= 0) {
    fragColor = raw;
    return;
  }

  vec2 res = max(uResolution, vec2(1.0));
  vec2 texel = 1.0 / res;
  ivec2 px = ivec2(floor(vUv * res));
  vec2 fragPx = vec2(px) + vec2(0.5);
  float dither = bayer4x4(px);
  float ditherStrength = clamp(uDitherParams.x, 0.0, 1.0);
  float ditherSteps = max(uDitherParams.y, 2.0);

  vec3 base = raw.rgb;
  if (uQualityMode >= 2 && uPostFx.x > 0.001) {
    vec2 centered = vUv - vec2(0.5);
    float edgeW = clamp(dot(centered, centered) * 3.2, 0.0, 1.0);
    vec2 ca = centered * texel * uPostFx.x * edgeW * 2.0;
    base.r = sampleStage(vUv + ca).r;
    base.b = sampleStage(vUv - ca).b;
  }

  vec3 lit = hasPixelNormal
    ? base * mix(vec3(1.0), vec3(0.14) + uAmbient.rgb * 0.72, uAmbient.a)
    : mix(base, base * (0.82 + uAmbient.rgb * 0.44), uAmbient.a);

  int maxL = (uQualityMode >= 2) ? min(uLightCount, 16) : min(uLightCount, 10);
  vec3 accum = vec3(0.0);
  vec3 specAccum = vec3(0.0);
  float invMaxDim = 1.0 / max(res.x, res.y);
  float specStrength = max(uNormalParams.y, 0.0);
  float specPower = max(uNormalParams.z, 1.0);

  for (int i = 0; i < 16; i++) {
    if (i >= maxL) break;
    vec4 pr = uLightPosRadius[i];
    vec4 cf = uLightColorFlicker[i];
    vec2 ft = uLightFlickerTiming[i];
    float rad = max(pr.z, 1.0);
    float dist = length(fragPx - pr.xy);
    if (dist >= rad) continue;
    float n = 1.0 - dist / rad;
    float smoothFalloff = n * n;
    float flk = 1.0 + cf.a * sin(uTime * ft.x + ft.y);
    float lightWeight = pr.w * max(flk, 0.0);

    if (hasPixelNormal) {
      vec2 delta = vec2(pr.x - fragPx.x, fragPx.y - pr.y) * invMaxDim;
      vec3 L = normalize(vec3(delta, max(uLightZ[i], 0.02)));
      float ndl = max(dot(N, L), 0.0);
      float smoothDiff = smoothFalloff * ndl;
      float quantDiff = clamp(floor(smoothDiff * ditherSteps + dither) / ditherSteps, 0.0, 1.0);
      float diffTerm = mix(smoothDiff, quantDiff, ditherStrength);
      accum += cf.rgb * (diffTerm * lightWeight);

      if (specStrength > 0.001 && ndl > 0.0) {
        vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
        float rawSpec = pow(max(dot(N, H), 0.0), specPower) * specStrength;
        float smoothSpec = smoothFalloff * rawSpec;
        float quantSpec = clamp(floor(smoothSpec * ditherSteps + dither) / ditherSteps, 0.0, 1.0);
        float specTerm = mix(smoothSpec, quantSpec, ditherStrength);
        specAccum += cf.rgb * (specTerm * lightWeight);
      }
    } else {
      float quantizedFalloff = clamp(floor(smoothFalloff * ditherSteps + dither) / ditherSteps, 0.0, 1.0);
      float falloff = mix(smoothFalloff, quantizedFalloff, ditherStrength);
      accum += cf.rgb * (falloff * lightWeight);
    }
  }

  float baseLum = luma(base);
  if (hasPixelNormal) {
    lit += base * accum * 0.98 + accum * (0.03 + 0.05 * smoothstep(0.06, 0.55, baseLum)) + specAccum * 0.85;
  } else {
    lit += base * accum * 0.42 + accum * (0.045 + 0.075 * smoothstep(0.06, 0.55, baseLum));
  }

  if (uHasEmissionMap == 1 && emissionSample.a > 0.005) {
    lit += emissionSample.rgb * (emissionSample.a * uNormalParams.w);
  }

  if (uBloomParams.y > 0.001) {
    vec3 glowSum = vec3(0.0);
    vec2 offs[8] = vec2[8](
      vec2(-2.0, 0.0), vec2(2.0, 0.0), vec2(0.0, -2.0), vec2(0.0, 2.0),
      vec2(-2.0, -2.0), vec2(2.0, -2.0), vec2(-2.0, 2.0), vec2(2.0, 2.0)
    );
    int taps = (uQualityMode >= 2) ? 8 : 4;
    for (int j = 0; j < 8; j++) {
      if (j >= taps) break;
      vec2 sUv = clamp(vUv + offs[j] * texel, vec2(0.0), vec2(1.0));
      vec3 s = texture(uStageTex, sUv).rgb;
      if (uHasEmissionMap == 1) {
        vec4 emS = texture(uEmissionTex, sUv);
        s += emS.rgb * (emS.a * uNormalParams.w);
      }
      glowSum += s * max(luma(s) - uBloomParams.x, 0.0);
    }
    vec3 bloom = (glowSum / float(taps)) * uBloomParams.y;
    float bSteps = max(ditherSteps + 2.0, 4.0);
    float bSmooth = clamp(luma(bloom), 0.0, 1.0);
    float bDither = clamp(floor(bSmooth * bSteps + dither) / bSteps, 0.0, 1.0);
    float bWeight = mix(bSmooth, bDither, ditherStrength);
    lit += bloom * (0.45 + 0.55 * bWeight);
  }

  float rTop = uReflectionBand.x;
  float rBot = uReflectionBand.y;
  float rOpacity = uReflectionBand.z * ((uQualityMode >= 2) ? 1.0 : 0.68);
  float rRipple = uReflectionBand.w;
  if (rOpacity > 0.001 && rBot > rTop && vUv.y >= rTop && vUv.y <= rBot) {
    float bt = (vUv.y - rTop) / max(rBot - rTop, 0.0001);
    float rip = floor(sin(uTime * uReflectionAnim.x + float(px.y) * 0.85) * rRipple + 0.5);
    vec2 rUv = vec2(
      clamp(vUv.x + rip * texel.x, 0.0, 1.0),
      clamp(rTop - (vUv.y - rTop) * uReflectionAnim.y, 0.0, 1.0)
    );
    vec3 rc = sampleStage(rUv);
    float atten = pow(1.0 - bt, 1.45) * smoothstep(0.22, 0.88, luma(rc)) * rOpacity;
    float dMask = mix(1.0, step(dither * 0.85, atten + 0.12), ditherStrength);
    lit += rc * atten * (0.55 + 0.45 * dMask);
  }

  if (uPostFx.z > 0.001) {
    vec2 vc = vUv - vec2(0.5);
    float vDist = dot(vc, vc) * 2.4;
    float vRaw = clamp(1.0 - vDist * uPostFx.z, 0.0, 1.0);
    float vStep = clamp(floor(vRaw * ditherSteps + dither) / ditherSteps, 0.0, 1.0);
    lit *= mix(vRaw, vStep, ditherStrength * 0.35);
  }

  if (uPostFx.w > 0.001) {
    lit = lit / (1.0 + max(lit - vec3(0.86), vec3(0.0)) * uPostFx.w);
  }

  if (uQualityMode >= 2 && uPostFx.y > 0.001) {
    lit *= 1.0 - uPostFx.y * (0.5 + 0.5 * sin(vUv.y * res.y * 3.14159265));
  }

  fragColor = vec4(clamp(lit, 0.0, 1.0), raw.a);
}`;

interface UniformLocations {
  uStageTex: WebGLUniformLocation | null;
  uNormalTex: WebGLUniformLocation | null;
  uEmissionTex: WebGLUniformLocation | null;
  uResolution: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uQualityMode: WebGLUniformLocation | null;
  uLightCount: WebGLUniformLocation | null;
  uLightPosRadius: WebGLUniformLocation | null;
  uLightColorFlicker: WebGLUniformLocation | null;
  uLightFlickerTiming: WebGLUniformLocation | null;
  uLightZ: WebGLUniformLocation | null;
  uAmbient: WebGLUniformLocation | null;
  uDitherParams: WebGLUniformLocation | null;
  uBloomParams: WebGLUniformLocation | null;
  uReflectionBand: WebGLUniformLocation | null;
  uReflectionAnim: WebGLUniformLocation | null;
  uPostFx: WebGLUniformLocation | null;
  uNormalParams: WebGLUniformLocation | null;
  uHasNormalMap: WebGLUniformLocation | null;
  uHasEmissionMap: WebGLUniformLocation | null;
  uDebugMode: WebGLUniformLocation | null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value))
    return 0;
  return Math.max(0, Math.min(1, value));
}

function clampRange(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value))
    return fallback;
  return Math.max(min, Math.min(max, value));
}

function parseColor(input: ColorInput): [number, number, number] {
  if (Array.isArray(input)) {
    return [clamp01(input[0] ?? 0), clamp01(input[1] ?? 0), clamp01(input[2] ?? 0)];
  }
  if (typeof input !== 'string')
    return [1, 1, 1];
  const hex = input.trim().replace(/^#/, '');
  if (hex.length === 3) {
    const r = Number.parseInt(hex[0] + hex[0], 16);
    const g = Number.parseInt(hex[1] + hex[1], 16);
    const b = Number.parseInt(hex[2] + hex[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b))
      return [r / 255, g / 255, b / 255];
  }
  if (hex.length >= 6) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b))
      return [r / 255, g / 255, b / 255];
  }
  return [1, 1, 1];
}

function encodeDebugMode(mode: LightingDebugMode | undefined): 0 | 1 | 2 | 3 {
  if (mode === 'albedo')
    return 1;
  if (mode === 'normal')
    return 2;
  if (mode === 'emission')
    return 3;
  return 0;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader)
    return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createNearestTexture(gl: WebGL2RenderingContext, initialPixel?: Uint8Array): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex)
    return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (initialPixel) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, initialPixel);
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

/**
 * Self-contained WebGL2 2.5D pixel-art lighting pass matching ditherlux v0.2,
 * with automatic Canvas 2D fallback and context-loss recovery.
 */
export class PixelLightingRenderer {
  private readonly canvas: HTMLCanvasElement;
  private quality: FxQuality;
  private gl: WebGL2RenderingContext | null = null;
  private fallback2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private stageTex: WebGLTexture | null = null;
  private normalTex: WebGLTexture | null = null;
  private emissionTex: WebGLTexture | null = null;
  private uniforms: UniformLocations | null = null;
  private contextLost = false;
  private disposed = false;

  private readonly lightPosRadius = new Float32Array(MAX_POINT_LIGHTS * 4);
  private readonly lightColorFlicker = new Float32Array(MAX_POINT_LIGHTS * 4);
  private readonly lightFlickerTiming = new Float32Array(MAX_POINT_LIGHTS * 2);
  private readonly lightZ = new Float32Array(MAX_POINT_LIGHTS);

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.program = null;
    this.vao = null;
    this.stageTex = null;
    this.normalTex = null;
    this.emissionTex = null;
    this.uniforms = null;
  };

  private readonly onContextRestored = (): void => {
    if (this.disposed)
      return;
    this.contextLost = false;
    if (this.gl) {
      this.initGpuResources(this.gl);
    }
  };

  constructor(canvas: HTMLCanvasElement, quality: FxQuality = 'high') {
    this.canvas = canvas;
    this.quality = quality;
    this.tryInitWebGL2();
  }

  isWebGLAvailable(): boolean {
    return (
      !this.disposed
      && !this.contextLost
      && this.gl !== null
      && this.program !== null
      && this.stageTex !== null
      && this.normalTex !== null
      && this.emissionTex !== null
      && this.uniforms !== null
    );
  }

  setQuality(quality: FxQuality): void {
    this.quality = quality;
  }

  private tryInitWebGL2(): void {
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
      });
      if (!gl)
        return;

      this.gl = gl;
      this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

      if (!this.initGpuResources(gl)) {
        this.releaseGpuObjects();
        this.gl = null;
      }
    }
    catch {
      this.gl = null;
    }
  }

  private initGpuResources(gl: WebGL2RenderingContext): boolean {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs)
        gl.deleteShader(vs);
      if (fs)
        gl.deleteShader(fs);
      return false;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return false;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return false;
    }

    const vao = gl.createVertexArray();
    const stageTex = createNearestTexture(gl);
    const normalTex = createNearestTexture(gl, EMPTY_NORMAL_PIXEL);
    const emissionTex = createNearestTexture(gl, EMPTY_EMISSION_PIXEL);
    if (!vao || !stageTex || !normalTex || !emissionTex) {
      if (vao)
        gl.deleteVertexArray(vao);
      if (stageTex)
        gl.deleteTexture(stageTex);
      if (normalTex)
        gl.deleteTexture(normalTex);
      if (emissionTex)
        gl.deleteTexture(emissionTex);
      gl.deleteProgram(program);
      return false;
    }

    this.program = program;
    this.vao = vao;
    this.stageTex = stageTex;
    this.normalTex = normalTex;
    this.emissionTex = emissionTex;
    this.uniforms = {
      uStageTex: gl.getUniformLocation(program, 'uStageTex'),
      uNormalTex: gl.getUniformLocation(program, 'uNormalTex'),
      uEmissionTex: gl.getUniformLocation(program, 'uEmissionTex'),
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uQualityMode: gl.getUniformLocation(program, 'uQualityMode'),
      uLightCount: gl.getUniformLocation(program, 'uLightCount'),
      uLightPosRadius: gl.getUniformLocation(program, 'uLightPosRadius'),
      uLightColorFlicker: gl.getUniformLocation(program, 'uLightColorFlicker'),
      uLightFlickerTiming: gl.getUniformLocation(program, 'uLightFlickerTiming'),
      uLightZ: gl.getUniformLocation(program, 'uLightZ'),
      uAmbient: gl.getUniformLocation(program, 'uAmbient'),
      uDitherParams: gl.getUniformLocation(program, 'uDitherParams'),
      uBloomParams: gl.getUniformLocation(program, 'uBloomParams'),
      uReflectionBand: gl.getUniformLocation(program, 'uReflectionBand'),
      uReflectionAnim: gl.getUniformLocation(program, 'uReflectionAnim'),
      uPostFx: gl.getUniformLocation(program, 'uPostFx'),
      uNormalParams: gl.getUniformLocation(program, 'uNormalParams'),
      uHasNormalMap: gl.getUniformLocation(program, 'uHasNormalMap'),
      uHasEmissionMap: gl.getUniformLocation(program, 'uHasEmissionMap'),
      uDebugMode: gl.getUniformLocation(program, 'uDebugMode'),
    };
    return true;
  }

  private renderFallback2D(sourceCanvas: HTMLCanvasElement, scene: PixelLightingScene): void {
    if (this.canvas.width !== sourceCanvas.width || this.canvas.height !== sourceCanvas.height) {
      this.canvas.width = sourceCanvas.width;
      this.canvas.height = sourceCanvas.height;
    }
    if (!this.fallback2d) {
      this.fallback2d = this.canvas.getContext('2d');
    }
    const ctx = this.fallback2d;
    if (!ctx)
      return;
    ctx.imageSmoothingEnabled = false;

    const debugMode = scene.debugMode ?? 'lit';
    if (debugMode === 'normal') {
      ctx.fillStyle = scene.normalCanvas ? '#0a0f1c' : '#8080ff';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      if (scene.normalCanvas) {
        ctx.drawImage(scene.normalCanvas, 0, 0, this.canvas.width, this.canvas.height);
      }
      return;
    }
    if (debugMode === 'emission') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      if (scene.emissionCanvas) {
        ctx.drawImage(scene.emissionCanvas, 0, 0, this.canvas.width, this.canvas.height);
      }
      return;
    }
    ctx.drawImage(sourceCanvas, 0, 0, this.canvas.width, this.canvas.height);
  }

  render(sourceCanvas: HTMLCanvasElement, scene: PixelLightingScene, timeSec = 0): void {
    if (this.disposed || sourceCanvas.width <= 0 || sourceCanvas.height <= 0)
      return;

    if (!this.isWebGLAvailable()) {
      this.renderFallback2D(sourceCanvas, scene);
      return;
    }

    const gl = this.gl!;
    const u = this.uniforms!;

    if (this.canvas.width !== sourceCanvas.width || this.canvas.height !== sourceCanvas.height) {
      this.canvas.width = sourceCanvas.width;
      this.canvas.height = sourceCanvas.height;
    }

    const safeW = sourceCanvas.width;
    const safeH = sourceCanvas.height;
    const maxDim = Math.max(safeW, safeH);
    const qualityMode = this.quality === 'high' ? 2 : this.quality === 'medium' ? 1 : 0;
    const maxLights = qualityMode === 2 ? MAX_POINT_LIGHTS : qualityMode === 1 ? 10 : 0;
    const defaultLightHeight = clampRange(scene.lightHeight ?? 0.28, 0.02, 4, 0.28);

    this.lightPosRadius.fill(0);
    this.lightColorFlicker.fill(0);
    this.lightFlickerTiming.fill(0);
    this.lightZ.fill(defaultLightHeight);

    const count = Math.min(scene.lights.length, maxLights);
    for (let i = 0; i < count; i++) {
      const l = scene.lights[i]!;
      const o4 = i * 4;
      const o2 = i * 2;
      const rgb = parseColor(l.color);
      this.lightPosRadius[o4] = Number.isFinite(l.x) ? l.x : 0;
      this.lightPosRadius[o4 + 1] = Number.isFinite(l.y) ? l.y : 0;
      this.lightPosRadius[o4 + 2] = clampRange(l.radius, 1, maxDim * 2, 32);
      this.lightPosRadius[o4 + 3] = clampRange(l.intensity, 0, 4, 0);

      this.lightColorFlicker[o4] = rgb[0];
      this.lightColorFlicker[o4 + 1] = rgb[1];
      this.lightColorFlicker[o4 + 2] = rgb[2];
      this.lightColorFlicker[o4 + 3] = clamp01(l.flickerAmp ?? 0);

      this.lightFlickerTiming[o2] = Number.isFinite(l.flickerSpeed ?? 0) ? (l.flickerSpeed ?? 0) : 0;
      this.lightFlickerTiming[o2 + 1] = Number.isFinite(l.phase ?? i * 2.17) ? (l.phase ?? i * 2.17) : 0;
      this.lightZ[i] = clampRange(l.z ?? defaultLightHeight, 0.02, 4, defaultLightHeight);
    }

    const debugMode = encodeDebugMode(scene.debugMode);
    const ambientRgb = parseColor(scene.ambientColor ?? '#1b2647');
    const refl = scene.reflection;
    let rTop = 0;
    let rBot = 0;
    let rOpacity = 0;
    let rRipple = 1;
    let rSpeed = 1.9;
    let rScale = 1.9;
    if (refl?.enabled) {
      rTop = clamp01(refl.horizonY / safeH);
      rBot = clamp01(rTop + Math.max(0, refl.height / safeH));
      rOpacity = clamp01(refl.opacity ?? 0.42);
      rRipple = clampRange(refl.rippleAmp ?? 1, 0, 8, 1);
      rSpeed = clampRange(refl.rippleSpeed ?? 1.9, 0, 20, 1.9);
      rScale = clampRange(refl.reflectionScale ?? 1.9, 0.25, 8, 1.9);
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.stageTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    if (u.uStageTex)
      gl.uniform1i(u.uStageTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.normalTex);
    if (scene.normalCanvas) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene.normalCanvas);
    }
    if (u.uNormalTex)
      gl.uniform1i(u.uNormalTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.emissionTex);
    if (scene.emissionCanvas) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene.emissionCanvas);
    }
    if (u.uEmissionTex)
      gl.uniform1i(u.uEmissionTex, 2);

    if (u.uQualityMode)
      gl.uniform1i(u.uQualityMode, qualityMode);
    if (u.uResolution)
      gl.uniform2f(u.uResolution, safeW, safeH);
    if (u.uTime)
      gl.uniform1f(u.uTime, Number.isFinite(timeSec) ? timeSec : 0);
    if (u.uHasNormalMap)
      gl.uniform1i(u.uHasNormalMap, scene.normalCanvas ? 1 : 0);
    if (u.uHasEmissionMap)
      gl.uniform1i(u.uHasEmissionMap, scene.emissionCanvas ? 1 : 0);
    if (u.uDebugMode)
      gl.uniform1i(u.uDebugMode, debugMode);
    if (u.uNormalParams) {
      gl.uniform4f(
        u.uNormalParams,
        clampRange(scene.normalStrength ?? 1.35, 0, 2, 1.35),
        clampRange(scene.specularStrength ?? 0.55, 0, 2, 0.55),
        clampRange(scene.specularPower ?? 26, 1, 128, 26),
        clampRange(scene.emissionBoost ?? 1.2, 0, 4, 1.2),
      );
    }

    if (qualityMode > 0 && debugMode === 0) {
      if (u.uLightCount)
        gl.uniform1i(u.uLightCount, count);
      if (u.uLightPosRadius)
        gl.uniform4fv(u.uLightPosRadius, this.lightPosRadius);
      if (u.uLightColorFlicker)
        gl.uniform4fv(u.uLightColorFlicker, this.lightColorFlicker);
      if (u.uLightFlickerTiming)
        gl.uniform2fv(u.uLightFlickerTiming, this.lightFlickerTiming);
      if (u.uLightZ)
        gl.uniform1fv(u.uLightZ, this.lightZ);
      if (u.uAmbient)
        gl.uniform4f(u.uAmbient, ambientRgb[0], ambientRgb[1], ambientRgb[2], clamp01(scene.ambientStrength ?? 0.72));
      if (u.uDitherParams)
        gl.uniform2f(u.uDitherParams, clamp01(scene.ditherStrength ?? 1), Math.round(clampRange(scene.ditherSteps ?? 6, 2, 32, 6)));
      if (u.uBloomParams)
        gl.uniform2f(u.uBloomParams, clamp01(scene.bloomThreshold ?? 0.56), clampRange(scene.bloomIntensity ?? 0.48, 0, 2, 0.48));
      if (u.uReflectionBand)
        gl.uniform4f(u.uReflectionBand, rTop, rBot, rOpacity, rRipple);
      if (u.uReflectionAnim)
        gl.uniform2f(u.uReflectionAnim, rSpeed, rScale);
      if (u.uPostFx) {
        gl.uniform4f(
          u.uPostFx,
          qualityMode === 2 ? clampRange(scene.chromaticAberration ?? 0.25, 0, 3, 0.25) : 0,
          qualityMode === 2 ? clampRange(scene.scanlineIntensity ?? 0.03, 0, 0.5, 0.03) : 0,
          clamp01(scene.vignetteStrength ?? 0.22),
          clamp01(scene.highlightRolloff ?? 0.55),
        );
      }
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private releaseGpuObjects(): void {
    const gl = this.gl;
    if (!gl)
      return;
    if (this.stageTex) {
      gl.deleteTexture(this.stageTex);
      this.stageTex = null;
    }
    if (this.normalTex) {
      gl.deleteTexture(this.normalTex);
      this.normalTex = null;
    }
    if (this.emissionTex) {
      gl.deleteTexture(this.emissionTex);
      this.emissionTex = null;
    }
    if (this.vao) {
      gl.deleteVertexArray(this.vao);
      this.vao = null;
    }
    if (this.program) {
      gl.deleteProgram(this.program);
      this.program = null;
    }
    this.uniforms = null;
  }

  dispose(): void {
    if (this.disposed)
      return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    this.releaseGpuObjects();
    this.gl = null;
    this.fallback2d = null;
  }
}
