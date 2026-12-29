import type { LabLocale } from './types';

export type LabCopy = {
  upload: string;
  pasteHint: string;
  dropHere: string;
  splitCompare: string;
  before: string;
  after: string;
  downloadPng: string;
  copyText: string;
  copied: string;
  copyFailed: string;
  algorithm: string;
  palette: string;
  custom: string;
  foreground: string;
  background: string;
  adjustments: string;
  cellSize: string;
  contrast: string;
  brightness: string;
  threshold: string;
  invert: string;
  reset: string;
  splitAria: string;
  textPreview: string;
  customImage: string;
  groupOrdered: string;
  groupDiffusion: string;
  groupNoiseText: string;
};

export const LAB_COPY: Record<LabLocale, LabCopy> = {
  ko: {
    upload: '이미지 열기',
    pasteHint: '드롭 · ⌘V',
    dropHere: '이미지를 놓아 바로 변환',
    splitCompare: '비교',
    before: '원본',
    after: '디더링',
    downloadPng: 'PNG 저장',
    copyText: '텍스트 복사',
    copied: '복사됨',
    copyFailed: '복사 실패',
    algorithm: '알고리즘',
    palette: '팔레트',
    custom: '커스텀',
    foreground: '전경',
    background: '배경',
    adjustments: '보정',
    cellSize: '픽셀 스케일',
    contrast: '대비',
    brightness: '밝기',
    threshold: '임계치',
    invert: '반전',
    reset: '초기화',
    splitAria: '원본과 디더링 결과 비교 슬라이더',
    textPreview: '텍스트 출력',
    customImage: '사용자 이미지',
    groupOrdered: 'Ordered',
    groupDiffusion: 'Error Diffusion',
    groupNoiseText: 'Noise · Text',
  },
  en: {
    upload: 'Open',
    pasteHint: 'Drop · ⌘V',
    dropHere: 'Drop image to convert',
    splitCompare: 'Split',
    before: 'Original',
    after: 'Dithered',
    downloadPng: 'PNG',
    copyText: 'Copy text',
    copied: 'Copied',
    copyFailed: 'Copy failed',
    algorithm: 'Algorithm',
    palette: 'Palette',
    custom: 'Custom',
    foreground: 'Ink',
    background: 'Paper',
    adjustments: 'Adjustments',
    cellSize: 'Pixel Scale',
    contrast: 'Contrast',
    brightness: 'Brightness',
    threshold: 'Threshold',
    invert: 'Invert',
    reset: 'Reset',
    splitAria: 'Before and after comparison slider',
    textPreview: 'Text Output',
    customImage: 'Uploaded',
    groupOrdered: 'Ordered',
    groupDiffusion: 'Error Diffusion',
    groupNoiseText: 'Noise · Text',
  },
  jp: {
    upload: '画像を開く',
    pasteHint: 'ドロップ · ⌘V',
    dropHere: '画像をドロップして変換',
    splitCompare: '比較',
    before: '元画像',
    after: 'ディザ',
    downloadPng: 'PNG保存',
    copyText: 'コピー',
    copied: 'コピー済み',
    copyFailed: 'コピー失敗',
    algorithm: 'アルゴリズム',
    palette: 'パレット',
    custom: 'カスタム',
    foreground: '前景',
    background: '背景',
    adjustments: '調整',
    cellSize: 'ピクセル',
    contrast: 'コントラスト',
    brightness: '明るさ',
    threshold: 'しきい値',
    invert: '反転',
    reset: 'リセット',
    splitAria: '元画像とディザ結果の比較スライダー',
    textPreview: 'テキスト出力',
    customImage: '読み込み画像',
    groupOrdered: 'Ordered',
    groupDiffusion: 'Error Diffusion',
    groupNoiseText: 'Noise · Text',
  },
};
