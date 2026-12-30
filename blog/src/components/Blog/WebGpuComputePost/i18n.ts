import type { LabLocale } from './types';

export interface WebGpuLabsCopy {
  common: {
    reset: string;
    play: string;
    pause: string;
    reducedMotionHint: string;
    backendWebGpu: string;
    backendCpu: string;
    backendToggleLabel: string;
    wgslShow: string;
    wgslHide: string;
    wgslTitle: string;
    fpsUnit: string;
    msUnit: string;
  };
  workgroup: {
    badge: string;
    title: string;
    hint: string;
    arraySize: string;
    addressing: string;
    sequential: string;
    interleaved: string;
    prevStep: string;
    nextStep: string;
    reseed: string;
    stepLabel: string;
    barrierLabel: string;
    parallelSteps: string;
    sequentialOps: string;
    activeThreads: string;
    exactSum: string;
    gpuVerify: string;
    gpuVerified: string;
    phaseLoad: string;
    phaseReduce: string;
    phaseMerge: string;
    phaseDone: string;
    inspectorEmpty: string;
    workgroupPrefix: string;
  };
  rd: {
    badge: string;
    title: string;
    hint: string;
    preset: string;
    presets: {
      coral: string;
      mitosis: string;
      labyrinth: string;
      spots: string;
    };
    colormap: string;
    colormaps: {
      ink: string;
      thermal: string;
      bio: string;
    };
    feedRate: string;
    killRate: string;
    seedBurst: string;
    canvasLabel: string;
  };
  boids: {
    badge: string;
    title: string;
    hint: string;
    count: string;
    pointerMode: string;
    repel: string;
    attract: string;
    perception: string;
    separation: string;
    alignment: string;
    cohesion: string;
    canvasLabel: string;
  };
  slime: {
    badge: string;
    title: string;
    hint: string;
    preset: string;
    presets: {
      veins: string;
      rings: string;
      web: string;
      pulse: string;
    };
    sensorAngle: string;
    sensorDist: string;
    decayRate: string;
    dropFood: string;
    canvasLabel: string;
  };
}

export const WEBGPU_LABS_COPY: Record<LabLocale, WebGpuLabsCopy> = {
  ko: {
    common: {
      reset: '초기화',
      play: '재생',
      pause: '일시정지',
      reducedMotionHint: '모션 축소 활성',
      backendWebGpu: 'WebGPU Compute',
      backendCpu: 'CPU Fallback',
      backendToggleLabel: '연산 백엔드 전환',
      wgslShow: 'WGSL 보기',
      wgslHide: 'WGSL 접기',
      wgslTitle: 'WGSL Compute Shader',
      fpsUnit: 'FPS',
      msUnit: 'ms',
    },
    workgroup: {
      badge: 'LAB 01',
      title: '워크그룹 트리 리덕션과 배리어 동기화',
      hint: '스텝 이동 또는 셀 클릭으로 스레드 ID 확인',
      arraySize: '배열 크기',
      addressing: '주소 지정',
      sequential: '순차 (Sequential)',
      interleaved: '교차 (Interleaved)',
      prevStep: '이전',
      nextStep: '다음',
      reseed: '새 배열',
      stepLabel: '단계',
      barrierLabel: 'workgroupBarrier() 동기화 지점',
      parallelSteps: '병렬 스텝',
      sequentialOps: '순차 덧셈',
      activeThreads: '활성 스레드',
      exactSum: '최종 합',
      gpuVerify: 'GPU 검증',
      gpuVerified: 'GPU 일치',
      phaseLoad: '1. 전역 버퍼 → var<workgroup> 공유 메모리 적재',
      phaseReduce: '2. 워크그룹 내부 트리 리덕션',
      phaseMerge: '3. 워크그룹 부분합 최종 병합',
      phaseDone: '4. 리덕션 완료',
      inspectorEmpty: '셀을 선택하면 workgroup_id / local_invocation_id / global_invocation_id 를 표시한다.',
      workgroupPrefix: 'WG',
    },
    rd: {
      badge: 'LAB 02',
      title: 'Gray-Scott 반응-확산 (Ping-Pong Buffer)',
      hint: '캔버스를 드래그해 화학물질 V 주입',
      preset: '프리셋',
      presets: {
        coral: 'Coral',
        mitosis: 'Mitosis',
        labyrinth: 'Labyrinth',
        spots: 'Spots',
      },
      colormap: '컬러맵',
      colormaps: {
        ink: 'Ink',
        thermal: 'Thermal',
        bio: 'Bio',
      },
      feedRate: 'Feed (F)',
      killRate: 'Kill (k)',
      seedBurst: '중앙 시드',
      canvasLabel: 'Gray-Scott 반응-확산 시뮬레이션 캔버스. 드래그해 화학물질 V를 칠할 수 있다.',
    },
    boids: {
      badge: 'LAB 03',
      title: 'Boids 군집 시뮬레이션 (Storage Ping-Pong)',
      hint: '포인터 드래그로 군집 회피 또는 유인',
      count: '개체 수',
      pointerMode: '포인터 힘',
      repel: '회피 (포식자)',
      attract: '유인 (먹이)',
      perception: '시야 반경',
      separation: '분리',
      alignment: '정렬',
      cohesion: '응집',
      canvasLabel: 'Boids 군집 시뮬레이션 캔버스. 포인터를 움직여 군집을 유인하거나 흩어뜨릴 수 있다.',
    },
    slime: {
      badge: 'LAB 04',
      title: '점균류 네트워크 (2-Pass Compute + Atomic)',
      hint: '캔버스를 탭해 먹이원(페로몬) 투하',
      preset: '프리셋',
      presets: {
        veins: 'Veins',
        rings: 'Rings',
        web: 'Web',
        pulse: 'Pulse',
      },
      sensorAngle: '센서 각도',
      sensorDist: '센서 거리',
      decayRate: '감쇠율',
      dropFood: '먹이 투하',
      canvasLabel: '점균류 네트워크 시뮬레이션 캔버스. 클릭하거나 탭해 먹이원을 추가할 수 있다.',
    },
  },
  en: {
    common: {
      reset: 'Reset',
      play: 'Play',
      pause: 'Pause',
      reducedMotionHint: 'Reduced motion active',
      backendWebGpu: 'WebGPU Compute',
      backendCpu: 'CPU Fallback',
      backendToggleLabel: 'Switch compute backend',
      wgslShow: 'Show WGSL',
      wgslHide: 'Hide WGSL',
      wgslTitle: 'WGSL Compute Shader',
      fpsUnit: 'FPS',
      msUnit: 'ms',
    },
    workgroup: {
      badge: 'LAB 01',
      title: 'Workgroup Tree Reduction & Barrier Sync',
      hint: 'Step through reduction or select a thread cell',
      arraySize: 'Array Size',
      addressing: 'Addressing',
      sequential: 'Sequential',
      interleaved: 'Interleaved',
      prevStep: 'Prev',
      nextStep: 'Next',
      reseed: 'New Data',
      stepLabel: 'Step',
      barrierLabel: 'workgroupBarrier() sync point',
      parallelSteps: 'Parallel Steps',
      sequentialOps: 'Sequential Adds',
      activeThreads: 'Active Threads',
      exactSum: 'Final Sum',
      gpuVerify: 'GPU Check',
      gpuVerified: 'GPU Match',
      phaseLoad: '1. Global buffer → var<workgroup> shared memory load',
      phaseReduce: '2. Intra-workgroup parallel tree reduction',
      phaseMerge: '3. Merge per-workgroup partial sums',
      phaseDone: '4. Reduction complete',
      inspectorEmpty: 'Select any cell to inspect workgroup_id, local_invocation_id, and global_invocation_id.',
      workgroupPrefix: 'WG',
    },
    rd: {
      badge: 'LAB 02',
      title: 'Gray-Scott Reaction-Diffusion (Ping-Pong Buffer)',
      hint: 'Drag on canvas to inject chemical V',
      preset: 'Preset',
      presets: {
        coral: 'Coral',
        mitosis: 'Mitosis',
        labyrinth: 'Labyrinth',
        spots: 'Spots',
      },
      colormap: 'Colormap',
      colormaps: {
        ink: 'Ink',
        thermal: 'Thermal',
        bio: 'Bio',
      },
      feedRate: 'Feed (F)',
      killRate: 'Kill (k)',
      seedBurst: 'Center Seed',
      canvasLabel: 'Gray-Scott reaction-diffusion canvas. Drag to paint chemical V.',
    },
    boids: {
      badge: 'LAB 03',
      title: 'Boids Flocking (Storage Ping-Pong)',
      hint: 'Drag pointer to repel or attract the flock',
      count: 'Agents',
      pointerMode: 'Pointer',
      repel: 'Repel (Predator)',
      attract: 'Attract (Lure)',
      perception: 'Radius',
      separation: 'Separation',
      alignment: 'Alignment',
      cohesion: 'Cohesion',
      canvasLabel: 'Boids flocking simulation canvas. Drag to steer the flock.',
    },
    slime: {
      badge: 'LAB 04',
      title: 'Physarum Slime Network (2-Pass Compute + Atomic)',
      hint: 'Tap or click canvas to drop a pheromone food source',
      preset: 'Preset',
      presets: {
        veins: 'Veins',
        rings: 'Rings',
        web: 'Web',
        pulse: 'Pulse',
      },
      sensorAngle: 'Sensor Angle',
      sensorDist: 'Sensor Dist',
      decayRate: 'Decay',
      dropFood: 'Drop Food',
      canvasLabel: 'Physarum transport network canvas. Click or tap to place food spots.',
    },
  },
  jp: {
    common: {
      reset: 'リセット',
      play: '再生',
      pause: '一時停止',
      reducedMotionHint: 'モーション軽減中',
      backendWebGpu: 'WebGPU Compute',
      backendCpu: 'CPU Fallback',
      backendToggleLabel: '演算バックエンド切替',
      wgslShow: 'WGSLを表示',
      wgslHide: 'WGSLを閉じる',
      wgslTitle: 'WGSL Compute Shader',
      fpsUnit: 'FPS',
      msUnit: 'ms',
    },
    workgroup: {
      badge: 'LAB 01',
      title: 'ワークグループ・ツリーリダクションとバリア同期',
      hint: 'ステップ操作またはセル選択でスレッドIDを確認',
      arraySize: '配列サイズ',
      addressing: 'アドレス方式',
      sequential: '連続 (Sequential)',
      interleaved: '交差 (Interleaved)',
      prevStep: '前へ',
      nextStep: '次へ',
      reseed: '配列生成',
      stepLabel: 'ステップ',
      barrierLabel: 'workgroupBarrier() 同期ポイント',
      parallelSteps: '並列ステップ',
      sequentialOps: '逐次加算',
      activeThreads: '活性スレッド',
      exactSum: '最終合計',
      gpuVerify: 'GPU検証',
      gpuVerified: 'GPU一致',
      phaseLoad: '1. グローバルバッファ → var<workgroup> 共有メモリ読込',
      phaseReduce: '2. ワークグループ内並列ツリーリダクション',
      phaseMerge: '3. ワークグループ部分和の最終統合',
      phaseDone: '4. リダクション完了',
      inspectorEmpty: 'セルを選択すると workgroup_id / local_invocation_id / global_invocation_id を表示します。',
      workgroupPrefix: 'WG',
    },
    rd: {
      badge: 'LAB 02',
      title: 'Gray-Scott 反応拡散系 (Ping-Pong Buffer)',
      hint: 'キャンバスをドラッグして化学物質Vを注入',
      preset: 'プリセット',
      presets: {
        coral: 'Coral',
        mitosis: 'Mitosis',
        labyrinth: 'Labyrinth',
        spots: 'Spots',
      },
      colormap: 'カラーマップ',
      colormaps: {
        ink: 'Ink',
        thermal: 'Thermal',
        bio: 'Bio',
      },
      feedRate: 'Feed (F)',
      killRate: 'Kill (k)',
      seedBurst: '中央シード',
      canvasLabel: 'Gray-Scott 反応拡散シミュレーションキャンバス。ドラッグで化学物質Vを注入できます。',
    },
    boids: {
      badge: 'LAB 03',
      title: 'Boids 群衆シミュレーション (Storage Ping-Pong)',
      hint: 'ポインタ操作で群れを回避または誘導',
      count: '個体数',
      pointerMode: 'ポインタ力',
      repel: '回避 (捕食者)',
      attract: '誘導 (餌)',
      perception: '知覚半径',
      separation: '分離',
      alignment: '整列',
      cohesion: '結合',
      canvasLabel: 'Boids 群衆シミュレーションキャンバス。ドラッグで群れを操作できます。',
    },
    slime: {
      badge: 'LAB 04',
      title: '粘菌ネットワーク (2-Pass Compute + Atomic)',
      hint: 'キャンバスをタップして餌（フェロモン）を配置',
      preset: 'プリセット',
      presets: {
        veins: 'Veins',
        rings: 'Rings',
        web: 'Web',
        pulse: 'Pulse',
      },
      sensorAngle: 'センサー角',
      sensorDist: 'センサー距離',
      decayRate: '減衰率',
      dropFood: '餌を配置',
      canvasLabel: '粘菌ネットワークシミュレーションキャンバス。クリックまたはタップで餌を配置できます。',
    },
  },
};
