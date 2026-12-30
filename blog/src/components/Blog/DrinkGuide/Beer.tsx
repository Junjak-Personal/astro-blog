import type { Locale } from '../../../i18n/types';
import { useState } from 'react';
import { Frame, Glass, Options, Range, Result } from './Frame';
import { beerAbv } from './model';
import { translator } from './translate';

function Flight({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const flights = [
    [[t('독일 바이젠', 'German Weizen', 'ドイツのヴァイツェン'), '#e7ae43', t('바나나 · 정향', 'Banana · clove', 'バナナ・クローブ'), t('효모가 남긴 과일과 향신료 향을 찾는다.', 'Look for fruit and spice from the yeast.', '酵母由来の果物とスパイスを探す。')], [t('벨기에 비트비어', 'Belgian witbier', 'ベルギーの白ビール'), '#efd589', t('오렌지 · 코리앤더', 'Orange · coriander', 'オレンジ・コリアンダー'), t('껍질의 쌉쌀한 향과 씨앗의 알싸함을 비교한다.', 'Compare bitter peel with spicy seeds.', '皮のほろ苦さと種の刺激を比べる。')]],
    [[t('독일 필스', 'German Pils', 'ドイツのピルス'), '#e7b42e', t('풀 · 허브', 'Grass · herbs', '草・ハーブ'), t('삼킨 뒤 혀에 남는 쓴맛에 집중한다.', 'Notice the bitterness after swallowing.', '飲み込んだ後の苦味に注目する。')], [t('독일 헬레스', 'German Helles', 'ドイツのヘレス'), '#efbc45', t('빵 · 곡물', 'Bread · grain', 'パン・穀物'), t('빵 속처럼 부드러운 단맛이 남는지 본다.', 'Does a soft bread sweetness linger?', 'パンのような優しい甘みが残るか。')]],
    [[t('슈바르츠비어', 'Schwarzbier', 'シュヴァルツ'), '#382320', t('라거 · 은은한 로스팅', 'Lager · gentle roast', 'ラガー・穏やかな焙煎香'), t('검은색에 비해 마무리가 얼마나 가벼운지 본다.', 'Compare the dark colour to the light finish.', '濃い色と軽い後味を比べる。')], [t('아이리시 스타우트', 'Irish stout', 'アイリッシュスタウト'), '#261818', t('에일 · 볶은 커피', 'Ale · roasted coffee', 'エール・コーヒー'), t('볶은 곡물의 쌉쌀한 여운을 찾아본다.', 'Look for a roasted grain finish.', '煎った穀物のほろ苦い余韻を探す。')]],
    [[t('웨스트 코스트 IPA', 'West Coast IPA', 'ウエストコーストIPA'), '#ce7921', t('솔잎 · 자몽', 'Pine · grapefruit', '松葉・グレープフルーツ'), t('맑은 호박색과 선명하게 남는 쓴맛을 살핀다.', 'Notice the clear amber and lasting bitterness.', '澄んだ琥珀色と残る苦味に注目する。')], [t('헤이지 IPA', 'Hazy IPA', 'ヘイジーIPA'), '#efaa32', t('망고 · 복숭아', 'Mango · peach', 'マンゴー・桃'), t('과즙을 연상시키는 향과 부드러운 질감을 비교한다.', 'Compare juicy aromas and soft texture.', '果汁のような香りと柔らかな口当たりを比べる。')]],
  ] as const;
  const [i, setI] = useState(0);
  return (
    <>
      <Options name={t('비교 주제', 'Compare styles', '比較する種類')} items={[t('밀맥주', 'Wheat', '小麦'), t('라거', 'Lager', 'ラガー'), t('흑맥주', 'Dark beer', '黒ビール'), 'IPA']} value={i} change={setI} />
      <div className="dl-pair">
        {flights[i].map(([name, color, nose, hint]) => (
          <Result key={name} main={name} art={<Glass foam color={color} />}>
            <b>{nose}</b>
            <br />
            {hint}
          </Result>
        ))}
      </div>
      {t('색과 향은 대표적인 예시다. 두 잔에서 공통으로 느껴지는 향부터 찾아보자.', 'Colours and aromas are examples. Find a scent the two share.', '色と香りは一例。二杯に共通する香りを探そう。')}
    </>
  );
}

function Hops({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const additions = [
    [t('끓이기 초반', 'Early boil', '煮沸の初め'), t('쓴맛을 만드는 시간', 'Building bitterness', '苦味を引き出す'), t('열에 노출되는 시간이 길다. 알파산이 쓴맛을 내는 형태로 바뀌고 향 성분은 많이 날아간다.', 'Prolonged heat converts alpha acids into bitter compounds and drives off aromas.', '長く熱するとアルファ酸が苦味成分に変わり、香りが飛ぶ。')],
    [t('끓이기 막바지', 'Late boil', '煮沸の終わり'), t('쓴맛과 향 사이', 'Balancing aroma and bitterness', '苦味と香りの間'), t('같은 양을 넣어도 초반보다 향을 더 남길 수 있다. 불을 끈 다음에도 온도가 높으면 쓴맛이 더 생긴다.', 'More aroma survives. Hot wort can keep developing bitterness even off the heat.', '香りが残りやすい。火を止めても高温なら苦味は増す。')],
    [t('발효 중', 'During fermentation', '発酵中'), t('효모와 만난 향', 'Yeast meets hops', '酵母と出会う香り'), t('효모에 따라 일부 향 성분이 변한다. 활발하게 생기는 탄산 기포를 타고 빠져나가는 향도 있다.', 'Yeast can transform aromas. Escaping carbon dioxide carries some away.', '酵母が一部の香りを変える。炭酸ガスと一緒に逃げる香りもある。')],
    [t('발효 후', 'After fermentation', '発酵後'), t('신선한 홉 향', 'Fresh hop aroma', '新鮮なホップ香'), t('끓이지 않고 홉 향을 우려낸다. 향을 강조하기 좋지만 많이 쓰면 풋내나 거친 떫은맛이 생길 수 있다.', 'Steeping without boiling preserves aroma. Too much can taste grassy or harsh.', '煮沸せず香りを引き出す。多すぎると青臭さや渋みが出る。')],
  ] as const;
  const [i, setI] = useState(1);
  const [,title, hint] = additions[i];
  return (
    <>
      {t('같은 홉을 같은 양만큼 넣는다면?', 'What if we keep the hop variety and dose constant?', '同じホップを同じ量だけ使うなら？')}
      <Options name={t('홉 투입 시점', 'Hop timing', '投入時期')} items={additions.map((a) => a[0])} value={i} change={setI} />
      <svg viewBox="0 0 320 37" width="100%" aria-hidden="true">
        <path d="M40 17H280" stroke="currentColor" opacity=".25" strokeWidth="2" />
        {additions.map(([name], j) => <circle key={name} cx={40 + j * 80} cy="17" r={i === j ? 10 : 4} fill={i === j ? 'var(--ink)' : '#999'} />)}
      </svg>
      <Result main={title}>{hint}</Result>
    </>
  );
}

function Gravity({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [og, setOg] = useState(56);
  const [fg, setFg] = useState(12);
  const show = (n: number) => (1 + n / 1000).toFixed(3);
  return (
    <>
      <Range name={t('발효 전 비중 · OG', 'Original gravity · OG', '初期比重 · OG')} min={35} max={95} value={og} display={show(og)} change={setOg} />
      <Range name={t('발효 후 비중 · FG', 'Final gravity · FG', '最終比重 · FG')} min={2} max={25} value={fg} display={show(fg)} change={setFg} />
      <Result main={`${t('예상 도수', 'Estimated ABV', '推定度数')} ${beerAbv(og / 1000 + 1, fg / 1000 + 1).toFixed(1)}%`}>
        (
        {show(og)}
        {' '}
        −
        {' '}
        {show(fg)}
        ) × 131.25
        <br />
        {t('간이 계산식이다. OG를 그대로 두고 FG만 낮춰 보자. 발효로 줄어든 비중 차이가 커진다.', 'An estimate. Hold OG steady and lower FG to widen the gap.', '概算値。OGを固定してFGを下げると比重差が広がる。')}
      </Result>
    </>
  );
}

export default function Beer({ lab, locale = 'ko' }: { locale?: Locale; lab: 'flight' | 'hops' | 'gravity' }) {
  const t = translator(locale);
  if (lab === 'flight')
    return <Frame locale={locale} title={t('스타일 두 잔 비교', 'Compare two styles', '二つのスタイルを比較')}><Flight locale={locale} /></Frame>;
  if (lab === 'hops')
    return <Frame locale={locale} title={t('홉을 넣는 순간', 'When to add hops', 'ホップを加える時点')}><Hops locale={locale} /></Frame>;
  return <Frame locale={locale} title={t('비중으로 도수 구하기', 'Estimate ABV from gravity', '比重から度数を推定')}><Gravity locale={locale} /></Frame>;
}
