import type { AppliedTactic } from './placement';
import type { CornerKeyword, DetailsEngine, DiscreteTarget, DiscreteVariant, LabLocale, LogicDemo, PlacementMode, VariantId } from './types';

export interface CssLabsCopy {
  common: {
    reset: string;
    reducedMotionHint: string;
    cssTitle: string;
    edit: string;
    extraLabel: string;
    extraPlaceholder: string;
    extraStats: (accepted: number, rejected: number) => string;
    engine: string;
    native: string;
    fallback: string;
    nativeUnsupported: string;
    checking: string;
  };
  anchor: {
    badge: string;
    title: string;
    hint: string;
    mode: string;
    modes: Record<PlacementMode, string>;
    boundary: Record<PlacementMode, string>;
    tactics: string;
    anchorWidth: string;
    matchWidth: string;
    interest: string;
    interestUnsupported: string;
    applied: string;
    appliedLabels: Record<AppliedTactic, string>;
    noFit: string;
    anchorAria: string;
    panelTitle: string;
    panelBody: string;
    hintText: string;
    engineFallback: string;
    show: string;
    hide: string;
  };
  discrete: {
    badge: string;
    title: string;
    hint: string;
    target: string;
    targets: Record<DiscreteTarget, string>;
    variant: string;
    variants: Record<DiscreteVariant, string>;
    detailsEngine: string;
    detailsEngines: Record<DetailsEngine, string>;
    speed: string;
    before: string;
    after: string;
    open: string;
    close: string;
    running: string;
    idle: string;
    popoverText: string;
    dialogTitle: string;
    dialogText: string;
    summary: string;
    detailsText: string;
    unsupportedDetails: string;
  };
  logic: {
    badge: string;
    title: string;
    hint: string;
    demo: string;
    demos: Record<LogicDemo, string>;
    radius: string;
    step: string;
    add: string;
    remove: string;
    toggle: string;
    count: (n: number) => string;
    itemAria: (n: number) => string;
    centerAria: string;
    fallbackTag: string;
    variant: string;
    variants: Record<VariantId, string>;
    containerCard: string;
    ifCard: string;
    variantSample: string;
    ifFallbackTag: string;
    value: string;
    hue: string;
    attrNative: string;
    attrFallbackTag: string;
  };
  carousel: {
    badge: string;
    title: string;
    hint: string;
    demo: string;
    demos: Record<'carousel' | 'sticky', string>;
    slides: string;
    prev: string;
    next: string;
    markerAria: (n: number) => string;
    slideTitle: (n: number) => string;
    slideBody: string;
    current: (index: number, total: number) => string;
    stuck: string;
    notStuck: string;
    more: string;
    headerTitle: string;
    itemLabel: (n: number) => string;
    carouselAria: string;
    fallbackTag: string;
  };
  shape: {
    badge: string;
    title: string;
    hint: string;
    keyword: string;
    keywords: Record<CornerKeyword, string>;
    k: string;
    radius: string;
    overlay: string;
    viewNative: string;
    viewClip: string;
    viewSvg: string;
    viewCurve: string;
    exponent: (n: string) => string;
    nativeMissing: string;
    clipMissing: string;
  };
}

const ko: CssLabsCopy = {
  common: {
    reset: '초기화',
    reducedMotionHint: '모션 줄이기 설정이 켜져 있어 이동·확대 효과를 생략한다',
    cssTitle: '적용 중인 CSS',
    edit: '편집',
    extraLabel: '추가 선언 →',
    extraPlaceholder: 'color: tomato; opacity: 0.8',
    extraStats: (accepted, rejected) => `${accepted}개 적용 · ${rejected}개 무시`,
    engine: '엔진',
    native: '네이티브',
    fallback: 'JS 폴백',
    nativeUnsupported: '이 브라우저에서는 지원하지 않는다',
    checking: '확인 중',
  },
  anchor: {
    badge: 'ANCHOR',
    title: '앵커 테더',
    hint: '앵커를 끌어 가장자리에 붙여 보자',
    mode: '표시',
    modes: { stage: '스테이지', popover: 'popover' },
    boundary: { stage: '경계: 스테이지', popover: '경계: 뷰포트 (최상위 레이어)' },
    tactics: '대체 배치',
    anchorWidth: '앵커 폭',
    matchWidth: '폭 맞춤 anchor-size()',
    interest: '호버 힌트 interestfor',
    interestUnsupported: '미지원',
    applied: '적용된 배치',
    appliedLabels: {
      'none': '기본 · 아래, 오른쪽으로',
      'flip-block': 'flip-block · 위쪽',
      'flip-inline': 'flip-inline · 왼쪽으로',
      'flip-block flip-inline': 'flip-block flip-inline · 위, 왼쪽',
    },
    noFit: '맞는 후보가 없어 기본 배치를 유지',
    anchorAria: '앵커. 끌거나 방향키로 이동하고 Enter 로 패널을 열고 닫는다',
    panelTitle: '패널',
    panelBody: '앵커에 묶인 패널이다. 경계에 닿으면 대체 배치로 뒤집힌다.',
    hintText: 'interestfor 로 열린 힌트',
    engineFallback: 'computeFlipPlacement() 로 계산한 좌표',
    show: '패널 열기',
    hide: '패널 닫기',
  },
  discrete: {
    badge: 'DISCRETE',
    title: '이산 속성 전환',
    hint: '왼쪽은 뚝 끊기고 오른쪽은 부드럽다',
    target: '대상',
    targets: { popover: 'popover', dialog: 'dialog', details: 'details' },
    variant: '방식',
    variants: { native: '네이티브', fallback: 'data-closing 폴백' },
    detailsEngine: '높이',
    detailsEngines: { 'interpolate': 'interpolate-size', 'calc-size': 'calc-size()', 'grid': 'grid 0fr → 1fr' },
    speed: '지속시간 배율',
    before: 'Before',
    after: 'After',
    open: '열기',
    close: '닫기',
    running: '진행 중',
    idle: '없음',
    popoverText: '최상위 레이어 요소가 나타났다 사라진다.',
    dialogTitle: '다이얼로그',
    dialogText: 'Esc 또는 바깥 클릭으로도 닫힌다.',
    summary: '자세히 보기',
    detailsText: 'height: auto 로 끝나는 콘텐츠다. 펼칠 때 실제 높이까지 부드럽게 늘어나고 접을 때 다시 줄어든다. 높이를 JS 로 재지 않아도 된다.',
    unsupportedDetails: '이 브라우저는 ::details-content 가 없어 전환 없이 열린다',
  },
  logic: {
    badge: 'LOGIC',
    title: 'JS 없는 컴포넌트 로직',
    hint: '항목을 누르면 삭제되고 각도가 다시 계산된다',
    demo: '예제',
    demos: { radial: '방사형 메뉴', variant: 'variant', attr: 'attr()' },
    radius: '반지름',
    step: '지연 간격',
    add: '추가',
    remove: '삭제',
    toggle: '열기·닫기',
    count: (n) => `${n}개`,
    itemAria: (n) => `${n}번 항목 삭제`,
    centerAria: '메뉴 열기·닫기',
    fallbackTag: '인라인 변수 폴백',
    variant: 'variant',
    variants: { neutral: 'neutral', info: 'info', success: 'success', danger: 'danger' },
    containerCard: '@container style()',
    ifCard: 'if(style())',
    variantSample: '같은 --variant 값을 두 문법이 읽는다',
    ifFallbackTag: 'data 속성 폴백',
    value: '값',
    hue: '색조',
    attrNative: '타입 있는 attr() 로 속성을 숫자로 읽는다',
    attrFallbackTag: 'CSS 변수 폴백',
  },
  carousel: {
    badge: 'SCROLL',
    title: '스크롤 UI',
    hint: '좌우로 밀어 스냅 상태를 확인해 보자',
    demo: '예제',
    demos: { carousel: '캐러셀', sticky: '스티키 헤더' },
    slides: '슬라이드 수',
    prev: '이전',
    next: '다음',
    markerAria: (n) => `${n}번 슬라이드로 이동`,
    slideTitle: (n) => `슬라이드 ${n}`,
    slideBody: '스냅된 슬라이드만 또렷하게 보인다.',
    current: (index, total) => `현재 ${index} / ${total}`,
    stuck: '헤더가 고정됨',
    notStuck: '헤더가 제자리',
    more: '아래에 더 있음',
    headerTitle: '고정 헤더',
    itemLabel: (n) => `항목 ${n}`,
    carouselAria: '캐러셀 예제',
    fallbackTag: 'JS 마커와 버튼',
  },
  shape: {
    badge: 'SHAPE',
    title: '모서리 도형',
    hint: 'k 를 움직여 모서리 곡선을 바꿔 보자',
    keyword: 'corner-shape',
    keywords: { round: 'round', squircle: 'squircle', scoop: 'scoop', notch: 'notch', bevel: 'bevel', superellipse: 'superellipse(k)' },
    k: 'k',
    radius: '반지름',
    overlay: '윤곽 겹치기',
    viewNative: 'corner-shape',
    viewClip: 'clip-path: shape()',
    viewSvg: 'SVG path',
    viewCurve: '곡선',
    exponent: (n) => `n = 2^k = ${n}`,
    nativeMissing: 'corner-shape 미지원, border-radius 만 적용됨',
    clipMissing: 'shape() 미지원',
  },
};

const en: CssLabsCopy = {
  common: {
    reset: 'Reset',
    reducedMotionHint: 'Reduced motion is on, so movement and scaling are skipped',
    cssTitle: 'Applied CSS',
    edit: 'Edit',
    extraLabel: 'Extra declarations for',
    extraPlaceholder: 'color: tomato; opacity: 0.8',
    extraStats: (accepted, rejected) => `${accepted} applied, ${rejected} ignored`,
    engine: 'Engine',
    native: 'Native',
    fallback: 'JS fallback',
    nativeUnsupported: 'Not supported in this browser',
    checking: 'Checking',
  },
  anchor: {
    badge: 'ANCHOR',
    title: 'Anchor tether',
    hint: 'Drag the anchor to an edge',
    mode: 'Render',
    modes: { stage: 'Stage', popover: 'popover' },
    boundary: { stage: 'Boundary: stage', popover: 'Boundary: viewport (top layer)' },
    tactics: 'Try tactics',
    anchorWidth: 'Anchor width',
    matchWidth: 'Match width with anchor-size()',
    interest: 'Hover hint with interestfor',
    interestUnsupported: 'unsupported',
    applied: 'Applied placement',
    appliedLabels: {
      'none': 'Base: below, grows right',
      'flip-block': 'flip-block: above',
      'flip-inline': 'flip-inline: grows left',
      'flip-block flip-inline': 'flip-block flip-inline: above, left',
    },
    noFit: 'No candidate fits, so the base placement stays',
    anchorAria: 'Anchor. Drag or use the arrow keys to move it, Enter toggles the panel',
    panelTitle: 'Panel',
    panelBody: 'A panel tethered to the anchor. It flips to a fallback when it hits the boundary.',
    hintText: 'Opened by interestfor',
    engineFallback: 'Coordinates from computeFlipPlacement()',
    show: 'Show panel',
    hide: 'Hide panel',
  },
  discrete: {
    badge: 'DISCRETE',
    title: 'Discrete transitions',
    hint: 'Left snaps, right animates',
    target: 'Target',
    targets: { popover: 'popover', dialog: 'dialog', details: 'details' },
    variant: 'Mode',
    variants: { native: 'Native', fallback: 'data-closing fallback' },
    detailsEngine: 'Height',
    detailsEngines: { 'interpolate': 'interpolate-size', 'calc-size': 'calc-size()', 'grid': 'grid 0fr to 1fr' },
    speed: 'Duration scale',
    before: 'Before',
    after: 'After',
    open: 'Open',
    close: 'Close',
    running: 'Running',
    idle: 'none',
    popoverText: 'A top layer element appears and disappears.',
    dialogTitle: 'Dialog',
    dialogText: 'Esc or a click outside closes it as well.',
    summary: 'Show details',
    detailsText: 'Content that ends in height: auto. It grows to its real height when opened and shrinks back when closed, without measuring anything in JS.',
    unsupportedDetails: 'This browser has no ::details-content, so it opens without a transition',
  },
  logic: {
    badge: 'LOGIC',
    title: 'Component logic without JS',
    hint: 'Click an item to remove it and the angles are recomputed',
    demo: 'Demo',
    demos: { radial: 'Radial menu', variant: 'variant', attr: 'attr()' },
    radius: 'Radius',
    step: 'Delay step',
    add: 'Add',
    remove: 'Remove',
    toggle: 'Open / close',
    count: (n) => `${n} items`,
    itemAria: (n) => `Remove item ${n}`,
    centerAria: 'Toggle the menu',
    fallbackTag: 'Inline variable fallback',
    variant: 'variant',
    variants: { neutral: 'neutral', info: 'info', success: 'success', danger: 'danger' },
    containerCard: '@container style()',
    ifCard: 'if(style())',
    variantSample: 'Both syntaxes read the same --variant value',
    ifFallbackTag: 'data attribute fallback',
    value: 'Value',
    hue: 'Hue',
    attrNative: 'Typed attr() reads the attribute as a number',
    attrFallbackTag: 'CSS variable fallback',
  },
  carousel: {
    badge: 'SCROLL',
    title: 'Scroll UI',
    hint: 'Swipe sideways and watch the snap state',
    demo: 'Demo',
    demos: { carousel: 'Carousel', sticky: 'Sticky header' },
    slides: 'Slides',
    prev: 'Previous',
    next: 'Next',
    markerAria: (n) => `Go to slide ${n}`,
    slideTitle: (n) => `Slide ${n}`,
    slideBody: 'Only the snapped slide is drawn sharp.',
    current: (index, total) => `Current ${index} / ${total}`,
    stuck: 'Header is stuck',
    notStuck: 'Header in place',
    more: 'More below',
    headerTitle: 'Sticky header',
    itemLabel: (n) => `Item ${n}`,
    carouselAria: 'Carousel demo',
    fallbackTag: 'JS markers and buttons',
  },
  shape: {
    badge: 'SHAPE',
    title: 'Corner shapes',
    hint: 'Move k to reshape the corner curve',
    keyword: 'corner-shape',
    keywords: { round: 'round', squircle: 'squircle', scoop: 'scoop', notch: 'notch', bevel: 'bevel', superellipse: 'superellipse(k)' },
    k: 'k',
    radius: 'Radius',
    overlay: 'Overlay outline',
    viewNative: 'corner-shape',
    viewClip: 'clip-path: shape()',
    viewSvg: 'SVG path',
    viewCurve: 'Curve',
    exponent: (n) => `n = 2^k = ${n}`,
    nativeMissing: 'corner-shape is unsupported, only border-radius applies',
    clipMissing: 'shape() unsupported',
  },
};

const jp: CssLabsCopy = {
  common: {
    reset: 'リセット',
    reducedMotionHint: 'モーション軽減が有効なため、移動と拡大の効果を省いている',
    cssTitle: '適用中のCSS',
    edit: '編集',
    extraLabel: '追加の宣言：',
    extraPlaceholder: 'color: tomato; opacity: 0.8',
    extraStats: (accepted, rejected) => `${accepted}件を適用、${rejected}件を無視`,
    engine: 'エンジン',
    native: 'ネイティブ',
    fallback: 'JSフォールバック',
    nativeUnsupported: 'このブラウザでは未対応',
    checking: '確認中',
  },
  anchor: {
    badge: 'ANCHOR',
    title: 'アンカーテザー',
    hint: 'アンカーを端までドラッグしてみよう',
    mode: '表示',
    modes: { stage: 'ステージ', popover: 'popover' },
    boundary: { stage: '境界：ステージ', popover: '境界：ビューポート（トップレイヤー）' },
    tactics: '代替配置',
    anchorWidth: 'アンカー幅',
    matchWidth: 'anchor-size()で幅を合わせる',
    interest: 'ホバーヒント interestfor',
    interestUnsupported: '未対応',
    applied: '適用された配置',
    appliedLabels: {
      'none': '基本：下、右へ広がる',
      'flip-block': 'flip-block：上',
      'flip-inline': 'flip-inline：左へ広がる',
      'flip-block flip-inline': 'flip-block flip-inline：上、左',
    },
    noFit: '収まる候補がないため基本配置を維持',
    anchorAria: 'アンカー。ドラッグか矢印キーで移動し、Enterでパネルを開閉する',
    panelTitle: 'パネル',
    panelBody: 'アンカーに結び付いたパネル。境界に当たると代替配置へ反転する。',
    hintText: 'interestforで開いたヒント',
    engineFallback: 'computeFlipPlacement()で計算した座標',
    show: 'パネルを開く',
    hide: 'パネルを閉じる',
  },
  discrete: {
    badge: 'DISCRETE',
    title: '離散プロパティの遷移',
    hint: '左は瞬間的に切り替わり、右は滑らかに動く',
    target: '対象',
    targets: { popover: 'popover', dialog: 'dialog', details: 'details' },
    variant: '方式',
    variants: { native: 'ネイティブ', fallback: 'data-closingフォールバック' },
    detailsEngine: '高さ',
    detailsEngines: { 'interpolate': 'interpolate-size', 'calc-size': 'calc-size()', 'grid': 'grid 0fr → 1fr' },
    speed: '所要時間の倍率',
    before: 'Before',
    after: 'After',
    open: '開く',
    close: '閉じる',
    running: '実行中',
    idle: 'なし',
    popoverText: 'トップレイヤーの要素が現れて消える。',
    dialogTitle: 'ダイアログ',
    dialogText: 'Escキーか外側のクリックでも閉じる。',
    summary: '詳細を見る',
    detailsText: 'height: autoで終わるコンテンツ。開くと実際の高さまで滑らかに広がり、閉じると縮む。JSで高さを測る必要はない。',
    unsupportedDetails: 'このブラウザには::details-contentがないため、遷移なしで開く',
  },
  logic: {
    badge: 'LOGIC',
    title: 'JSなしのコンポーネントロジック',
    hint: '項目を押すと削除され、角度が再計算される',
    demo: 'デモ',
    demos: { radial: '放射状メニュー', variant: 'variant', attr: 'attr()' },
    radius: '半径',
    step: '遅延の間隔',
    add: '追加',
    remove: '削除',
    toggle: '開閉',
    count: (n) => `${n}件`,
    itemAria: (n) => `${n}番の項目を削除`,
    centerAria: 'メニューを開閉',
    fallbackTag: 'インライン変数フォールバック',
    variant: 'variant',
    variants: { neutral: 'neutral', info: 'info', success: 'success', danger: 'danger' },
    containerCard: '@container style()',
    ifCard: 'if(style())',
    variantSample: '同じ--variantの値を2つの構文が読む',
    ifFallbackTag: 'data属性フォールバック',
    value: '値',
    hue: '色相',
    attrNative: '型付きattr()で属性を数値として読む',
    attrFallbackTag: 'CSS変数フォールバック',
  },
  carousel: {
    badge: 'SCROLL',
    title: 'スクロールUI',
    hint: '左右にスワイプしてスナップの状態を見てみよう',
    demo: 'デモ',
    demos: { carousel: 'カルーセル', sticky: 'スティッキーヘッダー' },
    slides: 'スライド数',
    prev: '前へ',
    next: '次へ',
    markerAria: (n) => `${n}番のスライドへ移動`,
    slideTitle: (n) => `スライド ${n}`,
    slideBody: 'スナップしたスライドだけがくっきり表示される。',
    current: (index, total) => `現在 ${index} / ${total}`,
    stuck: 'ヘッダーが固定中',
    notStuck: 'ヘッダーは元の位置',
    more: '下にまだある',
    headerTitle: '固定ヘッダー',
    itemLabel: (n) => `項目 ${n}`,
    carouselAria: 'カルーセルのデモ',
    fallbackTag: 'JSのマーカーとボタン',
  },
  shape: {
    badge: 'SHAPE',
    title: '角の形状',
    hint: 'kを動かして角の曲線を変えてみよう',
    keyword: 'corner-shape',
    keywords: { round: 'round', squircle: 'squircle', scoop: 'scoop', notch: 'notch', bevel: 'bevel', superellipse: 'superellipse(k)' },
    k: 'k',
    radius: '半径',
    overlay: '輪郭を重ねる',
    viewNative: 'corner-shape',
    viewClip: 'clip-path: shape()',
    viewSvg: 'SVG path',
    viewCurve: '曲線',
    exponent: (n) => `n = 2^k = ${n}`,
    nativeMissing: 'corner-shape未対応のためborder-radiusのみ適用',
    clipMissing: 'shape()未対応',
  },
};

export const CSS_LABS_COPY: Record<LabLocale, CssLabsCopy> = { ko, en, jp };
