import type { LabLocale, Tile } from './types';

export type LabCopy = {
  title: string;
  mapLabel: string;
  keyboardHint: string;
  tileset: string;
  seed: string;
  randomSeed: string;
  grid: string;
  step: string;
  play: string;
  pause: string;
  speed: string;
  complete: string;
  restart: string;
  savePng: string;
  overlays: string;
  heatmap: string;
  trace: string;
  frame: string;
  weights: string;
  resetWeights: string;
  progress: string;
  steps: string;
  contradictions: string;
  backtracks: string;
  restarts: string;
  time: string;
  statusRunning: string;
  statusDone: string;
  statusFailed: string;
  inspector: string;
  inspectorEmpty: string;
  cell: string;
  candidates: string;
  collapsed: string;
  more: string;
  pickerTitle: string;
  pickerHint: string;
  unpin: string;
  close: string;
  clearPins: string;
  pinned: string;
  pinConflict: string;
  pinRepaired: string;
  entropyLow: string;
  entropyHigh: string;
  rotation: string;
};

export const LAB_COPY: Record<LabLocale, LabCopy> = {
  ko: {
    title: 'WFC 맵 생성기',
    mapLabel: 'Wave Function Collapse 맵',
    keyboardHint: '방향키로 셀을 옮기고 Enter로 타일을 고정합니다',
    tileset: '타일셋',
    seed: '시드',
    randomSeed: '랜덤 시드',
    grid: '격자',
    step: '스텝',
    play: '자동',
    pause: '정지',
    speed: '속도',
    complete: '즉시 완성',
    restart: '처음부터',
    savePng: 'PNG 저장',
    overlays: '표시',
    heatmap: '엔트로피 히트맵',
    trace: '전파 범위',
    frame: '테두리 고정',
    weights: '타일 가중치',
    resetWeights: '가중치 초기화',
    progress: '진행률',
    steps: '스텝',
    contradictions: '모순',
    backtracks: '백트랙',
    restarts: '재시작',
    time: '생성 시간',
    statusRunning: '생성 중',
    statusDone: '완성',
    statusFailed: '실패',
    inspector: '후보 타일',
    inspectorEmpty: '셀 위에 올리거나 선택하면 남은 후보가 보입니다',
    cell: '셀',
    candidates: '후보',
    collapsed: '확정',
    more: '외 {n}개',
    pickerTitle: '타일 고정',
    pickerHint: '흐린 타일은 이웃과 맞지 않아 주변을 다시 계산합니다',
    unpin: '고정 해제',
    close: '닫기',
    clearPins: '고정 {n}개 해제',
    pinned: '고정됨',
    pinConflict: '다른 고정 셀과 충돌해 적용하지 않았습니다',
    pinRepaired: '주변 {n}칸을 다시 계산했습니다',
    entropyLow: '확정',
    entropyHigh: '불확실',
    rotation: '회전',
  },
  en: {
    title: 'WFC Map Generator',
    mapLabel: 'Wave Function Collapse map',
    keyboardHint: 'Arrow keys move between cells, Enter pins a tile',
    tileset: 'Tileset',
    seed: 'Seed',
    randomSeed: 'Random seed',
    grid: 'Grid',
    step: 'Step',
    play: 'Auto',
    pause: 'Pause',
    speed: 'Speed',
    complete: 'Complete',
    restart: 'Restart',
    savePng: 'Save PNG',
    overlays: 'Overlays',
    heatmap: 'Entropy heatmap',
    trace: 'Propagation',
    frame: 'Fixed border',
    weights: 'Tile weights',
    resetWeights: 'Reset weights',
    progress: 'Progress',
    steps: 'Steps',
    contradictions: 'Contradictions',
    backtracks: 'Backtracks',
    restarts: 'Restarts',
    time: 'Time',
    statusRunning: 'Running',
    statusDone: 'Done',
    statusFailed: 'Failed',
    inspector: 'Candidates',
    inspectorEmpty: 'Hover or select a cell to see its remaining candidates',
    cell: 'Cell',
    candidates: 'candidates',
    collapsed: 'collapsed',
    more: '+{n} more',
    pickerTitle: 'Pin a tile',
    pickerHint: 'Dimmed tiles clash with the neighbours, so the area is recalculated',
    unpin: 'Unpin',
    close: 'Close',
    clearPins: 'Clear {n} pins',
    pinned: 'Pinned',
    pinConflict: 'That tile conflicts with other pins, so it was not applied',
    pinRepaired: '{n} cells were recalculated around it',
    entropyLow: 'collapsed',
    entropyHigh: 'uncertain',
    rotation: 'Rotation',
  },
  jp: {
    title: 'WFCマップ生成',
    mapLabel: 'Wave Function Collapse マップ',
    keyboardHint: '矢印キーでセルを移動し、Enterでタイルを固定します',
    tileset: 'タイルセット',
    seed: 'シード',
    randomSeed: 'ランダムシード',
    grid: 'グリッド',
    step: 'ステップ',
    play: '自動',
    pause: '停止',
    speed: '速度',
    complete: '即完成',
    restart: 'やり直し',
    savePng: 'PNG保存',
    overlays: '表示',
    heatmap: 'エントロピー',
    trace: '伝播範囲',
    frame: '外周を固定',
    weights: 'タイルの重み',
    resetWeights: '重みを戻す',
    progress: '進行',
    steps: 'ステップ',
    contradictions: '矛盾',
    backtracks: 'バックトラック',
    restarts: '再試行',
    time: '生成時間',
    statusRunning: '生成中',
    statusDone: '完成',
    statusFailed: '失敗',
    inspector: '候補タイル',
    inspectorEmpty: 'セルを指すか選ぶと、残りの候補が表示されます',
    cell: 'セル',
    candidates: '候補',
    collapsed: '確定',
    more: '他{n}件',
    pickerTitle: 'タイルを固定',
    pickerHint: '薄いタイルは隣と合わないため、周囲を再計算します',
    unpin: '固定を解除',
    close: '閉じる',
    clearPins: '固定{n}件を解除',
    pinned: '固定済み',
    pinConflict: '他の固定セルと衝突するため適用しませんでした',
    pinRepaired: '周囲{n}マスを再計算しました',
    entropyLow: '確定',
    entropyHigh: '不確定',
    rotation: '回転',
  },
};

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

export function tileLabel(tile: Tile, locale: LabLocale, copy: LabCopy): string {
  const name = tile.name[locale];
  return tile.rotation === 0 ? name : `${name} · ${copy.rotation} ${tile.rotation * 90}°`;
}
