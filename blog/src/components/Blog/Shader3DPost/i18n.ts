import type {
  CurlDensityId,
  CurlPointerMode,
  LabLocale,
  PostProcessStyleId,
  PrismDebugView,
  PrismGeometryId,
  RaymarchDebugMode,
} from './types';

export interface ShaderLabsCopy {
  common: {
    reset: string;
    pausedOffscreen: string;
    reducedMotionHint: string;
    webglFallbackTitle: string;
    webglFallbackDesc: string;
    dragToOrbit: string;
    movePointer: string;
    dragSplitOrHover: string;
  };
  prism: {
    badge: string;
    title: string;
    geometry: string;
    geometries: Record<PrismGeometryId, string>;
    view: string;
    views: Record<PrismDebugView, string>;
    ior: string;
    dispersion: string;
    fresnel: string;
  };
  raymarch: {
    badge: string;
    title: string;
    debugMode: string;
    modes: Record<RaymarchDebugMode, string>;
    smoothBlend: string;
    maxSteps: string;
    iridescence: string;
    pointerAttract: string;
    on: string;
    off: string;
  };
  curl: {
    badge: string;
    title: string;
    density: string;
    densities: Record<CurlDensityId, string>;
    pointerMode: string;
    modes: Record<CurlPointerMode, string>;
    frequency: string;
    turbulence: string;
    burst: string;
    particlesUnit: string;
  };
  postProcess: {
    badge: string;
    title: string;
    style: string;
    styles: Record<PostProcessStyleId, string>;
    displacement: string;
    pixelScale: string;
    aberration: string;
    splitCompare: string;
    originalLabel: string;
    processedLabel: string;
  };
}

export const SHADER_LABS_COPY: Record<LabLocale, ShaderLabsCopy> = {
  ko: {
    common: {
      reset: '초기화',
      pausedOffscreen: '화면 밖 일시 정지',
      reducedMotionHint: '모션 축소 설정으로 자동 회전이 정지됨 · 드래그 조작 가능',
      webglFallbackTitle: 'WebGL 컨텍스트를 초기화할 수 없습니다',
      webglFallbackDesc: '하드웨어 가속 또는 WebGL을 지원하는 브라우저에서 실시간 3D 셰이더 데모를 확인할 수 있습니다.',
      dragToOrbit: '드래그로 회전',
      movePointer: '포인터로 역장 조작',
      dragSplitOrHover: '클릭·이동으로 파동 생성 · 중앙 핸들로 비교',
    },
    prism: {
      badge: 'LAB 01',
      title: '분산 프리즘 유리 (FBO Refraction)',
      geometry: '지오메트리',
      geometries: {
        torusKnot: 'Torus Knot',
        crystal: 'Crystal',
        ribbon: 'Twisted Ribbon',
      },
      view: '디버그 뷰',
      views: {
        glass: 'Dispersion',
        normals: 'Normals',
        fresnel: 'Fresnel',
      },
      ior: '굴절률 (IOR)',
      dispersion: '색분산 (Dispersion)',
      fresnel: 'Fresnel 강도',
    },
    raymarch: {
      badge: 'LAB 02',
      title: 'Raymarching SDF 리퀴드 메탈',
      debugMode: '셰이더 디버그',
      modes: {
        iridescent: 'Iridescent',
        normals: 'Normals',
        steps: 'Step Heatmap',
        depth: 'Depth',
      },
      smoothBlend: 'Smooth Blend (k)',
      maxSteps: 'Max March Steps',
      iridescence: '박막 두께 (nm)',
      pointerAttract: '포인터 인력',
      on: '켜짐',
      off: '꺼짐',
    },
    curl: {
      badge: 'LAB 03',
      title: 'Curl Noise 포스필드 파티클',
      density: '파티클 수',
      densities: {
        '3k': '3K',
        '8k': '8K',
        '14k': '14K',
      },
      pointerMode: '포인터 역장',
      modes: {
        attract: 'Attract',
        repel: 'Repel',
        vortex: 'Vortex',
      },
      frequency: '노이즈 주파수',
      turbulence: '난류 (Turbulence)',
      burst: '리셋 버스트',
      particlesUnit: 'pts',
    },
    postProcess: {
      badge: 'LAB 04',
      title: '커스텀 포스트프로세싱 스튜디오',
      style: '셰이더 패스',
      styles: {
        gloss: 'Rim Gloss',
        bayer: 'Bayer Dither',
        halftone: 'Halftone',
        crt: 'CRT + CA',
      },
      displacement: '변위 진폭',
      pixelScale: '픽셀·도트 스케일',
      aberration: '색수차 (CA)',
      splitCompare: '비교 분할',
      originalLabel: 'Original 3D',
      processedLabel: 'Post-FX',
    },
  },
  en: {
    common: {
      reset: 'Reset',
      pausedOffscreen: 'Paused off-screen',
      reducedMotionHint: 'Auto-rotation paused for reduced motion · Drag still active',
      webglFallbackTitle: 'Unable to initialize WebGL context',
      webglFallbackDesc: 'Open this post in a WebGL-capable browser with hardware acceleration enabled to interact with the live 3D shader.',
      dragToOrbit: 'Drag to orbit',
      movePointer: 'Move pointer to steer field',
      dragSplitOrHover: 'Click or hover for ripples · Drag divider to compare',
    },
    prism: {
      badge: 'LAB 01',
      title: 'Chromatic Dispersion Prism Glass',
      geometry: 'Geometry',
      geometries: {
        torusKnot: 'Torus Knot',
        crystal: 'Crystal',
        ribbon: 'Twisted Ribbon',
      },
      view: 'Debug View',
      views: {
        glass: 'Dispersion',
        normals: 'Normals',
        fresnel: 'Fresnel',
      },
      ior: 'Index of Refraction (IOR)',
      dispersion: 'Dispersion',
      fresnel: 'Fresnel Strength',
    },
    raymarch: {
      badge: 'LAB 02',
      title: 'Raymarching SDF Liquid Metal',
      debugMode: 'Shader Debug',
      modes: {
        iridescent: 'Iridescent',
        normals: 'Normals',
        steps: 'Step Heatmap',
        depth: 'Depth',
      },
      smoothBlend: 'Smooth Blend (k)',
      maxSteps: 'Max March Steps',
      iridescence: 'Thin-Film Thickness',
      pointerAttract: 'Pointer Pull',
      on: 'On',
      off: 'Off',
    },
    curl: {
      badge: 'LAB 03',
      title: 'Curl Noise Forcefield Particles',
      density: 'Density',
      densities: {
        '3k': '3K',
        '8k': '8K',
        '14k': '14K',
      },
      pointerMode: 'Pointer Field',
      modes: {
        attract: 'Attract',
        repel: 'Repel',
        vortex: 'Vortex',
      },
      frequency: 'Noise Frequency',
      turbulence: 'Turbulence',
      burst: 'Reset Burst',
      particlesUnit: 'pts',
    },
    postProcess: {
      badge: 'LAB 04',
      title: 'Custom Post-Processing Studio',
      style: 'Shader Pass',
      styles: {
        gloss: 'Rim Gloss',
        bayer: 'Bayer Dither',
        halftone: 'Halftone',
        crt: 'CRT + CA',
      },
      displacement: 'Displacement',
      pixelScale: 'Pixel / Dot Scale',
      aberration: 'Chromatic Aberration',
      splitCompare: 'Split Compare',
      originalLabel: 'Original 3D',
      processedLabel: 'Post-FX',
    },
  },
  jp: {
    common: {
      reset: 'リセット',
      pausedOffscreen: '画面外で一時停止',
      reducedMotionHint: 'モーション軽減設定により自動回転停止 · ドラッグ操作可',
      webglFallbackTitle: 'WebGL コンテキストを初期化できません',
      webglFallbackDesc: 'WebGL 対応ブラウザでリアルタイム 3D シェーダーラボを操作できます。',
      dragToOrbit: 'ドラッグで回転',
      movePointer: 'ポインターで力場を操作',
      dragSplitOrHover: 'クリック・移動で波紋生成 · 中央ハンドルで比較',
    },
    prism: {
      badge: 'LAB 01',
      title: '色分散プリズムガラス (FBO Refraction)',
      geometry: 'ジオメトリ',
      geometries: {
        torusKnot: 'Torus Knot',
        crystal: 'Crystal',
        ribbon: 'Twisted Ribbon',
      },
      view: 'デバッグ表示',
      views: {
        glass: 'Dispersion',
        normals: 'Normals',
        fresnel: 'Fresnel',
      },
      ior: '屈折率 (IOR)',
      dispersion: '色分散 (Dispersion)',
      fresnel: 'Fresnel 強度',
    },
    raymarch: {
      badge: 'LAB 02',
      title: 'Raymarching SDF リキッドメタル',
      debugMode: 'シェーダーデバッグ',
      modes: {
        iridescent: 'Iridescent',
        normals: 'Normals',
        steps: 'Step Heatmap',
        depth: 'Depth',
      },
      smoothBlend: 'Smooth Blend (k)',
      maxSteps: 'Max March Steps',
      iridescence: '薄膜厚 (nm)',
      pointerAttract: 'ポインター引力',
      on: 'オン',
      off: 'オフ',
    },
    curl: {
      badge: 'LAB 03',
      title: 'Curl Noise フォースフィールド粒子',
      density: '粒子数',
      densities: {
        '3k': '3K',
        '8k': '8K',
        '14k': '14K',
      },
      pointerMode: 'ポインター力場',
      modes: {
        attract: 'Attract',
        repel: 'Repel',
        vortex: 'Vortex',
      },
      frequency: 'ノイズ周波数',
      turbulence: '乱流 (Turbulence)',
      burst: 'リセットバースト',
      particlesUnit: 'pts',
    },
    postProcess: {
      badge: 'LAB 04',
      title: 'カスタムポストプロセススタジオ',
      style: 'シェーダーパス',
      styles: {
        gloss: 'Rim Gloss',
        bayer: 'Bayer Dither',
        halftone: 'Halftone',
        crt: 'CRT + CA',
      },
      displacement: '変位振幅',
      pixelScale: 'ピクセル・ドット',
      aberration: '色収差 (CA)',
      splitCompare: '分割比較',
      originalLabel: 'Original 3D',
      processedLabel: 'Post-FX',
    },
  },
};
