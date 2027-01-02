export type LabLocale = 'ko' | 'en' | 'jp';

export interface PixelNormalLabCopy {
  rendererLabel: string;
  fpsLabel: string;
  lightsLabel: string;
  loadingLabel: string;
  loadErrorLabel: string;
  stageHint: string;
  sectionAsset: string;
  assetDiorama: string;
  assetBottle: string;
  assetCocktail: string;
  assetTrio: string;
  sectionViewMode: string;
  modeNormalLit: string;
  modeFlat2d: string;
  modeNormal: string;
  modeEmission: string;
  modeAlbedo: string;
  sectionTurntable: string;
  playRotation: string;
  pauseRotation: string;
  frameLabel: string;
  cursorLight: string;
  orbitLights: string;
  weatherClear: string;
  weatherRain: string;
  weatherSnow: string;
  sectionTuning: string;
  normalStrength: string;
  lightHeight: string;
  specularStrength: string;
  ditherSteps: string;
  resetLabel: string;
  stageAriaLabel: string;
}

export const PIXEL_NORMAL_LAB_COPY: Record<LabLocale, PixelNormalLabCopy> = {
  ko: {
    rendererLabel: '렌더러',
    fpsLabel: 'FPS',
    lightsLabel: '광원',
    loadingLabel: '스프라이트 시트 불러오는 중...',
    loadErrorLabel: '스프라이트 에셋을 불러오지 못했습니다.',
    stageHint: '화면 위에서 포인터를 움직이거나 터치해 3D 광원 위치를 옮길 수 있습니다.',
    sectionAsset: 'Blender 5.3 베이크 에셋',
    assetDiorama: '미드나잇 바',
    assetBottle: '싱글몰트 병',
    assetCocktail: '칵테일 잔',
    assetTrio: '3종 모아 보기',
    sectionViewMode: '렌더 모드',
    modeNormalLit: '2.5D 노말 조명',
    modeFlat2d: '플랫 2D (비교)',
    modeNormal: '노말 맵',
    modeEmission: '발광 마스크',
    modeAlbedo: '알베도',
    sectionTurntable: '턴테이블 · 광원 · 날씨',
    playRotation: '회전 재생',
    pauseRotation: '회전 멈춤',
    frameLabel: '각도',
    cursorLight: '포인터 3D 광원',
    orbitLights: '공전 앰버·시안 조명',
    weatherClear: '맑음',
    weatherRain: '비',
    weatherSnow: '눈',
    sectionTuning: '2.5D 셰이더 조정',
    normalStrength: '노말 강도',
    lightHeight: '광원 높이 (Z)',
    specularStrength: '스페큘러',
    ditherSteps: 'Bayer 단계',
    resetLabel: '초기화',
    stageAriaLabel: '2.5D 픽셀 노말 라이팅 캔버스',
  },
  en: {
    rendererLabel: 'Renderer',
    fpsLabel: 'FPS',
    lightsLabel: 'Lights',
    loadingLabel: 'Loading sprite sheets...',
    loadErrorLabel: 'Failed to load sprite assets.',
    stageHint: 'Move or tap the pointer over the diorama to reposition the 3D light in real time.',
    sectionAsset: 'Blender 5.3 Baked Assets',
    assetDiorama: 'Midnight Bar',
    assetBottle: 'Single-Malt Bottle',
    assetCocktail: 'Cocktail Glass',
    assetTrio: 'All Trio',
    sectionViewMode: 'View Mode',
    modeNormalLit: '2.5D Normal Lit',
    modeFlat2d: 'Flat 2D (Compare)',
    modeNormal: 'Normal Map',
    modeEmission: 'Emission',
    modeAlbedo: 'Albedo',
    sectionTurntable: 'Turntable, Lights & Weather',
    playRotation: 'Play Rotation',
    pauseRotation: 'Pause Rotation',
    frameLabel: 'Angle',
    cursorLight: 'Pointer 3D Light',
    orbitLights: 'Orbiting Amber & Cyan',
    weatherClear: 'Clear',
    weatherRain: 'Rain',
    weatherSnow: 'Snow',
    sectionTuning: '2.5D Shader Tuning',
    normalStrength: 'Normal Strength',
    lightHeight: 'Light Height (Z)',
    specularStrength: 'Specular',
    ditherSteps: 'Bayer Steps',
    resetLabel: 'Reset',
    stageAriaLabel: '2.5D pixel normal lighting canvas',
  },
  jp: {
    rendererLabel: 'レンダラー',
    fpsLabel: 'FPS',
    lightsLabel: '光源',
    loadingLabel: 'スプライトシートを読み込み中...',
    loadErrorLabel: 'スプライト素材の読み込みに失敗しました。',
    stageHint: '画面上でポインターを動かすかタップすると、3D光源の位置をリアルタイムで動かせます。',
    sectionAsset: 'Blender 5.3 ベイク素材',
    assetDiorama: 'ミッドナイトバー',
    assetBottle: 'ウイスキー瓶',
    assetCocktail: 'カクテルグラス',
    assetTrio: '3点まとめて表示',
    sectionViewMode: '表示モード',
    modeNormalLit: '2.5D 法線ライティング',
    modeFlat2d: 'フラット 2D (比較)',
    modeNormal: '法線マップ',
    modeEmission: '発光マスク',
    modeAlbedo: 'アルベド',
    sectionTurntable: 'ターンテーブル・光源・天気',
    playRotation: '回転再生',
    pauseRotation: '回転停止',
    frameLabel: '角度',
    cursorLight: 'ポインター3D光源',
    orbitLights: '周回アンバー＆シアン光',
    weatherClear: '晴れ',
    weatherRain: '雨',
    weatherSnow: '雪',
    sectionTuning: '2.5D シェーダー調整',
    normalStrength: '法線強度',
    lightHeight: '光源の高さ (Z)',
    specularStrength: 'スペキュラー',
    ditherSteps: 'Bayer 階調',
    resetLabel: 'リセット',
    stageAriaLabel: '2.5Dピクセル法線ライティングキャンバス',
  },
};
