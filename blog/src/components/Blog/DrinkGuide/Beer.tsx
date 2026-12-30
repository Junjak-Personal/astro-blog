import { useState } from 'react';
import { Frame, Glass, Options, Range, Result } from './Frame';
import { beerAbv } from './model';

const flights = [
  [['독일 바이젠', '#e7ae43', '바나나 · 정향', '효모가 남긴 과일과 향신료 향을 찾는다.'], ['벨기에 비트비어', '#efd589', '오렌지 · 코리앤더', '껍질의 쌉쌀한 향과 씨앗의 알싸함을 비교한다.']],
  [['독일 필스', '#e7b42e', '풀 · 허브', '삼킨 뒤 혀에 남는 쓴맛에 집중한다.'], ['독일 헬레스', '#efbc45', '빵 · 곡물', '빵 속처럼 부드러운 단맛이 남는지 본다.']],
  [['슈바르츠비어', '#382320', '라거 · 은은한 로스팅', '검은색에 비해 마무리가 얼마나 가벼운지 본다.'], ['아이리시 스타우트', '#261818', '에일 · 볶은 커피', '볶은 곡물의 쌉쌀한 여운을 찾아본다.']],
  [['웨스트 코스트 IPA', '#ce7921', '솔잎 · 자몽', '맑은 호박색과 선명하게 남는 쓴맛을 살핀다.'], ['헤이지 IPA', '#efaa32', '망고 · 복숭아', '과즙을 연상시키는 향과 부드러운 질감을 비교한다.']],
] as const;

function Flight() {
  const [i, setI] = useState(0);
  return (
    <>
      <Options name="비교 주제" items={['밀맥주', '라거', '흑맥주', 'IPA']} value={i} change={setI} />
      <div className="dl-pair">
        {flights[i].map(([name, color, nose, hint]) => (
          <Result key={name} main={name} art={<Glass foam color={color} />}>
            <b>{nose}</b>
            <br />
            {hint}
          </Result>
        ))}
      </div>
      색과 향은 대표적인 예시다. 두 잔에서 공통으로 느껴지는 향부터 찾아보자.
    </>
  );
}

const additions = [
  ['끓이기 초반', '쓴맛을 만드는 시간', '열에 노출되는 시간이 길다. 알파산이 쓴맛을 내는 형태로 바뀌고 향 성분은 많이 날아간다.'],
  ['끓이기 막바지', '쓴맛과 향 사이', '같은 양을 넣어도 초반보다 향을 더 남길 수 있다. 불을 끈 다음에도 온도가 높으면 쓴맛이 더 생긴다.'],
  ['발효 중', '효모와 만난 향', '효모에 따라 일부 향 성분이 변한다. 활발하게 생기는 탄산 기포를 타고 빠져나가는 향도 있다.'],
  ['발효 후', '신선한 홉 향', '끓이지 않고 홉 향을 우려낸다. 향을 강조하기 좋지만 많이 쓰면 풋내나 거친 떫은맛이 생길 수 있다.'],
] as const;

function Hops() {
  const [i, setI] = useState(1);
  const [,title, hint] = additions[i];
  return (
    <>
      같은 홉을 같은 양만큼 넣는다면?
      <Options name="홉 투입 시점" items={additions.map((a) => a[0])} value={i} change={setI} />
      <svg viewBox="0 0 320 37" width="100%" aria-hidden="true">
        <path d="M40 17H280" stroke="currentColor" opacity=".25" strokeWidth="2" />
        {additions.map(([name], j) => <circle key={name} cx={40 + j * 80} cy="17" r={i === j ? 10 : 4} fill={i === j ? 'var(--ink)' : '#999'} />)}
      </svg>
      <Result main={title}>{hint}</Result>
    </>
  );
}

function Gravity() {
  const [og, setOg] = useState(56);
  const [fg, setFg] = useState(12);
  const show = (n: number) => (1 + n / 1000).toFixed(3);
  return (
    <>
      <Range name="발효 전 비중 · OG" min={35} max={95} value={og} display={show(og)} change={setOg} />
      <Range name="발효 후 비중 · FG" min={2} max={25} value={fg} display={show(fg)} change={setFg} />
      <Result main={`예상 도수 ${beerAbv(og / 1000 + 1, fg / 1000 + 1).toFixed(1)}%`}>
        (
        {show(og)}
        {' '}
        −
        {' '}
        {show(fg)}
        ) × 131.25
        <br />
        간이 계산식이다. OG를 그대로 두고 FG만 낮춰 보자. 발효로 줄어든 비중 차이가 커진다.
      </Result>
    </>
  );
}

export default function Beer({ lab }: { lab: 'flight' | 'hops' | 'gravity' }) {
  if (lab === 'flight')
    return <Frame number={1} title="스타일 두 잔 비교"><Flight /></Frame>;
  if (lab === 'hops')
    return <Frame number={2} title="홉을 넣는 순간"><Hops /></Frame>;
  return <Frame number={3} title="비중으로 도수 구하기"><Gravity /></Frame>;
}
