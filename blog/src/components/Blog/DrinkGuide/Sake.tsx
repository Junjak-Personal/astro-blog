import { useState } from 'react';
import { Frame, Options, Range, Result } from './Frame';
import { ginjoClasses } from './model';

function Rice() {
  const [ratio, setRatio] = useState(50);
  const [added, setAdded] = useState(0);
  const names = ginjoClasses(ratio, added === 1);
  return (
    <>
      <Options name="양조 알코올 첨가" items={['무첨가', '양조 알코올 첨가']} value={added} change={setAdded} />
      <Range name="정미보합" min={20} max={75} value={ratio} display={`${ratio}%`} change={setRatio} />
      <div className="dl-track" aria-hidden="true"><span style={{ width: `${ratio}%` }} /></div>
      <div>
        현미 100kg → 백미
        <b>
          {ratio}
          kg
        </b>
        {' '}
        · 깎아 낸 부분
        {100 - ratio}
        kg
      </div>
      <Result main={names || '긴죠 계열 범위 밖'}>
        {ratio <= 50 ? '50% 이하라 두 가지 명칭의 정미보합 조건에 모두 들어간다.' : ratio <= 60 ? '60% 이하지만 다이긴죠의 50% 한도를 넘는다.' : '60%를 넘으면 긴죠 계열의 정미보합 조건을 충족하지 않는다.'}
        <br />
        긴죠 계열만 비교한다. 실제 표기에는 제조법과 향미 등 다른 요건도 적용된다.
      </Result>
    </>
  );
}

const labels = [
  ['無濾過', '무여과', '술을 짠 뒤 활성탄 처리 등을 생략했다. 색이 맑아도 무여과일 수 있다.', '탁도'],
  ['生酒', '나마자케', '한 번도 가열 살균하지 않았다. 구매 전에 냉장 보관 안내를 확인하자.', '탄산의 세기'],
  ['原酒', '겐슈', '원칙적으로 짜낸 뒤 물로 도수를 맞추지 않았다. 숫자는 알코올 표시에서 확인한다.', '실제 도수'],
] as const;
function Label() {
  const [i, setI] = useState(0);
  const [kanji, name, hint, unknown] = labels[i];
  return (
    <>
      라벨에서 궁금한 단어를 눌러 보자.
      <Options name="라벨 표시" items={labels.map((l) => l[0])} value={i} change={setI} />
      <Result main={`${kanji} · ${name}`}>
        {hint}
        <br />
        이 글자만으로는
        <b>{unknown}</b>
        를 알 수 없다.
      </Result>
    </>
  );
}

const styles = ['담려아마구치', '농순아마구치', '담려카라구치', '농순카라구치'];
function Taste() {
  const [body, setBody] = useState(3);
  const [sweet, setSweet] = useState(4);
  const index = (sweet > 3 ? 0 : 2) + (body > 3 ? 1 : 0);
  const weight = body > 3 ? '旨みがしっかりした' : 'すっきりした';
  const finish = sweet > 3 ? '甘口' : '辛口';
  return (
    <>
      <div className="dl-map" aria-hidden="true">
        {styles.map((s, i) => <span key={s} className={index === i ? 'chosen' : ''}>{s}</span>)}
        <i style={{ left: `${body * 16 - 6}%`, top: `${92 - sweet * 12}%` }} />
      </div>
      <Range name="가벼움 → 묵직함" min={1} max={6} value={body} display={`${body} / 6`} change={setBody} />
      <Range name="드라이함 → 달콤함" min={1} max={6} value={sweet} display={`${sweet} / 6`} change={setSweet} />
      <Result main={styles[index]}>
        <span lang="ja">
          {weight}
          、
          {finish}
          の日本酒はありますか？
        </span>
        <br />
        {body > 3 ? '감칠맛이 진하고' : '산뜻하고'}
        {' '}
        {sweet > 3 ? '달콤한' : '드라이한'}
        {' '}
        사케가 있을까요?
      </Result>
      개인의 체감을 표시하는 눈금이다. 라벨의 일본주도와 산도를 환산한 값은 아니다.
    </>
  );
}

export default function Sake({ lab }: { lab: 'rice' | 'label' | 'taste' }) {
  if (lab === 'rice')
    return <Frame number={1} title="100kg의 쌀을 깎으면"><Rice /></Frame>;
  if (lab === 'label')
    return <Frame number={2} title="라벨 한 단어씩 읽기"><Label /></Frame>;
  return <Frame number={3} title="내 취향으로 주문하기"><Taste /></Frame>;
}
