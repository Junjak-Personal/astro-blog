import type { EventLoopPresetId } from './eventLoopModel';
import type { SpeculationAction, SpeculationEagerness } from './speculationNavModel';
import type { YieldStrategy } from './taskYieldEngine';
import type { InpRating, LabLocale } from './types';

interface SchedulingLabsCopy {
  readonly common: {
    readonly reset: string;
    readonly reducedMotionHint: string;
    readonly ratingLabels: Record<InpRating, string>;
  };
  readonly eventLoop: {
    readonly badge: string;
    readonly title: string;
    readonly hint: string;
    readonly presetLabel: string;
    readonly presets: Record<EventLoopPresetId, string>;
    readonly enqueueLabel: string;
    readonly addClick: string;
    readonly addLongTask: string;
    readonly addMicrotask: string;
    readonly addTimeout: string;
    readonly addRaf: string;
    readonly step: string;
    readonly play: string;
    readonly pause: string;
    readonly callStack: string;
    readonly macroQueue: string;
    readonly microQueue: string;
    readonly rafRender: string;
    readonly emptyQueue: string;
    readonly idleStack: string;
    readonly paintPending: string;
    readonly paintClean: string;
    readonly clockLabel: string;
    readonly timelineLabel: string;
    readonly inpTitle: string;
    readonly inputDelay: string;
    readonly processingDuration: string;
    readonly presentationDelay: string;
    readonly totalInp: string;
    readonly starvationNotice: string;
    readonly waitingClick: string;
    readonly inpPending: string;
  };
  readonly taskYield: {
    readonly badge: string;
    readonly title: string;
    readonly hint: string;
    readonly nativeBadge: string;
    readonly fallbackBadge: string;
    readonly strategyLabel: string;
    readonly strategies: Record<YieldStrategy, string>;
    readonly itemsLabel: string;
    readonly budgetLabel: string;
    readonly noiseLabel: string;
    readonly run: string;
    readonly running: string;
    readonly cancel: string;
    readonly probeButton: string;
    readonly probeHint: string;
    readonly frameStripTitle: string;
    readonly budgetLineLabel: string;
    readonly longLineLabel: string;
    readonly totalTime: string;
    readonly maxFrameGap: string;
    readonly overBudget: string;
    readonly yieldCount: string;
    readonly probeInputDelay: string;
    readonly probePaintDelay: string;
    readonly probeTotal: string;
    readonly comparisonTitle: string;
    readonly colStrategy: string;
    readonly colTotal: string;
    readonly colMaxGap: string;
    readonly colOverBudget: string;
    readonly colYields: string;
    readonly colProbe: string;
    readonly noRunYet: string;
  };
  readonly workerTransfer: {
    readonly badge: string;
    readonly title: string;
    readonly hint: string;
    readonly workerActive: string;
    readonly workerFallback: string;
    readonly sizeLabel: string;
    readonly runClone: string;
    readonly runTransfer: string;
    readonly compareBoth: string;
    readonly mainThread: string;
    readonly workerThread: string;
    readonly beforeSend: string;
    readonly afterSend: string;
    readonly returnedSize: string;
    readonly detachedTag: string;
    readonly retainedTag: string;
    readonly duplicateNote: string;
    readonly zeroCopyNote: string;
    readonly postCallMs: string;
    readonly workerComputeMs: string;
    readonly roundTripMs: string;
    readonly checksumLabel: string;
    readonly histogramTitle: string;
    readonly comparisonTitle: string;
    readonly modeClone: string;
    readonly modeTransfer: string;
    readonly idlePrompt: string;
  };
  readonly speculationNav: {
    readonly badge: string;
    readonly title: string;
    readonly hint: string;
    readonly tabSpeculation: string;
    readonly tabNavigation: string;
    readonly specSupported: string;
    readonly specFallback: string;
    readonly navSupported: string;
    readonly navFallback: string;
    readonly eagernessLabel: string;
    readonly eagerness: Record<SpeculationEagerness, string>;
    readonly actionLabel: string;
    readonly actions: Record<SpeculationAction, string>;
    readonly linksLabel: string;
    readonly simulateHoverClick: string;
    readonly hoverElapsed: string;
    readonly clickWait: string;
    readonly savedTime: string;
    readonly memoryCost: string;
    readonly wasteRisk: string;
    readonly wasteLevels: Record<'low' | 'medium' | 'high', string>;
    readonly waterfallTitle: string;
    readonly phases: Record<'dns' | 'tls' | 'html' | 'render', string>;
    readonly preloaded: string;
    readonly onClickWait: string;
    readonly rulesSnippetTitle: string;
    readonly copyJson: string;
    readonly copiedJson: string;
    readonly abortModeLabel: string;
    readonly modeNoAbort: string;
    readonly modeAbortSignal: string;
    readonly routeAButton: string;
    readonly routeBButton: string;
    readonly runRaceButton: string;
    readonly intendedRoute: string;
    readonly renderedView: string;
    readonly staleBugBadge: string;
    readonly protectedBadge: string;
    readonly requestLogTitle: string;
    readonly statusPending: string;
    readonly statusCommitted: string;
    readonly statusAborted: string;
    readonly statusStale: string;
    readonly noNavLogYet: string;
  };
}

export const SCHED_LABS_COPY: Record<LabLocale, SchedulingLabsCopy> = {
  ko: {
    common: {
      reset: '초기화',
      reducedMotionHint: '모션 축소 적용됨',
      ratingLabels: {
        'good': '양호 (<= 200ms)',
        'needs-improvement': '개선 필요 (<= 500ms)',
        'poor': '나쁨 (> 500ms)',
      },
    },
    eventLoop: {
      badge: 'LAB 1',
      title: '이벤트 루프 · 마이크로태스크 · INP 구간 분해',
      hint: '작업을 큐에 넣고 Step 또는 Play로 소비 순서를 확인',
      presetLabel: '시나리오',
      presets: {
        'long-task-delay': 'Long Task 입력 지연',
        'microtask-starvation': 'Microtask 기아',
        'balanced-frame': '정상 프레임',
      },
      enqueueLabel: '큐 추가',
      addClick: '+ Click (INP)',
      addLongTask: '+ Long Task (80ms)',
      addMicrotask: '+ Promise.then',
      addTimeout: '+ setTimeout',
      addRaf: '+ rAF',
      step: '스텝',
      play: '재생',
      pause: '일시정지',
      callStack: '실행 중 (Call Stack)',
      macroQueue: '매크로태스크 큐',
      microQueue: '마이크로태스크 큐',
      rafRender: 'rAF · 렌더링',
      emptyQueue: '비어 있음',
      idleStack: '대기 중',
      paintPending: 'Paint 대기',
      paintClean: '클린',
      clockLabel: '시뮬레이션 시각',
      timelineLabel: '메인 스레드 타임라인',
      inpTitle: 'INP 3구간 분해',
      inputDelay: 'Input Delay',
      processingDuration: 'Processing',
      presentationDelay: 'Presentation',
      totalInp: 'Total INP',
      starvationNotice: '마이크로태스크 큐가 빌 때까지 rAF와 Paint가 차단됩니다.',
      waitingClick: 'Click (INP) 작업을 추가하고 실행하면 INP 구간이 계산됩니다.',
      inpPending: 'Paint 완료 대기 중',
    },
    taskYield: {
      badge: 'LAB 2',
      title: 'Long Task 분할 실측: Sync vs setTimeout(0) vs scheduler.yield()',
      hint: '연산 실행 중 입력 버튼을 눌러 실제 지연을 측정',
      nativeBadge: 'scheduler.yield() 지원',
      fallbackBadge: 'MessageChannel 폴백',
      strategyLabel: '전략',
      strategies: {
        sync: 'Sync Blocking',
        timeout: 'setTimeout(0)',
        yield: 'scheduler.yield()',
      },
      itemsLabel: '연산 항목 수',
      budgetLabel: '청크 예산',
      noiseLabel: '경합 매크로태스크 추가',
      run: '연산 실행',
      running: '실행 중...',
      cancel: '중단',
      probeButton: '입력 응답 테스트 (+1)',
      probeHint: '작업이 도는 동안 여러 번 눌러 Input / Paint 지연을 확인',
      frameStripTitle: '실시간 프레임 간격 스트립 (16.7ms / 50ms 기준선)',
      budgetLineLabel: '16.7ms 예산',
      longLineLabel: '50ms Long Task',
      totalTime: '총 소요 시간',
      maxFrameGap: '최대 프레임 간격',
      overBudget: '16.7ms 초과 프레임',
      yieldCount: '양보 횟수',
      probeInputDelay: '입력 지연',
      probePaintDelay: '페인트 지연',
      probeTotal: '클릭 응답 합계',
      comparisonTitle: '전략별 실측 비교',
      colStrategy: '전략',
      colTotal: '총 시간',
      colMaxGap: '최대 프레임',
      colOverBudget: '>16.7ms',
      colYields: '양보',
      colProbe: '최근 클릭',
      noRunYet: '아직 실행 기록이 없습니다.',
    },
    workerTransfer: {
      badge: 'LAB 3',
      title: 'Web Worker 직렬화 vs Transferable Zero-Copy 실측',
      hint: '인라인 Blob 워커와 대용량 Uint8Array 왕복 전송 비교',
      workerActive: 'Web Worker 활성',
      workerFallback: '워커 미지원 폴백',
      sizeLabel: '버퍼 크기',
      runClone: 'Structured Clone 실행',
      runTransfer: 'Transferable 실행',
      compareBoth: '둘 다 비교',
      mainThread: '메인 스레드 버퍼',
      workerThread: 'Web Worker',
      beforeSend: '전송 전',
      afterSend: '전송 직후 byteLength',
      returnedSize: '반환 수신',
      detachedTag: 'Detached (0 B)',
      retainedTag: '유지됨 (복사본 존재)',
      duplicateNote: '메인 스레드와 워커 메모리에 동일 크기가 중복 할당됩니다.',
      zeroCopyNote: 'ArrayBuffer 소유권만 이전해 메인 스레드 버퍼가 즉시 분리됩니다.',
      postCallMs: 'postMessage 호출',
      workerComputeMs: '워커 연산',
      roundTripMs: '왕복 합계',
      checksumLabel: '체크섬',
      histogramTitle: '워커가 계산한 16-bin 바이트 히스토그램',
      comparisonTitle: '전송 방식별 실측 기록',
      modeClone: 'Structured Clone',
      modeTransfer: 'Transferable',
      idlePrompt: '모드를 선택해 실제 Web Worker 왕복 전송을 측정하세요.',
    },
    speculationNav: {
      badge: 'LAB 4',
      title: 'Speculation Rules & Navigation API (AbortSignal)',
      hint: '예측 로딩 지연 비교와 비동기 라우트 경합 취소 실험',
      tabSpeculation: 'Speculation Rules',
      tabNavigation: 'Navigation & AbortSignal',
      specSupported: 'speculationrules 지원',
      specFallback: '점진적 향상 (미지원 브라우저)',
      navSupported: 'Navigation API 지원',
      navFallback: 'AbortController 폴백',
      eagernessLabel: 'eagerness',
      eagerness: {
        conservative: 'conservative (pointerdown)',
        moderate: 'moderate (hover 200ms)',
        eager: 'eager (hover 10ms)',
        immediate: 'immediate (즉시)',
      },
      actionLabel: '동작',
      actions: {
        prefetch: 'prefetch',
        prerender: 'prerender',
      },
      linksLabel: '링크에 마우스를 올린 뒤 클릭해 보세요',
      simulateHoverClick: '280ms 호버 → 클릭 시뮬레이션',
      hoverElapsed: '호버 유지 시간',
      clickWait: '클릭 후 체감 대기',
      savedTime: '단축 시간',
      memoryCost: '추정 메모리',
      wasteRisk: '미사용 낭비 위험',
      wasteLevels: {
        low: '낮음',
        medium: '중간',
        high: '높음',
      },
      waterfallTitle: '네트워크 · 렌더링 워터폴',
      phases: {
        dns: 'DNS',
        tls: 'TLS',
        html: 'HTML',
        render: 'Render',
      },
      preloaded: '클릭 전 완료',
      onClickWait: '클릭 후 대기',
      rulesSnippetTitle: '생성된 <script type="speculationrules">',
      copyJson: 'JSON 복사',
      copiedJson: '복사됨',
      abortModeLabel: '취소 정책',
      modeNoAbort: 'Abort 미적용 (경합 버그)',
      modeAbortSignal: 'AbortSignal 적용',
      routeAButton: '라우트 A (느림 · 1200ms)',
      routeBButton: '라우트 B (빠름 · 250ms)',
      runRaceButton: 'A → B 연속 클릭 재현',
      intendedRoute: '사용자 의도 라우트',
      renderedView: '화면에 반영된 응답',
      staleBugBadge: 'Stale 응답 덮어쓰기 발생',
      protectedBadge: '최신 라우트 일치 (이전 요청 취소)',
      requestLogTitle: '요청 타임라인 로그',
      statusPending: '요청 중',
      statusCommitted: '반영됨',
      statusAborted: 'AbortError 취소',
      statusStale: '지연 덮어쓰기',
      noNavLogYet: '라우트 A를 누른 직후 라우트 B를 누르거나 재현 버튼을 실행하세요.',
    },
  },
  en: {
    common: {
      reset: 'Reset',
      reducedMotionHint: 'Reduced motion',
      ratingLabels: {
        'good': 'Good (<= 200ms)',
        'needs-improvement': 'Needs Improvement (<= 500ms)',
        'poor': 'Poor (> 500ms)',
      },
    },
    eventLoop: {
      badge: 'LAB 1',
      title: 'Event Loop, Microtasks & INP Breakdown',
      hint: 'Queue tasks and step or play through main-thread order',
      presetLabel: 'Preset',
      presets: {
        'long-task-delay': 'Long Task Input Delay',
        'microtask-starvation': 'Microtask Starvation',
        'balanced-frame': 'Balanced Frame',
      },
      enqueueLabel: 'Enqueue',
      addClick: '+ Click (INP)',
      addLongTask: '+ Long Task (80ms)',
      addMicrotask: '+ Promise.then',
      addTimeout: '+ setTimeout',
      addRaf: '+ rAF',
      step: 'Step',
      play: 'Play',
      pause: 'Pause',
      callStack: 'Running (Call Stack)',
      macroQueue: 'Macrotask Queue',
      microQueue: 'Microtask Queue',
      rafRender: 'rAF · Render',
      emptyQueue: 'Empty',
      idleStack: 'Idle',
      paintPending: 'Paint Pending',
      paintClean: 'Clean',
      clockLabel: 'Simulated Clock',
      timelineLabel: 'Main-Thread Timeline',
      inpTitle: 'INP 3-Subpart Breakdown',
      inputDelay: 'Input Delay',
      processingDuration: 'Processing',
      presentationDelay: 'Presentation',
      totalInp: 'Total INP',
      starvationNotice: 'rAF and Paint remain blocked until the microtask queue drains completely.',
      waitingClick: 'Enqueue a Click (INP) task and step to measure INP subparts.',
      inpPending: 'Waiting for next Paint',
    },
    taskYield: {
      badge: 'LAB 2',
      title: 'Long Task Chunking: Sync vs setTimeout(0) vs scheduler.yield()',
      hint: 'Click the input probe while CPU work runs to measure live latency',
      nativeBadge: 'scheduler.yield() Native',
      fallbackBadge: 'MessageChannel Fallback',
      strategyLabel: 'Strategy',
      strategies: {
        sync: 'Sync Blocking',
        timeout: 'setTimeout(0)',
        yield: 'scheduler.yield()',
      },
      itemsLabel: 'Work items',
      budgetLabel: 'Chunk budget',
      noiseLabel: 'Add competing macrotasks',
      run: 'Run Workload',
      running: 'Running...',
      cancel: 'Stop',
      probeButton: 'Input Probe (+1)',
      probeHint: 'Tap repeatedly while work is active to measure input and paint delay',
      frameStripTitle: 'Live Frame Interval Strip (16.7ms / 50ms lines)',
      budgetLineLabel: '16.7ms budget',
      longLineLabel: '50ms Long Task',
      totalTime: 'Total Duration',
      maxFrameGap: 'Max Frame Gap',
      overBudget: 'Frames > 16.7ms',
      yieldCount: 'Yields',
      probeInputDelay: 'Input Delay',
      probePaintDelay: 'Paint Delay',
      probeTotal: 'Last Tap Latency',
      comparisonTitle: 'Measured Strategy Comparison',
      colStrategy: 'Strategy',
      colTotal: 'Total',
      colMaxGap: 'Max Frame',
      colOverBudget: '>16.7ms',
      colYields: 'Yields',
      colProbe: 'Last Tap',
      noRunYet: 'No recorded runs yet.',
    },
    workerTransfer: {
      badge: 'LAB 3',
      title: 'Web Worker Structured Clone vs Transferable Zero-Copy',
      hint: 'Real Blob worker round-trip with multi-megabyte Uint8Array',
      workerActive: 'Web Worker Ready',
      workerFallback: 'Worker Fallback',
      sizeLabel: 'Buffer size',
      runClone: 'Run Structured Clone',
      runTransfer: 'Run Transferable',
      compareBoth: 'Compare Both',
      mainThread: 'Main Thread Buffer',
      workerThread: 'Web Worker',
      beforeSend: 'Before postMessage',
      afterSend: 'After send byteLength',
      returnedSize: 'Returned',
      detachedTag: 'Detached (0 B)',
      retainedTag: 'Retained (Copied)',
      duplicateNote: 'Both main thread and worker allocate full copies of the buffer.',
      zeroCopyNote: 'ArrayBuffer ownership moves immediately, detaching the sender view.',
      postCallMs: 'postMessage Call',
      workerComputeMs: 'Worker Compute',
      roundTripMs: 'Round Trip',
      checksumLabel: 'Checksum',
      histogramTitle: 'Worker-Computed 16-Bin Byte Histogram',
      comparisonTitle: 'Transfer Mode Comparison',
      modeClone: 'Structured Clone',
      modeTransfer: 'Transferable',
      idlePrompt: 'Run either mode to measure real Web Worker transfer timing.',
    },
    speculationNav: {
      badge: 'LAB 4',
      title: 'Speculation Rules & Navigation API (AbortSignal)',
      hint: 'Compare eagerness head-starts and race-condition cancellation',
      tabSpeculation: 'Speculation Rules',
      tabNavigation: 'Navigation & AbortSignal',
      specSupported: 'speculationrules Supported',
      specFallback: 'Progressive Enhancement',
      navSupported: 'Navigation API Supported',
      navFallback: 'AbortController Fallback',
      eagernessLabel: 'eagerness',
      eagerness: {
        conservative: 'conservative (pointerdown)',
        moderate: 'moderate (hover 200ms)',
        eager: 'eager (hover 10ms)',
        immediate: 'immediate (on load)',
      },
      actionLabel: 'Action',
      actions: {
        prefetch: 'prefetch',
        prerender: 'prerender',
      },
      linksLabel: 'Hover a link, then click to inspect click-time wait',
      simulateHoverClick: 'Simulate 280ms Hover -> Click',
      hoverElapsed: 'Hover Duration',
      clickWait: 'Click-to-Render Wait',
      savedTime: 'Time Saved',
      memoryCost: 'Est. Memory',
      wasteRisk: 'Waste Risk',
      wasteLevels: {
        low: 'Low',
        medium: 'Medium',
        high: 'High',
      },
      waterfallTitle: 'Network & Render Waterfall',
      phases: {
        dns: 'DNS',
        tls: 'TLS',
        html: 'HTML',
        render: 'Render',
      },
      preloaded: 'Done before click',
      onClickWait: 'Remaining on click',
      rulesSnippetTitle: 'Generated <script type="speculationrules">',
      copyJson: 'Copy JSON',
      copiedJson: 'Copied',
      abortModeLabel: 'Cancellation',
      modeNoAbort: 'No Abort (Stale Bug)',
      modeAbortSignal: 'AbortSignal Enabled',
      routeAButton: 'Route A (Slow · 1200ms)',
      routeBButton: 'Route B (Fast · 250ms)',
      runRaceButton: 'Run A -> B Race',
      intendedRoute: 'Intended Route',
      renderedView: 'Rendered Response',
      staleBugBadge: 'Stale Overwrite Bug',
      protectedBadge: 'Matches Latest Route (Previous Aborted)',
      requestLogTitle: 'Request Timeline Log',
      statusPending: 'In Flight',
      statusCommitted: 'Committed',
      statusAborted: 'Aborted (AbortError)',
      statusStale: 'Stale Overwrite',
      noNavLogYet: 'Click Route A then Route B, or trigger the A -> B race button.',
    },
  },
  jp: {
    common: {
      reset: 'リセット',
      reducedMotionHint: '動きを抑制中',
      ratingLabels: {
        'good': '良好 (<= 200ms)',
        'needs-improvement': '改善が必要 (<= 500ms)',
        'poor': '不良 (> 500ms)',
      },
    },
    eventLoop: {
      badge: 'LAB 1',
      title: 'イベントループ・マイクロタスク・INP区間分解',
      hint: 'タスクをキューに追加し Step / Play で消費順序を確認',
      presetLabel: 'シナリオ',
      presets: {
        'long-task-delay': 'Long Task 入力遅延',
        'microtask-starvation': 'Microtask 飢餓',
        'balanced-frame': '通常フレーム',
      },
      enqueueLabel: 'キュー追加',
      addClick: '+ Click (INP)',
      addLongTask: '+ Long Task (80ms)',
      addMicrotask: '+ Promise.then',
      addTimeout: '+ setTimeout',
      addRaf: '+ rAF',
      step: 'ステップ',
      play: '再生',
      pause: '一時停止',
      callStack: '実行中 (Call Stack)',
      macroQueue: 'マクロタスクキュー',
      microQueue: 'マイクロタスクキュー',
      rafRender: 'rAF・レンダリング',
      emptyQueue: '空',
      idleStack: '待機中',
      paintPending: 'Paint 待機',
      paintClean: 'クリーン',
      clockLabel: '仮想クロック',
      timelineLabel: 'メインスレッドタイムライン',
      inpTitle: 'INP 3区間分解',
      inputDelay: 'Input Delay',
      processingDuration: 'Processing',
      presentationDelay: 'Presentation',
      totalInp: 'Total INP',
      starvationNotice: 'マイクロタスクキューが空になるまで rAF と Paint がブロックされます。',
      waitingClick: 'Click (INP) タスクを追加して実行すると INP 区間が算出されます。',
      inpPending: 'Paint 完了待機中',
    },
    taskYield: {
      badge: 'LAB 2',
      title: 'Long Task 分割実測: Sync vs setTimeout(0) vs scheduler.yield()',
      hint: '処理実行中に入力ボタンを押し実測レイテンシを比較',
      nativeBadge: 'scheduler.yield() 対応',
      fallbackBadge: 'MessageChannel フォールバック',
      strategyLabel: '戦略',
      strategies: {
        sync: 'Sync Blocking',
        timeout: 'setTimeout(0)',
        yield: 'scheduler.yield()',
      },
      itemsLabel: '処理件数',
      budgetLabel: 'チャンク予算',
      noiseLabel: '競合マクロタスクを追加',
      run: '処理を実行',
      running: '実行中...',
      cancel: '停止',
      probeButton: '入力応答テスト (+1)',
      probeHint: '実行中に複数回押して Input / Paint 遅延を測定',
      frameStripTitle: 'リアルタイムフレーム間隔ストリップ (16.7ms / 50ms 基準線)',
      budgetLineLabel: '16.7ms 予算',
      longLineLabel: '50ms Long Task',
      totalTime: '総所要時間',
      maxFrameGap: '最大フレーム間隔',
      overBudget: '16.7ms 超過フレーム',
      yieldCount: '譲渡回数',
      probeInputDelay: '入力遅延',
      probePaintDelay: 'ペイント遅延',
      probeTotal: '直近クリック遅延',
      comparisonTitle: '戦略別の実測比較',
      colStrategy: '戦略',
      colTotal: '総時間',
      colMaxGap: '最大フレーム',
      colOverBudget: '>16.7ms',
      colYields: '譲渡',
      colProbe: '直近入力',
      noRunYet: '実行記録はまだありません。',
    },
    workerTransfer: {
      badge: 'LAB 3',
      title: 'Web Worker 直列化 vs Transferable Zero-Copy 実測',
      hint: 'インライン Blob Worker と大容量 Uint8Array の往復転送を比較',
      workerActive: 'Web Worker 稼働',
      workerFallback: 'Worker フォールバック',
      sizeLabel: 'バッファサイズ',
      runClone: 'Structured Clone 実行',
      runTransfer: 'Transferable 実行',
      compareBoth: '両方を比較',
      mainThread: 'メインスレッド側',
      workerThread: 'Web Worker',
      beforeSend: '送信前',
      afterSend: '送信直後 byteLength',
      returnedSize: '返却受信',
      detachedTag: 'Detached (0 B)',
      retainedTag: '保持 (コピー発生)',
      duplicateNote: 'メインスレッドと Worker の双方に同一サイズのメモリが確保されます。',
      zeroCopyNote: 'ArrayBuffer の所有権のみ移動し送信元のビューは即座に分離されます。',
      postCallMs: 'postMessage 呼び出し',
      workerComputeMs: 'Worker 演算',
      roundTripMs: '往復合計',
      checksumLabel: 'チェックサム',
      histogramTitle: 'Worker が算出した 16-bin バイトヒストグラム',
      comparisonTitle: '転送方式別の実測記録',
      modeClone: 'Structured Clone',
      modeTransfer: 'Transferable',
      idlePrompt: '方式を選んで Web Worker 往復転送を実測してください。',
    },
    speculationNav: {
      badge: 'LAB 4',
      title: 'Speculation Rules & Navigation API (AbortSignal)',
      hint: '投機的読み込みの待機差と非同期ルート競合キャンセルを検証',
      tabSpeculation: 'Speculation Rules',
      tabNavigation: 'Navigation & AbortSignal',
      specSupported: 'speculationrules 対応',
      specFallback: 'プログレッシブ拡張',
      navSupported: 'Navigation API 対応',
      navFallback: 'AbortController フォールバック',
      eagernessLabel: 'eagerness',
      eagerness: {
        conservative: 'conservative (pointerdown)',
        moderate: 'moderate (hover 200ms)',
        eager: 'eager (hover 10ms)',
        immediate: 'immediate (即時)',
      },
      actionLabel: '種別',
      actions: {
        prefetch: 'prefetch',
        prerender: 'prerender',
      },
      linksLabel: 'リンクにポインタを合わせてクリックしてください',
      simulateHoverClick: '280ms ホバー → クリック再現',
      hoverElapsed: 'ホバー時間',
      clickWait: 'クリック後待機',
      savedTime: '短縮時間',
      memoryCost: '推定メモリ',
      wasteRisk: '無駄読み込みリスク',
      wasteLevels: {
        low: '低',
        medium: '中',
        high: '高',
      },
      waterfallTitle: 'ネットワーク・描画ウォーターフォール',
      phases: {
        dns: 'DNS',
        tls: 'TLS',
        html: 'HTML',
        render: 'Render',
      },
      preloaded: 'クリック前完了',
      onClickWait: 'クリック後待機',
      rulesSnippetTitle: '生成された <script type="speculationrules">',
      copyJson: 'JSON コピー',
      copiedJson: 'コピー済み',
      abortModeLabel: 'キャンセル制御',
      modeNoAbort: 'Abort なし (競合バグ)',
      modeAbortSignal: 'AbortSignal あり',
      routeAButton: 'ルート A (遅い · 1200ms)',
      routeBButton: 'ルート B (速い · 250ms)',
      runRaceButton: 'A → B 連続クリック再現',
      intendedRoute: '意図したルート',
      renderedView: '画面に反映された応答',
      staleBugBadge: '古い応答による上書き発生',
      protectedBadge: '最新ルート一致 (前の要求を中断)',
      requestLogTitle: 'リクエストログ',
      statusPending: '通信中',
      statusCommitted: '反映済み',
      statusAborted: 'AbortError 中断',
      statusStale: '遅延上書き',
      noNavLogYet: 'ルート A の直後にルート B を押すか再現ボタンを実行してください。',
    },
  },
};
