import { useState } from 'react';
import { Frame, Glass, Options, Range, Result } from './Frame';
import { dilution, maltBlend } from './model';

function Blend() {
  const [source, setSource] = useState(0);
  const [b, setB] = useState(65);
  const { name, age } = maltBlend(source === 0, b);
  return (
    <>
      스카치 싱글 몰트 두 통을 골랐다. 18년 원액의 비율을 100%까지 올려 보자.
      <Options name="두 통의 출처" items={['같은 증류소', '다른 증류소']} value={source} change={setSource} />
      <Range name="18년 원액 비율" min={0} max={100} value={b} display={`${b}%`} change={setB} />
      <div className="dl-track" aria-hidden="true"><span style={{ width: `${100 - b}%` }} /></div>
      <div>
        12년 원액
        {100 - b}
        % · 18년 원액
        {b}
        %
      </div>
      <Result main={`${name} · ${age}년`}>
        {b === 0 || b === 100 ? '한쪽 통의 원액만 사용했다.' : source === 0 ? '두 통 모두 같은 증류소에서 나왔다.' : '두 증류소의 몰트 원액이 함께 들어갔다.'}
        {b > 0 && b < 100 ? ' 12년 원액이 1%만 들어가도 연수는 12년으로 표시한다.' : ''}
      </Result>
    </>
  );
}

const casks = [
  ['버번', '바닐라 · 꿀 · 코코넛', '버번을 담았던 통이다. 새 오크에서 왔던 향이 다음 위스키에도 남을 수 있다.'],
  ['셰리', '건포도 · 호두 · 향신료', '셰리로 준비한 통이다. 같은 셰리 계열이어도 나무의 종류와 셰리 스타일에 따라 차이가 크다.'],
] as const;
function Wood() {
  const [type, setType] = useState(0);
  const [fill, setFill] = useState(0);
  const [,nose, hint] = casks[type];
  return (
    <>
      이전에 담았던 술
      <Options name="이전 내용물" items={casks.map((c) => c[0])} value={type} change={setType} />
      스카치 숙성에 사용한 횟수
      <Options name="사용 이력" items={['첫 사용 · First Fill', '재사용 · Refill']} value={fill} change={setFill} />
      <Result main={fill ? '곡물과 발효 과일 향부터' : nose}>
        {hint}
        {' '}
        {fill ? `이미 한 번 이상 성분이 우러났으니 원액 자체의 향을 먼저 찾고, 그 뒤에 ${nose} 향이 남는지 살핀다.` : '통의 영향이 비교적 선명할 수 있다. 그 뒤에 숨은 원액의 향도 찾아보자.'}
      </Result>
      같은 원액을 비슷한 기간 숙성했다고 가정한 시음 예시다.
    </>
  );
}

function Water() {
  const [abv, setAbv] = useState(64.1);
  const [amount, setAmount] = useState(10);
  const [water, setWater] = useState(3);
  const total = amount + water;
  const result = dilution(abv, amount, water);
  return (
    <>
      <Range name="원액 도수" min={40} max={75} step={0.1} value={abv} display={`${abv.toFixed(1)}%`} change={setAbv} />
      <Range name="위스키" min={5} max={45} value={amount} display={`${amount} mL`} change={setAmount} />
      <Range name="추가한 물" min={0} max={20} step={0.5} value={water} display={`${water} mL`} change={setWater} />
      <Result main={`${abv.toFixed(1)}% → ${result.toFixed(1)}%`} art={<Glass level={total / 65} color={`rgba(201,111,14,${amount / total})`} />}>
        총 부피 약
        {' '}
        {total}
        mL · 순알코올
        {' '}
        {(abv * amount / 100).toFixed(2)}
        mL
        <br />
        {abv.toFixed(1)}
        {' '}
        ×
        {amount}
        {' '}
        ÷ (
        {amount}
        {' '}
        +
        {water}
        )
        <br />
        물을 넣어도 순알코올의 양은 그대로다.
      </Result>
    </>
  );
}

export default function Whisky({ lab }: { lab: 'blend' | 'wood' | 'water' }) {
  if (lab === 'blend')
    return <Frame number={1} title="두 통을 섞으면 몇 년산일까?"><Blend /></Frame>;
  if (lab === 'wood')
    return <Frame number={2} title="숙성통에 따라 향 찾기"><Wood /></Frame>;
  return <Frame number={3} title="가수 전후 도수 비교"><Water /></Frame>;
}
