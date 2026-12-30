import type { LabLocale, ShapeId, WaveKind } from './types';

export interface LabCopy {
  labAria: string;
  tabsAria: string;
  tab2d: string;
  tab1d: string;

  presets: string;
  shapes: Record<ShapeId, string>;
  custom: string;
  drawHint: string;
  stageAria: string;

  play: string;
  pause: string;
  scrub: string;
  speed: string;

  circles: string;
  trail: string;
  original: string;
  termsK: string;
  samplesN: string;

  spectrum: string;
  spectrumHint: string;
  spectrumAria: string;
  logScale: string;
  resetToggles: string;
  strongest: (freq: string, amp: string) => string;
  barLabel: (freq: string, amp: string, rank: number, on: boolean) => string;
  activeTerms: string;
  rms: string;
  relativeError: string;
  copyPath: string;
  copied: string;
  copyFailed: string;

  waves: Record<WaveKind, string>;
  waveStageAria: string;
  waveTerms: string;
  highestOrder: string;
  peak: string;
  overshoot: string;
  limit: string;
  idealWave: string;
  gibbsMarks: string;
  noOvershoot: string;
  waveNote: Record<WaveKind, string>;
  formula: Record<WaveKind, string>;
  jumpLabel: string;
  levelLabel: string;
}

export const LAB_COPY: Record<LabLocale, LabCopy> = {
  ko: {
    labAria: '푸리에 드로잉',
    tabsAria: '모드',
    tab2d: '2D 드로잉',
    tab1d: '1D 파형',

    presets: '프리셋',
    shapes: {
      heart: '하트',
      star: '별',
      spiral: '나선',
      hangul: '한',
      note: '음표',
      butterfly: '나비',
    },
    custom: '직접 그림',
    drawHint: '캔버스를 드래그해 닫힌 곡선을 그려 보세요',
    stageAria: '에피사이클 캔버스. 포인터로 곡선을 그리면 푸리에 변환으로 분해해 회전하는 원으로 다시 그립니다. 스페이스 키로 재생과 정지, 좌우 화살표로 시간을 옮깁니다.',

    play: '재생',
    pause: '정지',
    scrub: '시간 위치',
    speed: '속도',

    circles: '원',
    trail: '궤적',
    original: '원본',
    termsK: '항 수 K',
    samplesN: '샘플 수 N',

    spectrum: '스펙트럼',
    spectrumHint: '막대를 눌러 항을 켜고 끕니다',
    spectrumAria: '주파수별 진폭. 방향키로 이동하고 스페이스 키로 항을 켜고 끕니다.',
    logScale: '로그 스케일',
    resetToggles: '선택 초기화',
    strongest: (freq, amp) => `가장 큰 항 f = ${freq}, 진폭 ${amp}`,
    barLabel: (freq, amp, rank, on) => `f = ${freq} · 진폭 ${amp} · ${rank}위 · ${on ? '켜짐' : '꺼짐'}`,
    activeTerms: '활성 항',
    rms: 'RMS 오차',
    relativeError: '상대 오차',
    copyPath: 'SVG path 복사',
    copied: '복사됨',
    copyFailed: '복사 실패',

    waves: { square: '사각파', sawtooth: '톱니파', triangle: '삼각파' },
    waveStageAria: '회전하는 원의 합과 시간축 파형을 나란히 그린 캔버스',
    waveTerms: '항 수',
    highestOrder: '최고 차수',
    peak: '최댓값',
    overshoot: '오버슈트',
    limit: '극한',
    idealWave: '이상 파형',
    gibbsMarks: 'Gibbs 표시',
    noOvershoot: '없음',
    waveNote: {
      square: '불연속 근처에서 부분합은 점프 폭의 약 9%만큼 넘치고, 항을 늘려도 높이는 줄지 않고 폭만 좁아집니다.',
      sawtooth: '톱니파도 점프에서 같은 비율로 넘칩니다. 항이 적을 때는 아직 1에 못 미칩니다.',
      triangle: '삼각파는 연속이라 넘침이 없고, 계수가 1/n²로 줄어 빠르게 수렴합니다.',
    },
    formula: {
      square: 'f(t) = 4/π · Σ sin((2k−1)t) / (2k−1)',
      sawtooth: 'f(t) = 2/π · Σ (−1)ⁿ⁺¹ sin(nt) / n',
      triangle: 'f(t) = 8/π² · Σ (−1)ᵏ sin((2k+1)t) / (2k+1)²',
    },
    jumpLabel: '점프 폭 대비',
    levelLabel: '기준 1',
  },
  en: {
    labAria: 'Fourier Drawing',
    tabsAria: 'Mode',
    tab2d: '2D Drawing',
    tab1d: '1D Waveform',

    presets: 'Presets',
    shapes: {
      heart: 'Heart',
      star: 'Star',
      spiral: 'Spiral',
      hangul: '한',
      note: 'Note',
      butterfly: 'Butterfly',
    },
    custom: 'Your drawing',
    drawHint: 'Drag on the canvas to draw a closed curve',
    stageAria: 'Epicycle canvas. Draw a curve with a pointer and it is split by the Fourier transform and redrawn with rotating circles. Space plays or pauses, the left and right arrow keys move through time.',

    play: 'Play',
    pause: 'Pause',
    scrub: 'Time position',
    speed: 'Speed',

    circles: 'Circles',
    trail: 'Trail',
    original: 'Original',
    termsK: 'Terms K',
    samplesN: 'Samples N',

    spectrum: 'Spectrum',
    spectrumHint: 'Click a bar to switch a term on or off',
    spectrumAria: 'Amplitude by frequency. Move with the arrow keys and press Space to switch a term on or off.',
    logScale: 'Log scale',
    resetToggles: 'Reset selection',
    strongest: (freq, amp) => `Strongest term f = ${freq}, amplitude ${amp}`,
    barLabel: (freq, amp, rank, on) => `f = ${freq} · amplitude ${amp} · rank ${rank} · ${on ? 'on' : 'off'}`,
    activeTerms: 'Active terms',
    rms: 'RMS error',
    relativeError: 'Relative error',
    copyPath: 'Copy SVG path',
    copied: 'Copied',
    copyFailed: 'Copy failed',

    waves: { square: 'Square', sawtooth: 'Sawtooth', triangle: 'Triangle' },
    waveStageAria: 'Canvas showing the sum of rotating circles beside the waveform over time',
    waveTerms: 'Terms',
    highestOrder: 'Highest order',
    peak: 'Peak',
    overshoot: 'Overshoot',
    limit: 'Limit',
    idealWave: 'Ideal wave',
    gibbsMarks: 'Gibbs marks',
    noOvershoot: 'none',
    waveNote: {
      square: 'Next to the jump the partial sum overshoots by about 9% of the jump height. More terms narrow the ripple but never lower it.',
      sawtooth: 'The sawtooth overshoots by the same fraction at its jump. With few terms it has not yet reached 1.',
      triangle: 'The triangle wave is continuous, so nothing overshoots, and its coefficients fall as 1/n² for fast convergence.',
    },
    formula: {
      square: 'f(t) = 4/π · Σ sin((2k−1)t) / (2k−1)',
      sawtooth: 'f(t) = 2/π · Σ (−1)ⁿ⁺¹ sin(nt) / n',
      triangle: 'f(t) = 8/π² · Σ (−1)ᵏ sin((2k+1)t) / (2k+1)²',
    },
    jumpLabel: 'of the jump',
    levelLabel: 'level 1',
  },
  jp: {
    labAria: 'フーリエドローイング',
    tabsAria: 'モード',
    tab2d: '2D ドローイング',
    tab1d: '1D 波形',

    presets: 'プリセット',
    shapes: {
      heart: 'ハート',
      star: '星',
      spiral: '渦巻き',
      hangul: '한',
      note: '音符',
      butterfly: '蝶',
    },
    custom: '自分で描いた線',
    drawHint: 'キャンバスをドラッグして閉じた曲線を描いてください',
    stageAria: 'エピサイクルのキャンバス。ポインタで曲線を描くとフーリエ変換で分解し、回転する円で描き直します。スペースキーで再生と停止、左右の矢印キーで時間を動かします。',

    play: '再生',
    pause: '停止',
    scrub: '時間位置',
    speed: '速度',

    circles: '円',
    trail: '軌跡',
    original: '元の線',
    termsK: '項数 K',
    samplesN: 'サンプル数 N',

    spectrum: 'スペクトル',
    spectrumHint: '棒を押すと項のオンとオフを切り替えます',
    spectrumAria: '周波数ごとの振幅。矢印キーで移動し、スペースキーで項を切り替えます。',
    logScale: '対数スケール',
    resetToggles: '選択をリセット',
    strongest: (freq, amp) => `最大の項 f = ${freq}、振幅 ${amp}`,
    barLabel: (freq, amp, rank, on) => `f = ${freq} · 振幅 ${amp} · ${rank}位 · ${on ? 'オン' : 'オフ'}`,
    activeTerms: '有効な項',
    rms: 'RMS 誤差',
    relativeError: '相対誤差',
    copyPath: 'SVG path をコピー',
    copied: 'コピーしました',
    copyFailed: 'コピーに失敗',

    waves: { square: '矩形波', sawtooth: 'ノコギリ波', triangle: '三角波' },
    waveStageAria: '回転する円の和と、時間軸の波形を並べて描いたキャンバス',
    waveTerms: '項数',
    highestOrder: '最高次数',
    peak: '最大値',
    overshoot: 'オーバーシュート',
    limit: '極限',
    idealWave: '理想の波形',
    gibbsMarks: 'Gibbs 表示',
    noOvershoot: 'なし',
    waveNote: {
      square: '不連続点の近くで部分和はジャンプ幅の約9%だけ行き過ぎます。項を増やしても高さは下がらず、幅だけが狭くなります。',
      sawtooth: 'ノコギリ波もジャンプで同じ割合だけ行き過ぎます。項が少ないうちはまだ1に届きません。',
      triangle: '三角波は連続なので行き過ぎがなく、係数が 1/n² で減るため速く収束します。',
    },
    formula: {
      square: 'f(t) = 4/π · Σ sin((2k−1)t) / (2k−1)',
      sawtooth: 'f(t) = 2/π · Σ (−1)ⁿ⁺¹ sin(nt) / n',
      triangle: 'f(t) = 8/π² · Σ (−1)ᵏ sin((2k+1)t) / (2k+1)²',
    },
    jumpLabel: 'ジャンプ幅比',
    levelLabel: '基準 1',
  },
};
