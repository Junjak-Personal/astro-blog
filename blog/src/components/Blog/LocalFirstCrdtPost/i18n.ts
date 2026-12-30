import type { LabLocale } from './types';

export interface LocalFirstCrdtCopy {
  common: {
    reset: string;
    reducedMotionHint: string;
    alice: string;
    bob: string;
    converged: string;
    diverged: string;
    online: string;
    offline: string;
    syncNow: string;
  };
  conflict: {
    badge: string;
    title: string;
    hint: string;
    networkLabel: string;
    skewLabel: string;
    tabLww: string;
    tabPn: string;
    tabOrSet: string;
    verifyAxioms: string;
    axiomComm: string;
    axiomIdem: string;
    axiomAssoc: string;
    axiomPass: string;
    lwwFieldLabel: string;
    lwwInputAria: (peer: string) => string;
    lwwApply: string;
    lwwLostUpdateWarn: string;
    lwwCleanMerge: string;
    lwwPresetA: string;
    lwwPresetB: string;
    pnTotal: string;
    pnReplicaCol: string;
    pnIncCol: string;
    pnDecCol: string;
    pnNetCol: string;
    pnHint: string;
    orActiveTags: string;
    orTombstones: string;
    orAdd: string;
    orRemove: string;
    orScenarioBtn: string;
    orAddWinsNote: string;
  };
  rga: {
    badge: string;
    title: string;
    hint: string;
    modeLabel: string;
    modeLive: string;
    modeOffline: string;
    modeReverse: string;
    concurrentBtn: string;
    editorLabel: (peer: string) => string;
    queueTitle: string;
    queueEmpty: string;
    deliverOne: string;
    shuffleQueue: string;
    duplicateTop: string;
    deliverAll: string;
    inspectorTitle: string;
    showTombstones: string;
    statsLabel: (visible: number, tombstones: number) => string;
    convergedSummary: string;
    divergedSummary: (pending: number) => string;
  };
  merkle: {
    badge: string;
    title: string;
    hint: string;
    protocolLabel: string;
    protoFull: string;
    protoDelta: string;
    syncStep: string;
    connectAll: string;
    partitionBridge: string;
    activePeerLabel: string;
    mutateKeyLabel: string;
    mutateBtn: string;
    edgeHint: string;
    edgesLabel: string;
    rootHash: string;
    stateVector: string;
    metricsTitle: string;
    sentBytes: string;
    fullBaseline: string;
    packets: string;
    saved: string;
    noSyncYet: string;
    bucketDiffTitle: string;
    bucketCol: string;
    peerHashCol: (peer: string) => string;
    statusCol: string;
    statusMatch: string;
    statusDiff: string;
  };
  primitives: {
    badge: string;
    title: string;
    hint: string;
    supported: string;
    fallback: string;
    locksTitle: string;
    scenarioLabel: string;
    scenarioExclusive: string;
    scenarioShared: string;
    runLocks: string;
    running: string;
    waitLegend: string;
    sharedLegend: string;
    exclusiveLegend: string;
    locksEmpty: string;
    locksSummary: (totalMs: number, native: boolean) => string;
    storageTitle: string;
    keyLabel: string;
    valLabel: string;
    saveOpfs: string;
    readOpfs: string;
    broadcastBtn: string;
    simulatePeerBtn: string;
    backendLabel: string;
    latencyLabel: string;
    sizeLabel: string;
    revisionLabel: string;
    channelLogTitle: string;
    channelEmpty: string;
  };
}

export const CRDT_LABS_COPY: Record<LabLocale, LocalFirstCrdtCopy> = {
  ko: {
    common: {
      reset: '초기화',
      reducedMotionHint: '모션 축소 적용됨',
      alice: 'Alice (A)',
      bob: 'Bob (B)',
      converged: '수렴 완료',
      diverged: '상태 분기됨',
      online: '온라인',
      offline: '분단 (오프라인)',
      syncNow: '동기화 병합',
    },
    conflict: {
      badge: 'LAB 01',
      title: '네트워크 분단과 CRDT 병합 모델',
      hint: '분단 상태에서 양쪽을 수정한 뒤 동기화해 보자',
      networkLabel: '네트워크',
      skewLabel: 'Bob 시계 오차',
      tabLww: 'LWW-Register',
      tabPn: 'PN-Counter',
      tabOrSet: 'OR-Set',
      verifyAxioms: '반격자 공리 검증',
      axiomComm: '교환법칙 A⊔B = B⊔A',
      axiomIdem: '멱등법칙 (A⊔B)⊔B = A⊔B',
      axiomAssoc: '결합법칙 (A⊔B)⊔C = A⊔(B⊔C)',
      axiomPass: '충족',
      lwwFieldLabel: '문서 제목 레지스터',
      lwwInputAria: (peer) => `${peer} 문서 제목 입력`,
      lwwApply: '로컬 쓰기',
      lwwLostUpdateWarn: '분단 중 양쪽이 동시 수정해 한쪽 변경이 덮어쓰였다 (Lost Update).',
      lwwCleanMerge: '단일 방향 갱신이 HLC 순서대로 반영됐다.',
      lwwPresetA: '로컬 초안 v2',
      lwwPresetB: '오프라인 수정본',
      pnTotal: '합계',
      pnReplicaCol: '노드',
      pnIncCol: 'P (증가)',
      pnDecCol: 'N (감소)',
      pnNetCol: '순변화',
      pnHint: '분단 중 양쪽에서 증감해도 원소별 max 조인으로 정확한 합계에 수렴한다.',
      orActiveTags: '활성 항목 (태그)',
      orTombstones: '제거된 태그 (툼스톤)',
      orAdd: '추가',
      orRemove: '삭제',
      orScenarioBtn: '동시 삭제+추가 시나리오',
      orAddWinsNote: 'Alice가 기존 태그를 삭제해도 Bob이 만든 새 고유 태그가 살아남는다 (Add-Wins).',
    },
    rga: {
      badge: 'LAB 02',
      title: 'RGA 협업 텍스트 CRDT 듀얼 에디터',
      hint: '패킷을 뒤섞거나 중복 전달해도 양쪽 문자열이 일치한다',
      modeLabel: '전달 모드',
      modeLive: '실시간',
      modeOffline: '오프라인 큐',
      modeReverse: '역순 큐',
      concurrentBtn: '같은 위치 동시 삽입',
      editorLabel: (peer) => `${peer} 텍스트 에디터`,
      queueTitle: '대기 중인 연산(Op) 패킷 큐',
      queueEmpty: '대기 중인 패킷이 없다. 오프라인 큐 모드에서 양쪽 텍스트를 편집해 보자.',
      deliverOne: '1개 전달',
      shuffleQueue: '순서 뒤섞기',
      duplicateTop: '선두 복제',
      deliverAll: '모두 전달',
      inspectorTitle: '내부 RGA 연결 리스트 & 툼스톤 인스펙터',
      showTombstones: '툼스톤 표시',
      statsLabel: (visible, tombstones) => `활성 ${visible} · 툼스톤 ${tombstones}`,
      convergedSummary: '두 피어의 문자열과 노드 배열이 100% 동일하다.',
      divergedSummary: (pending) => `미전달 패킷 ${pending}개 대기 중.`,
    },
    merkle: {
      badge: 'LAB 03',
      title: '4노드 토폴로지 & 머클 델타 동기화',
      hint: '간선을 클릭해 분단·연결하고 전송 바이트를 비교하자',
      protocolLabel: '동기화 방식',
      protoFull: '전체 상태 전송',
      protoDelta: '머클 + 상태벡터 델타',
      syncStep: '동기화 스텝',
      connectAll: '전체 연결',
      partitionBridge: '섬 분단 (A-B | C-D)',
      activePeerLabel: '수정 대상 노드',
      mutateKeyLabel: '키 선택',
      mutateBtn: '로컬 값 변경',
      edgeHint: '간선 클릭으로 링크 토글',
      edgesLabel: '네트워크 링크 토글',
      rootHash: '루트 해시',
      stateVector: '상태 벡터',
      metricsTitle: '직전 동기화 실측 페이로드',
      sentBytes: '전송 바이트',
      fullBaseline: '전체 전송 기준',
      packets: '패킷 수',
      saved: '절감률',
      noSyncYet: '키를 수정한 뒤 동기화 스텝을 눌러 전송량을 실측해 보자.',
      bucketDiffTitle: '머클 버킷 비교 (Peer A vs Peer C)',
      bucketCol: '버킷',
      peerHashCol: (peer) => `Peer ${peer} 해시`,
      statusCol: '상태',
      statusMatch: '일치',
      statusDiff: '델타 전송',
    },
    primitives: {
      badge: 'LAB 04',
      title: 'OPFS · Web Locks · BroadcastChannel 실측',
      hint: '브라우저 네이티브 API를 직접 호출해 락 직렬화와 저장 지연을 측정한다',
      supported: '지원됨',
      fallback: '메모리 폴백',
      locksTitle: '1. Web Locks 경합 타임라인',
      scenarioLabel: '시나리오',
      scenarioExclusive: 'Exclusive × 3 (직렬화)',
      scenarioShared: 'Shared × 2 + Exclusive',
      runLocks: '락 시나리오 실행',
      running: '실행 중…',
      waitLegend: '대기 (Queued)',
      sharedLegend: '공유 락 (Shared)',
      exclusiveLegend: '배타 락 (Exclusive)',
      locksEmpty: '실행 버튼을 눌러 실제 navigator.locks 획득·대기·해제 타임라인을 확인하자.',
      locksSummary: (totalMs, native) => `총 ${totalMs}ms · ${native ? '실제 navigator.locks API' : 'InMemory 폴백'} 사용`,
      storageTitle: '2. OPFS 스냅샷 & BroadcastChannel',
      keyLabel: '키',
      valLabel: '값',
      saveOpfs: 'OPFS 저장',
      readOpfs: '다시 읽기',
      broadcastBtn: '탭 브로드캐스트',
      simulatePeerBtn: '가상 피어 수신',
      backendLabel: '저장소 백엔드',
      latencyLabel: '실측 지연',
      sizeLabel: '페이로드 크기',
      revisionLabel: '리비전',
      channelLogTitle: 'BroadcastChannel 이벤트 로그',
      channelEmpty: '저장 후 브로드캐스트하거나 같은 페이지를 새 탭에서 열어 메시지를 수신해 보자.',
    },
  },
  en: {
    common: {
      reset: 'Reset',
      reducedMotionHint: 'Reduced motion active',
      alice: 'Alice (A)',
      bob: 'Bob (B)',
      converged: 'Converged',
      diverged: 'Diverged',
      online: 'Online',
      offline: 'Partitioned',
      syncNow: 'Sync & Merge',
    },
    conflict: {
      badge: 'LAB 01',
      title: 'Network Partitions & CRDT Merge Models',
      hint: 'Edit both replicas while partitioned, then sync',
      networkLabel: 'Network',
      skewLabel: 'Bob clock skew',
      tabLww: 'LWW-Register',
      tabPn: 'PN-Counter',
      tabOrSet: 'OR-Set',
      verifyAxioms: 'Verify Axioms',
      axiomComm: 'Commutative A⊔B = B⊔A',
      axiomIdem: 'Idempotent (A⊔B)⊔B = A⊔B',
      axiomAssoc: 'Associative (A⊔B)⊔C = A⊔(B⊔C)',
      axiomPass: 'Pass',
      lwwFieldLabel: 'Document title register',
      lwwInputAria: (peer) => `${peer} document title input`,
      lwwApply: 'Write local',
      lwwLostUpdateWarn: 'Concurrent writes during partition caused one edit to overwrite the other (Lost Update).',
      lwwCleanMerge: 'Unidirectional update merged cleanly by HLC total order.',
      lwwPresetA: 'Local draft v2',
      lwwPresetB: 'Offline revision',
      pnTotal: 'Total',
      pnReplicaCol: 'Replica',
      pnIncCol: 'P (Inc)',
      pnDecCol: 'N (Dec)',
      pnNetCol: 'Net',
      pnHint: 'Concurrent increments and decrements converge to the exact sum via pointwise max join.',
      orActiveTags: 'Active elements (tags)',
      orTombstones: 'Removed tags (tombstones)',
      orAdd: 'Add',
      orRemove: 'Remove',
      orScenarioBtn: 'Concurrent Remove + Add',
      orAddWinsNote: 'Alice tombstones observed tags, while Bob adds a fresh unique tag that survives merge (Add-Wins).',
    },
    rga: {
      badge: 'LAB 02',
      title: 'RGA Collaborative Text CRDT Dual Editor',
      hint: 'Shuffle or duplicate packets and both strings still converge',
      modeLabel: 'Delivery',
      modeLive: 'Live',
      modeOffline: 'Offline queue',
      modeReverse: 'Reverse queue',
      concurrentBtn: 'Concurrent insert at same index',
      editorLabel: (peer) => `${peer} text editor`,
      queueTitle: 'In-flight operation packet queue',
      queueEmpty: 'No queued packets. Switch to Offline queue and edit both editors.',
      deliverOne: 'Deliver 1',
      shuffleQueue: 'Shuffle',
      duplicateTop: 'Duplicate head',
      deliverAll: 'Deliver all',
      inspectorTitle: 'Internal RGA linked list & tombstone inspector',
      showTombstones: 'Show tombstones',
      statsLabel: (visible, tombstones) => `Active ${visible} · Tombstones ${tombstones}`,
      convergedSummary: 'Both replicas hold identical strings and node lists.',
      divergedSummary: (pending) => `${pending} pending op packets in flight.`,
    },
    merkle: {
      badge: 'LAB 03',
      title: '4-Node Topology & Merkle Delta Sync',
      hint: 'Click links to partition or heal, then compare serialized bytes',
      protocolLabel: 'Protocol',
      protoFull: 'Full state transfer',
      protoDelta: 'Merkle + State Vector delta',
      syncStep: 'Sync step',
      connectAll: 'Connect all',
      partitionBridge: 'Split islands (A-B | C-D)',
      activePeerLabel: 'Target peer',
      mutateKeyLabel: 'Key',
      mutateBtn: 'Mutate locally',
      edgeHint: 'Click an edge to toggle link',
      edgesLabel: 'Toggle network links',
      rootHash: 'Root hash',
      stateVector: 'State vector',
      metricsTitle: 'Measured sync payload',
      sentBytes: 'Bytes sent',
      fullBaseline: 'Full-state baseline',
      packets: 'Packets',
      saved: 'Saved',
      noSyncYet: 'Mutate a key and run Sync step to measure real UTF-8 JSON bytes.',
      bucketDiffTitle: 'Merkle bucket diff (Peer A vs Peer C)',
      bucketCol: 'Bucket',
      peerHashCol: (peer) => `Peer ${peer} hash`,
      statusCol: 'Status',
      statusMatch: 'Match',
      statusDiff: 'Delta',
    },
    primitives: {
      badge: 'LAB 04',
      title: 'OPFS · Web Locks · BroadcastChannel Live Probe',
      hint: 'Calls native browser APIs directly to measure lock ordering and storage latency',
      supported: 'Supported',
      fallback: 'Memory fallback',
      locksTitle: '1. Web Locks contention timeline',
      scenarioLabel: 'Scenario',
      scenarioExclusive: 'Exclusive × 3 (serialized)',
      scenarioShared: 'Shared × 2 + Exclusive',
      runLocks: 'Run lock scenario',
      running: 'Running…',
      waitLegend: 'Queued',
      sharedLegend: 'Shared lock',
      exclusiveLegend: 'Exclusive lock',
      locksEmpty: 'Run a scenario to record real navigator.locks acquisition, wait, and release timings.',
      locksSummary: (totalMs, native) => `Total ${totalMs}ms · ${native ? 'Native navigator.locks' : 'In-memory fallback'}`,
      storageTitle: '2. OPFS snapshot & BroadcastChannel',
      keyLabel: 'Key',
      valLabel: 'Value',
      saveOpfs: 'Save to OPFS',
      readOpfs: 'Read back',
      broadcastBtn: 'Broadcast tab',
      simulatePeerBtn: 'Simulate peer',
      backendLabel: 'Storage backend',
      latencyLabel: 'Measured latency',
      sizeLabel: 'Payload size',
      revisionLabel: 'Revision',
      channelLogTitle: 'BroadcastChannel event log',
      channelEmpty: 'Save and broadcast, or open this page in a second tab to receive real cross-tab messages.',
    },
  },
  jp: {
    common: {
      reset: 'リセット',
      reducedMotionHint: 'モーション軽減中',
      alice: 'Alice (A)',
      bob: 'Bob (B)',
      converged: '収束済み',
      diverged: '状態分岐中',
      online: 'オンライン',
      offline: '分断 (オフライン)',
      syncNow: '同期マージ',
    },
    conflict: {
      badge: 'LAB 01',
      title: 'ネットワーク分断とCRDTマージモデル',
      hint: '分断状態で両側を編集してから同期してみる',
      networkLabel: 'ネットワーク',
      skewLabel: 'Bob 時計ずれ',
      tabLww: 'LWW-Register',
      tabPn: 'PN-Counter',
      tabOrSet: 'OR-Set',
      verifyAxioms: '半束公理を検証',
      axiomComm: '交換律 A⊔B = B⊔A',
      axiomIdem: '冪等律 (A⊔B)⊔B = A⊔B',
      axiomAssoc: '結合律 (A⊔B)⊔C = A⊔(B⊔C)',
      axiomPass: '成立',
      lwwFieldLabel: 'ドキュメントタイトルレジスタ',
      lwwInputAria: (peer) => `${peer} ドキュメントタイトル入力`,
      lwwApply: 'ローカル書込',
      lwwLostUpdateWarn: '分断中の同時更新により片方の変更が上書きされた (Lost Update)。',
      lwwCleanMerge: '単一方向の更新がHLC順序でマージされた。',
      lwwPresetA: 'ローカル下書き v2',
      lwwPresetB: 'オフライン修正版',
      pnTotal: '合計',
      pnReplicaCol: 'ノード',
      pnIncCol: 'P (加算)',
      pnDecCol: 'N (減算)',
      pnNetCol: '純増減',
      pnHint: '分断中に両側で増減しても、要素ごとのmax結合で正確な合計に収束する。',
      orActiveTags: '有効要素 (タグ)',
      orTombstones: '削除済みタグ (トゥームストーン)',
      orAdd: '追加',
      orRemove: '削除',
      orScenarioBtn: '同時削除+追加シナリオ',
      orAddWinsNote: 'Aliceが既存タグを削除してもBobが発行した新タグが残り、追加が勝つ (Add-Wins)。',
    },
    rga: {
      badge: 'LAB 02',
      title: 'RGA 協調テキストCRDT デュアルエディタ',
      hint: 'パケットをシャッフル・重複配信しても両側が一致する',
      modeLabel: '配信モード',
      modeLive: 'リアルタイム',
      modeOffline: 'オフラインキュー',
      modeReverse: '逆順キュー',
      concurrentBtn: '同一位置への同時挿入',
      editorLabel: (peer) => `${peer} テキストエディタ`,
      queueTitle: '未配信の演算 (Op) パケットキュー',
      queueEmpty: '待機パケットはない。オフラインキューで両側のテキストを編集してみる。',
      deliverOne: '1件配信',
      shuffleQueue: 'シャッフル',
      duplicateTop: '先頭を複製',
      deliverAll: 'すべて配信',
      inspectorTitle: '内部RGA連結リスト & トゥームストーン検査',
      showTombstones: 'トゥームストーン表示',
      statsLabel: (visible, tombstones) => `有効 ${visible} · 削除痕跡 ${tombstones}`,
      convergedSummary: '両ピアの文字列とノード配列が100%一致している。',
      divergedSummary: (pending) => `未配信パケット ${pending} 件待機中。`,
    },
    merkle: {
      badge: 'LAB 03',
      title: '4ノード構成 & マークルデルタ同期',
      hint: 'リンクをクリックして分断・接続し転送バイト数を比較する',
      protocolLabel: '同期方式',
      protoFull: '全状態転送',
      protoDelta: 'マークル + 状態ベクトル差分',
      syncStep: '同期ステップ',
      connectAll: 'すべて接続',
      partitionBridge: '島に分断 (A-B | C-D)',
      activePeerLabel: '編集対象ノード',
      mutateKeyLabel: 'キー選択',
      mutateBtn: 'ローカル更新',
      edgeHint: 'リンクをクリックして切替',
      edgesLabel: 'ネットワークリンク切替',
      rootHash: 'ルートハッシュ',
      stateVector: '状態ベクトル',
      metricsTitle: '直近同期の実測ペイロード',
      sentBytes: '送信バイト',
      fullBaseline: '全転送基準',
      packets: 'パケット数',
      saved: '削減率',
      noSyncYet: 'キーを変更して同期ステップを実行するとUTF-8 JSONバイト数を実測できる。',
      bucketDiffTitle: 'マークルバケット比較 (Peer A vs Peer C)',
      bucketCol: 'バケット',
      peerHashCol: (peer) => `Peer ${peer} ハッシュ`,
      statusCol: '状態',
      statusMatch: '一致',
      statusDiff: '差分送信',
    },
    primitives: {
      badge: 'LAB 04',
      title: 'OPFS · Web Locks · BroadcastChannel 実測',
      hint: 'ブラウザ標準APIを直接呼び出しロック直列化と保存遅延を計測する',
      supported: '対応済み',
      fallback: 'メモリ代替',
      locksTitle: '1. Web Locks 競合タイムライン',
      scenarioLabel: 'シナリオ',
      scenarioExclusive: 'Exclusive × 3 (直列化)',
      scenarioShared: 'Shared × 2 + Exclusive',
      runLocks: 'ロック実行',
      running: '実行中…',
      waitLegend: '待機 (Queued)',
      sharedLegend: '共有ロック (Shared)',
      exclusiveLegend: '排他ロック (Exclusive)',
      locksEmpty: '実行を押して navigator.locks の取得・待機・解放タイムラインを確認する。',
      locksSummary: (totalMs, native) => `合計 ${totalMs}ms · ${native ? '実ブラウザ navigator.locks' : 'メモリ代替'} を使用`,
      storageTitle: '2. OPFS スナップショット & BroadcastChannel',
      keyLabel: 'キー',
      valLabel: '値',
      saveOpfs: 'OPFS保存',
      readOpfs: '再読込',
      broadcastBtn: 'タブ通知',
      simulatePeerBtn: '仮想ピア受信',
      backendLabel: 'ストレージ',
      latencyLabel: '実測遅延',
      sizeLabel: 'サイズ',
      revisionLabel: 'リビジョン',
      channelLogTitle: 'BroadcastChannel イベントログ',
      channelEmpty: '保存して通知するか、別タブで同じ記事を開くと実メッセージを受信できる。',
    },
  },
};
