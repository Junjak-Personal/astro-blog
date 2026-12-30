import type { GlitchScenario } from './glitchModel';
import type { PresetId } from './graphPresets';
import type { HeatmapMode } from './heatmapModel';
import type { TraceEvent } from './reactiveCore';
import type { LabLocale } from './types';

export interface SignalsLabsCopy {
  common: {
    reset: string;
    play: string;
    pause: string;
    reducedMotionHint: string;
    offscreenPaused: string;
  };
  graph: {
    badge: string;
    title: string;
    hint: string;
    preset: string;
    presets: Record<PresetId, string>;
    actions: Record<string, string>;
    mode: string;
    modes: { auto: string; step: string };
    next: string;
    speed: string;
    phase: { idle: string; push: string; pull: string; done: string };
    legend: { clean: string; check: string; dirty: string };
    tags: { equal: string; unchanged: string };
    readNode: (name: string) => string;
    ariaGraph: string;
    nothingHappened: string;
    caption: (event: TraceEvent, nameOf: (id: number) => string) => string;
  };
  glitch: {
    badge: string;
    title: string;
    hint: string;
    scenario: string;
    scenarios: Record<GlitchScenario, string>;
    run: (first: string, last: string) => string;
    graphLine: string;
    invariant: string;
    naive: { title: string; sub: string };
    pushPull: { title: string; sub: string };
    runs: string;
    glitches: string;
    empty: string;
    glitchTag: string;
    update: string;
  };
  heatmap: {
    badge: string;
    title: string;
    hint: string;
    mode: string;
    modes: Record<HeatmapMode, string>;
    rate: string;
    cells: string;
    stats: { renders: string; writes: string; update: string; frame: string };
    boardLabel: string;
    note: string;
    mobileBoard: string;
  };
  sheet: {
    badge: string;
    title: string;
    hint: string;
    cycle: string;
    divZero: string;
    region: string;
    cellLabel: (key: string) => string;
    recomputes: (count: number) => string;
    legendIn: string;
    legendOut: string;
    legendCount: string;
    corner: string;
    formulaBar: string;
    selectHint: string;
  };
}

const KO: SignalsLabsCopy = {
  common: {
    reset: '초기화',
    play: '재생',
    pause: '일시정지',
    reducedMotionHint: '움직임 줄이기 설정으로 자동 재생을 끄고 시작한다',
    offscreenPaused: '화면 밖이라 멈춤',
  },
  graph: {
    badge: 'LAB 1',
    title: '그래프 전파',
    hint: '버튼으로 값을 바꾸고 push와 pull을 따라간다',
    preset: '그래프',
    presets: { diamond: '다이아몬드', cutoff: '동등성 컷오프', dynamic: '동적 의존성' },
    actions: {
      'a-inc': 'a +1',
      'b-inc': 'b +1',
      'a-inc1': 'a +1',
      'a-inc2': 'a +2',
      'toggle': 'show 토글',
    },
    mode: '진행',
    modes: { auto: '자동', step: '스텝' },
    next: '다음 이벤트',
    speed: '속도',
    phase: {
      idle: '대기: 값을 바꾸면 전파가 시작된다',
      push: 'push: 사용자 코드 없이 표시만 한다',
      pull: 'pull: 읽는 쪽이 필요한 노드만 다시 계산한다',
      done: '끝: 그래프가 다시 일관된 상태다',
    },
    legend: { clean: 'CLEAN', check: 'CHECK', dirty: 'DIRTY' },
    tags: { equal: '컷오프', unchanged: '생략' },
    readNode: (name) => `${name} 읽기`,
    ariaGraph: '의존성 그래프. 화살표는 값이 흐르는 방향이다.',
    nothingHappened: '이 값을 읽는 노드가 없어 아무것도 표시되지 않았다',
    caption: (event, nameOf) => {
      switch (event.type) {
        case 'set':
          return `${event.name} = ${event.value}`;
        case 'mark-dirty':
          return `${event.name}: DIRTY`;
        case 'mark-check':
          return `${event.name}: CHECK`;
        case 'recompute':
          return `${event.name} 재계산 → ${event.value}`;
        case 'skip-equal':
          return event.reason === 'equal'
            ? `${event.name} 결과가 같아 전파를 멈춘다`
            : `${event.name} 입력이 그대로라 재계산하지 않는다`;
        case 'effect-run':
          return `${event.name} 실행`;
        case 'link':
          return `${event.name} ← ${nameOf(event.sourceId)} 의존성 추가`;
        case 'unlink':
          return `${event.name} ← ${nameOf(event.sourceId)} 의존성 제거`;
        case 'cycle':
          return `${event.name}: 순환 감지`;
        case 'dispose':
          return `${event.name} 해제`;
      }
    },
  },
  glitch: {
    badge: 'LAB 2',
    title: 'Glitch 비교',
    hint: '같은 그래프에 같은 업데이트를 두 엔진으로 돌린다',
    scenario: '업데이트',
    scenarios: { single: 'firstName만', batch: 'batch로 둘 다', sequential: 'batch 없이 둘 다' },
    run: (first, last) => `${first} ${last} 적용`,
    graphLine: 'firstName, lastName → fullName, initials → effect',
    invariant: 'effect는 initials가 fullName의 머리글자와 같은지 확인한다. 다르면 중간 상태를 본 것이다.',
    naive: { title: 'Naive push', sub: '바뀌는 즉시 하위를 전부 실행' },
    pushPull: { title: 'Push-pull', sub: '표시 후 effect에서 한 번에 pull' },
    runs: 'effect 실행',
    glitches: 'glitch',
    empty: '업데이트를 적용하면 effect 로그가 쌓인다',
    glitchTag: 'glitch',
    update: '업데이트',
  },
  heatmap: {
    badge: 'LAB 3',
    title: '렌더 히트맵',
    hint: '같은 갱신을 세 가지 방식으로 그린다',
    mode: '방식',
    modes: { state: 'React state', memo: 'React memo', signals: 'Signals' },
    rate: '갱신 주기',
    cells: '틱당 셀',
    stats: { renders: '셀 렌더/s', writes: 'DOM write/s', update: '갱신 ms', frame: '프레임 ms' },
    boardLabel: '무작위로 갱신되는 시세 보드',
    note: '이 기기에서 실시간으로 잰 값이다. 개발 빌드와 배경 탭에서는 다르게 나온다.',
    mobileBoard: '좁은 화면에서는 12×12로 줄인다',
  },
  sheet: {
    badge: 'LAB 4',
    title: '미니 스프레드시트',
    hint: '셀을 누르면 의존 화살표와 재계산 횟수가 보인다',
    cycle: '순환 만들기',
    divZero: '0으로 나누기',
    region: '스프레드시트. 셀을 선택해 수식을 편집한다.',
    cellLabel: (key) => `셀 ${key}`,
    recomputes: (count) => `재계산 ${count}회`,
    legendIn: '입력',
    legendOut: '출력',
    legendCount: '재계산 횟수',
    corner: '셀',
    formulaBar: '수식 입력줄',
    selectHint: '셀을 선택하면 수식과 의존 화살표가 표시된다',
  },
};

const EN: SignalsLabsCopy = {
  common: {
    reset: 'Reset',
    play: 'Play',
    pause: 'Pause',
    reducedMotionHint: 'Reduced motion is on, so autoplay starts off',
    offscreenPaused: 'Paused while off screen',
  },
  graph: {
    badge: 'LAB 1',
    title: 'Graph propagation',
    hint: 'Change a value and follow push, then pull',
    preset: 'Graph',
    presets: { diamond: 'Diamond', cutoff: 'Equality cutoff', dynamic: 'Dynamic deps' },
    actions: {
      'a-inc': 'a +1',
      'b-inc': 'b +1',
      'a-inc1': 'a +1',
      'a-inc2': 'a +2',
      'toggle': 'Toggle show',
    },
    mode: 'Play',
    modes: { auto: 'Auto', step: 'Step' },
    next: 'Next event',
    speed: 'Speed',
    phase: {
      idle: 'Idle: change a value to start a propagation',
      push: 'push: marks nodes without running user code',
      pull: 'pull: the reader recomputes only what it needs',
      done: 'Done: the graph is consistent again',
    },
    legend: { clean: 'CLEAN', check: 'CHECK', dirty: 'DIRTY' },
    tags: { equal: 'cutoff', unchanged: 'skipped' },
    readNode: (name) => `Read ${name}`,
    ariaGraph: 'Dependency graph. Arrows point in the direction values flow.',
    nothingHappened: 'No node reads this value, so nothing was marked',
    caption: (event, nameOf) => {
      switch (event.type) {
        case 'set':
          return `${event.name} = ${event.value}`;
        case 'mark-dirty':
          return `${event.name}: DIRTY`;
        case 'mark-check':
          return `${event.name}: CHECK`;
        case 'recompute':
          return `${event.name} recomputes to ${event.value}`;
        case 'skip-equal':
          return event.reason === 'equal'
            ? `${event.name} produced an equal value, propagation stops`
            : `${event.name} inputs are unchanged, no recompute`;
        case 'effect-run':
          return `${event.name} runs`;
        case 'link':
          return `${event.name} now depends on ${nameOf(event.sourceId)}`;
        case 'unlink':
          return `${event.name} no longer depends on ${nameOf(event.sourceId)}`;
        case 'cycle':
          return `${event.name}: cycle detected`;
        case 'dispose':
          return `${event.name} disposed`;
      }
    },
  },
  glitch: {
    badge: 'LAB 2',
    title: 'Glitch comparison',
    hint: 'Run the same update on the same graph with two engines',
    scenario: 'Update',
    scenarios: { single: 'firstName only', batch: 'Both in batch', sequential: 'Both, no batch' },
    run: (first, last) => `Apply ${first} ${last}`,
    graphLine: 'firstName, lastName → fullName, initials → effect',
    invariant: 'The effect checks that initials match fullName. A mismatch means it saw a half-updated graph.',
    naive: { title: 'Naive push', sub: 'Runs everything below at once on every write' },
    pushPull: { title: 'Push-pull', sub: 'Mark first, then pull once from the effect' },
    runs: 'effect runs',
    glitches: 'glitches',
    empty: 'Apply an update to fill the effect log',
    glitchTag: 'glitch',
    update: 'update',
  },
  heatmap: {
    badge: 'LAB 3',
    title: 'Render heatmap',
    hint: 'Draw the same updates three different ways',
    mode: 'Mode',
    modes: { state: 'React state', memo: 'React memo', signals: 'Signals' },
    rate: 'Update rate',
    cells: 'Cells per tick',
    stats: { renders: 'cell renders/s', writes: 'DOM writes/s', update: 'update ms', frame: 'frame ms' },
    boardLabel: 'Quote board with randomly updating cells',
    note: 'Measured live on this device. Dev builds and background tabs give different numbers.',
    mobileBoard: 'The board shrinks to 12×12 on narrow screens',
  },
  sheet: {
    badge: 'LAB 4',
    title: 'Mini spreadsheet',
    hint: 'Select a cell to see dependency arrows and recompute counts',
    cycle: 'Make a cycle',
    divZero: 'Divide by zero',
    region: 'Spreadsheet. Select a cell to edit its formula.',
    cellLabel: (key) => `Cell ${key}`,
    recomputes: (count) => `${count} recomputes`,
    legendIn: 'inputs',
    legendOut: 'outputs',
    legendCount: 'recompute count',
    corner: 'Cell',
    formulaBar: 'Formula bar',
    selectHint: 'Select a cell to inspect its formula and dependency arrows',
  },
};

const JP: SignalsLabsCopy = {
  common: {
    reset: 'リセット',
    play: '再生',
    pause: '一時停止',
    reducedMotionHint: '動きの軽減設定のため、自動再生はオフで始まる',
    offscreenPaused: '画面外のため停止中',
  },
  graph: {
    badge: 'LAB 1',
    title: 'グラフの伝播',
    hint: '値を変えて push と pull を追う',
    preset: 'グラフ',
    presets: { diamond: 'ダイヤモンド', cutoff: '等価カットオフ', dynamic: '動的依存' },
    actions: {
      'a-inc': 'a +1',
      'b-inc': 'b +1',
      'a-inc1': 'a +1',
      'a-inc2': 'a +2',
      'toggle': 'show 切替',
    },
    mode: '進行',
    modes: { auto: '自動', step: 'ステップ' },
    next: '次のイベント',
    speed: '速度',
    phase: {
      idle: '待機: 値を変えると伝播が始まる',
      push: 'push: ユーザーコードを動かさず印を付けるだけ',
      pull: 'pull: 読む側が必要なノードだけ再計算する',
      done: '完了: グラフは再び一貫した状態',
    },
    legend: { clean: 'CLEAN', check: 'CHECK', dirty: 'DIRTY' },
    tags: { equal: 'カット', unchanged: '省略' },
    readNode: (name) => `${name} を読む`,
    ariaGraph: '依存グラフ。矢印は値が流れる向き。',
    nothingHappened: 'この値を読むノードがないため、何も印が付かなかった',
    caption: (event, nameOf) => {
      switch (event.type) {
        case 'set':
          return `${event.name} = ${event.value}`;
        case 'mark-dirty':
          return `${event.name}: DIRTY`;
        case 'mark-check':
          return `${event.name}: CHECK`;
        case 'recompute':
          return `${event.name} を再計算 → ${event.value}`;
        case 'skip-equal':
          return event.reason === 'equal'
            ? `${event.name} の結果が同じなので伝播を止める`
            : `${event.name} は入力が変わらないので再計算しない`;
        case 'effect-run':
          return `${event.name} を実行`;
        case 'link':
          return `${event.name} ← ${nameOf(event.sourceId)} 依存を追加`;
        case 'unlink':
          return `${event.name} ← ${nameOf(event.sourceId)} 依存を解除`;
        case 'cycle':
          return `${event.name}: 循環を検出`;
        case 'dispose':
          return `${event.name} を破棄`;
      }
    },
  },
  glitch: {
    badge: 'LAB 2',
    title: 'Glitch の比較',
    hint: '同じグラフに同じ更新を二つのエンジンで流す',
    scenario: '更新',
    scenarios: { single: 'firstName のみ', batch: 'batch で両方', sequential: 'batch なしで両方' },
    run: (first, last) => `${first} ${last} を適用`,
    graphLine: 'firstName, lastName → fullName, initials → effect',
    invariant: 'effect は initials が fullName の頭文字と一致するか確認する。ずれていれば途中の状態を見たことになる。',
    naive: { title: 'Naive push', sub: '書き込みのたびに下流をすべて実行' },
    pushPull: { title: 'Push-pull', sub: '印を付けてから effect で一度だけ pull' },
    runs: 'effect 実行',
    glitches: 'glitch',
    empty: '更新を適用すると effect のログが溜まる',
    glitchTag: 'glitch',
    update: '更新',
  },
  heatmap: {
    badge: 'LAB 3',
    title: 'レンダーヒートマップ',
    hint: '同じ更新を三つの方式で描画する',
    mode: '方式',
    modes: { state: 'React state', memo: 'React memo', signals: 'Signals' },
    rate: '更新周期',
    cells: 'ティックあたりのセル',
    stats: { renders: 'セル描画/s', writes: 'DOM write/s', update: '更新 ms', frame: 'フレーム ms' },
    boardLabel: 'ランダムに更新される相場ボード',
    note: 'この端末でリアルタイムに計測した値。開発ビルドやバックグラウンドのタブでは異なる値になる。',
    mobileBoard: '狭い画面では 12×12 に縮小する',
  },
  sheet: {
    badge: 'LAB 4',
    title: 'ミニスプレッドシート',
    hint: 'セルを選ぶと依存の矢印と再計算回数が見える',
    cycle: '循環を作る',
    divZero: '0 で割る',
    region: 'スプレッドシート。セルを選んで数式を編集する。',
    cellLabel: (key) => `セル ${key}`,
    recomputes: (count) => `再計算 ${count} 回`,
    legendIn: '入力',
    legendOut: '出力',
    legendCount: '再計算回数',
    corner: 'セル',
    formulaBar: '数式バー',
    selectHint: 'セルを選ぶと数式と依存矢印が表示される',
  },
};

export const SIGNALS_LABS_COPY: Record<LabLocale, SignalsLabsCopy> = { ko: KO, en: EN, jp: JP };
