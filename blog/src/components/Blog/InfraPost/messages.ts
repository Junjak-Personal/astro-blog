import type { MessageCatalog } from '@/i18n';

export const messages = {
  'infra-lab.chance': {
    ko: '한 번도 안 닿을 확률',
    en: 'Chance of zero hits',
    jp: '一度も届かない確率',
  },
  'infra-lab.independent': {
    ko: '독립 시행 가정',
    en: 'Independent requests',
    jp: '独立試行',
  },
  'infra-lab.target': {
    ko: '한 번 이상 도달할 확률 95%에 필요한 요청 수',
    en: 'Requests for a 95% chance of a hit',
    jp: '95%の確率で届くための件数',
  },
  'infra-lab.share': {
    ko: '신버전 트래픽',
    en: 'New traffic',
    jp: '新版の配分',
  },
  'infra-lab.requests': {
    ko: '대용량 다운로드 요청 수',
    en: 'Large export requests',
    jp: '大容量出力の件数',
  },
  'infra-lab.first': {
    ko: '첫 정지 · 테스트 경로로 1,001행을 확인하세요.',
    en: 'First pause · Check 1,001 rows via the test route.',
    jp: '最初の停止 · テスト経路で1,001行を確認。',
  },
  'infra-lab.second': {
    ko: '10분 경과 · 두 번째 정지입니다. 승인 대기 중에도 5%가 신버전으로 갑니다.',
    en: 'After 10 min · At the second pause 5% still goes to green.',
    jp: '10分後 · 2回目の停止中も5%が新版に届きます。',
  },
  'infra-lab.full': {
    ko: '전체 전환 · 구버전은 5분간 대기합니다.',
    en: 'Full cutover · Blue stays up for five minutes.',
    jp: '全面移行 · 旧版は5分間待機します。',
  },
  'infra-lab.done': {
    ko: '완료 · 구버전 태스크가 종료됐습니다.',
    en: 'Complete · Blue tasks stopped.',
    jp: '完了 · 旧版タスクは終了しました。',
  },
  'infra-lab.rollback': {
    ko: '롤백 · 운영 트래픽을 모두 구버전으로 돌렸습니다.',
    en: 'Rolled back · All traffic is on blue.',
    jp: 'ロールバック · 全量を旧版に戻しました。',
  },
  'infra-lab.traffic': {
    ko: '두 번의 트래픽 전환',
    en: 'Two traffic shifts',
    jp: '2段階の切り替え',
  },
  'infra-lab.fast': {
    ko: '시간을 압축한 모의 배포',
    en: 'Time-compressed simulation',
    jp: '時間を短縮した模擬デプロイ',
  },
  'infra-lab.back': {
    ko: '15분 만료 · 롤백',
    en: '15 min timeout · Roll back',
    jp: '15分経過・戻す',
  },
  'infra-lab.again': {
    ko: '다시 시작',
    en: 'Restart',
    jp: '最初から',
  },
  'infra-lab.finish': {
    ko: '5분 후 확인',
    en: 'Check after 5 min',
    jp: '5分後を確認',
  },
  'infra-lab.approve_all': {
    ko: '100% 전환 승인',
    en: 'Approve 100%',
    jp: '100%を承認',
  },
  'infra-lab.approve': {
    ko: '5% 전환 승인',
    en: 'Approve 5%',
    jp: '5%を承認',
  },
  'infra-lab.connections': {
    ko: '배포 중 DB 연결 상한',
    en: 'Connection ceiling',
    jp: 'DB接続の上限',
  },
  'infra-lab.square': {
    ko: '한 칸은 연결 하나',
    en: 'One slot per connection',
    jp: '1マス＝1接続',
  },
  'infra-lab.over': {
    ko: '초과',
    en: 'Over budget',
    jp: '超過',
  },
  'infra-lab.remaining': {
    ko: '여유',
    en: 'Available',
    jp: '余裕',
  },
  'infra-lab.tasks': {
    ko: '버전당 태스크',
    en: 'Tasks per revision',
    jp: '各版のタスク数',
  },
  'infra-lab.pool': {
    ko: '태스크당 풀 크기',
    en: 'Pool per task',
    jp: 'タスクごとのプール',
  },
  'infra-lab.change': {
    ko: '숫자 하나를 바꾸면',
    en: 'Change one number',
    jp: '数字を一つ変える',
  },
  'infra-lab.newid': {
    ko: '기존 A를 없애고 B를 만듭니다. 삭제가 포함됩니다.',
    en: 'Destroy A and create B. This plan includes a deletion.',
    jp: 'Aを削除してBを作成します。',
  },
  'infra-lab.sameid': {
    ko: '기존 A의 값만 바꿉니다. ID는 유지됩니다.',
    en: 'Update A in place. Its ID stays the same.',
    jp: 'Aの値だけを更新し、IDを保ちます。',
  },
  'infra-lab.remove_trigger': {
    ko: '교체 조건 빼기',
    en: 'Remove replacement trigger',
    jp: '置換条件を外す',
  },
  'infra-lab.add_trigger': {
    ko: '교체 조건 추가',
    en: 'Add replacement trigger',
    jp: '置換条件を追加',
  },
  'infra-lab.drift': {
    ko: '태스크 수는 누가 관리할까',
    en: 'Who owns the count?',
    jp: 'タスク数を誰が管理するか',
  },
  'infra-lab.applied': {
    ko: '적용 완료. 저장된 값과 ECS를 비교하세요.',
    en: 'Applied. Compare saved state and ECS.',
    jp: '適用済み。保存値とECSを比較してください。',
  },
  'infra-lab.pending': {
    ko: 'plan으로 실제 ECS 값과 코드를 비교하세요.',
    en: 'Run plan to compare ECS with the code.',
    jp: 'planでECSとコードを比較してください。',
  },
  'infra-lab.planned': {
    ko: '적용하면 ECS의 태스크 수가 바뀝니다.',
    en: 'Applying changes the ECS count.',
    jp: '適用するとECSのタスク数が変わります。',
  },
  'infra-lab.ignored': {
    ko: '이 속성은 외부에서 관리합니다. ECS 값은 유지됩니다.',
    en: 'External control. The ECS count stays put.',
    jp: '外部管理のためECSの値は変わりません。',
  },
  'infra-lab.equal': {
    ko: '이미 일치합니다.',
    en: 'Already in sync.',
    jp: 'すでに一致しています。',
  },
  'infra-lab.code': {
    ko: '코드에 적은 태스크 수',
    en: 'Count in code',
    jp: 'コード上のタスク数',
  },
  'infra-lab.scale': {
    ko: 'ECS에서 6개로 변경',
    en: 'Set ECS to 6',
    jp: 'ECSを6に変更',
  },
  'infra-lab.rename': {
    ko: '주소와 실제 리소스',
    en: 'Address and resource',
    jp: 'アドレスと実体',
  },
  'infra-lab.keep': {
    ko: '새 주소 web이 기존 ID A를 가리킵니다.',
    en: 'The new address web points to the existing A.',
    jp: '新アドレスwebが既存のAを指します。',
  },
  'infra-lab.lose': {
    ko: 'api가 사라지고 web이 새로 생긴다고 판단합니다.',
    en: 'Terraform sees a removed api and a new web.',
    jp: 'apiを削除し、webを新規作成する計画です。',
  },
  'infra-lab.without': {
    ko: 'moved 빼기',
    en: 'Remove moved',
    jp: 'movedを外す',
  },
  'infra-lab.with': {
    ko: 'moved 추가',
    en: 'Add moved',
    jp: 'movedを追加',
  },
  'infra-lab.vpc': {
    ko: '기존 VPC를 ID로 찾습니다. A와 B는 서로 다른 가용 영역입니다. 영역마다 ALB와 앱, DB가 쓸 서브넷을 준비해 둡니다.',
    en: 'Look up an existing VPC by ID. A and B are availability zones with subnets ready for the ALB, app and database.',
    jp: '既存VPCをIDで参照します。AとBは別々のアベイラビリティーゾーンで、各層のサブネットを用意してあります。',
  },
  'infra-lab.alb': {
    ko: '두 영역에 걸쳐 내부 ALB를 둡니다. CloudFront에서 들어오는 HTTPS 요청을 443번 리스너가 받습니다. 아직 일치하는 규칙이 없어 404를 반환합니다.',
    en: 'The internal ALB spans both zones. Its HTTPS listener accepts CloudFront traffic on 443. Only the default 404 action exists so far.',
    jp: '内部ALBを両ゾーンに配置し、443番でCloudFrontからのHTTPSを受けます。今はデフォルトの404だけです。',
  },
  'infra-lab.route': {
    ko: 'Host가 api.example.com이면 API 대상 그룹으로 보냅니다. 아직 등록된 태스크가 없어서 이 경로는 503을 반환합니다.',
    en: 'Route api.example.com to the API target group. With no registered tasks this route returns 503.',
    jp: 'api.example.comをAPIのターゲットグループに転送します。タスクが未登録なので503になります。',
  },
  'infra-lab.ecs': {
    ko: '서비스가 태스크 두 개를 유지하고 각 IP를 대상 그룹에 등록합니다. ALB가 8080번의 /health를 확인합니다. DB를 쓰는 기능은 아직 준비되지 않았습니다.',
    en: 'ECS maintains two tasks and registers their IPs. The ALB checks /health on port 8080. Database features are still pending.',
    jp: 'ECSがタスクを二つ維持しIPを登録します。ALBは8080番の/healthを確認します。DB接続はまだです。',
  },
  'infra-lab.rds': {
    ko: '앱에서 DB로 가는 TCP 5432를 허용합니다. 연결 정보까지 설정했다고 가정하고 조회 요청을 보내 보세요.',
    en: 'Allow TCP 5432 from the app to the database. Assume the app has credentials and send a read request.',
    jp: 'アプリからDBへのTCP 5432を許可します。接続情報を設定済みと仮定してリクエストを送信してください。',
  },
  'infra-lab.success': {
    ko: '200 · ALB가 태스크 하나를 골랐고, 앱이 PostgreSQL에서 읽은 결과를 반환했습니다.',
    en: '200 · The ALB selected one task. The app returned the PostgreSQL result.',
    jp: '200 · ALBが一つのタスクを選び、アプリがPostgreSQLの結果を返しました。',
  },
  'infra-lab.nomatch': {
    ko: '404 · ALB의 기본 응답입니다. Host가 규칙과 달라서 태스크까지 도착하지 않았습니다.',
    en: '404 · The ALB default action ran. The host did not match, so no task saw the request.',
    jp: '404 · ホスト名が一致せず、ALBがデフォルト応答を返しました。タスクには届きません。',
  },
  'infra-lab.timeout': {
    ko: '연결 시간 초과 · 앱까지 도착했지만 DB에 연결하지 못했습니다. DB 보안 그룹의 인바운드 출발지를 확인하세요.',
    en: 'Connection timeout · The task received the request. Check the source in the database inbound rule.',
    jp: '接続タイムアウト · アプリには届きました。DBの受信ルールの送信元を確認してください。',
  },
  'infra-lab.builder': { ko: 'AWS 구성도 만들기', en: 'Build an AWS stack', jp: 'AWS構成図を作る' },
  'infra-lab.model': { ko: '브라우저 모의실험', en: 'Browser simulation', jp: '模擬実験' },
  'infra-lab.case': { ko: '요청 조건', en: 'Request scenario', jp: 'リクエスト条件' },
  'infra-lab.normal': { ko: '정상 요청', en: 'Valid request', jp: '正常なリクエスト' },
  'infra-lab.badhost': { ko: 'Host 불일치', en: 'Host mismatch', jp: 'ホスト不一致' },
  'infra-lab.blocked': { ko: 'DB 인바운드 차단', en: 'Block DB ingress', jp: 'DB受信を遮断' },
  'infra-lab.view': {
    ko: 'Terraform 코드 보기',
    en: 'View Terraform code',
    jp: 'Terraformコードを見る',
  },
  'infra-lab.accumulate': {
    ko: '앞 단계와 입력 변수 포함',
    en: 'Include earlier steps and inputs',
    jp: '前のステップと入力変数を含める',
  },
  'infra-lab.previous': { ko: '이전 단계', en: 'Back', jp: '前へ' },
  'infra-lab.rule': { ko: '리스너 규칙', en: 'Listener rule', jp: 'リスナールール' },
  'infra-lab.send': { ko: '조회 요청 보내기', en: 'Send read request', jp: 'リクエストを送信' },
  'infra-lab.written': {
    ko: '파일만 저장했습니다. 아직 관리하는 대상은 없습니다.',
    en: 'Only the file exists. Nothing is managed yet.',
    jp: 'ファイルを保存しただけで、管理対象はまだありません。',
  },
  'infra-lab.initialized': {
    ko: '준비가 끝났습니다. plan으로 만들 대상을 확인하세요.',
    en: 'Initialized. Run plan to preview the creation.',
    jp: '初期化しました。planで作成対象を確認します。',
  },
  'infra-lab.frozen': {
    ko: '코드는 4지만 저장된 계획은 여전히 2입니다. 적용하면 어떤 값이 남을까요?',
    en: 'The file says 4. The saved plan still says 2. Which value will be applied?',
    jp: 'コードは4、保存した計画は2です。どちらが適用されるでしょうか。',
  },
  'infra-lab.saved': {
    ko: '생성 계획을 저장했습니다. 적용하기 전에 왼쪽 버튼으로 파일만 바꿔 보세요.',
    en: 'Plan saved. Try editing the file before applying.',
    jp: '計画を保存しました。適用前にファイルだけ変えてみましょう。',
  },
  'infra-lab.used': {
    ko: '저장된 계획에 따라 2를 기록했습니다. 다시 계획해 보세요.',
    en: 'The saved plan recorded 2. Run another plan.',
    jp: '保存した計画に従い2を記録しました。もう一度計画します。',
  },
  'infra-lab.newdiff': {
    ko: '새 계획에서 2 → 4가 나타납니다. 적용 전이라 저장값은 2입니다.',
    en: 'The new plan proposes 2 → 4. The saved state still holds 2.',
    jp: '新しい計画は2 → 4です。保存値はまだ2です。',
  },
  'infra-lab.nodiff': {
    ko: '파일과 저장값이 일치해 변경할 작업이 없습니다.',
    en: 'File and state agree. No work remains.',
    jp: 'ファイルと保存値が一致し、変更はありません。',
  },
  'infra-lab.fileplan': { ko: '파일과 실행 계획', en: 'File and saved plan', jp: 'ファイルと実行計画' },
  'infra-lab.strategies': {
    ko: '배포 방식 네 가지',
    en: 'Four release strategies',
    jp: '四つのデプロイ方式',
  },
  'infra-lab.snapshot': {
    ko: '같은 길이의 예시 구간',
    en: 'Illustrative equal intervals',
    jp: '等間隔の例',
  },
  'infra-lab.legend': {
    ko: '위는 태스크 4개의 버전, 아래 세 줄은 운영 트래픽 비율입니다. 파란색은 v1, 초록색은 v2입니다.',
    en: 'Top row shows four task versions. Other rows show traffic weights. Blue is v1, green is v2.',
    jp: '上段は4タスクのバージョン、下3段はトラフィック配分です。青がv1、緑がv2です。',
  },
  'infra-lab.time': { ko: '배포 시작 후', en: 'Elapsed time', jp: '経過時間' },
  'infra-lab.none': { ko: '표본 없음', en: 'No sample', jp: '標本なし' },
  'infra-lab.partial': { ko: '파일 누락', en: 'Missing rows', jp: '行の欠落' },
  'infra-lab.http': { ko: '응답 오류', en: 'HTTP error', jp: '応答エラー' },
  'infra-lab.slow': { ko: '표본 부족', en: 'Few samples', jp: '標本不足' },
  'infra-lab.pass': { ko: '검증 통과', en: 'Checks pass', jp: '検証成功' },
  'infra-lab.decide': { ko: '두 번째 승인 판단', en: 'Second approval', jp: '2回目の承認' },
  'infra-lab.policy': { ko: '예시 운영 기준', en: 'Example policy', jp: '判定例' },
  'infra-lab.all_5xx': { ko: '전체 요청 중 5xx', en: '5xx across all requests', jp: '全体の5xx' },
  'infra-lab.bad_export': { ko: '신버전 내보내기 실패', en: 'Failed v2 exports', jp: '新版の出力失敗' },
  'infra-lab.invalid': {
    ko: 'HTTP 200이지만 501번째 행이 다릅니다.',
    en: 'HTTP 200 but row 501 is wrong.',
    jp: 'HTTP 200でも501行目が違います。',
  },
  'infra-lab.failed': {
    ko: '대용량 다운로드 한 건이 500으로 끝났습니다.',
    en: 'One large export returned HTTP 500.',
    jp: '大容量出力1件がHTTP 500でした。',
  },
  'infra-lab.wait': {
    ko: '20건을 채울 때까지 보류합니다.',
    en: 'Wait for 20 attempts.',
    jp: '20件に達するまで保留します。',
  },
  'infra-lab.ready': {
    ko: '20건 모두 응답과 파일 검사를 통과했습니다.',
    en: 'All 20 responses and files passed.',
    jp: '20件すべての応答とファイルが正常です。',
  },
} satisfies MessageCatalog;
