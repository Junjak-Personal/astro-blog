import type { Locale } from '../../../i18n/types';
import { useState } from 'react';
import { Frame, Glass, Options, Range, Result } from './Frame';
import { dilution, maltBlend } from './model';
import { translator } from './translate';

function Blend({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [source, setSource] = useState(0);
  const [b, setB] = useState(65);
  const { name, age } = maltBlend(source === 0, b, locale);
  return (
    <>
      {t('스카치 싱글 몰트 두 통을 골랐다. 18년 원액의 비율을 100%까지 올려 보자.', 'Two casks of single malt Scotch. Take the 18-year share to 100%.', 'スコッチのシングルモルト二樽。18年物を100%まで増やそう。')}
      <Options name={t('두 통의 출처', 'Cask origins', '二樽の出所')} items={[t('같은 증류소', 'Same distillery', '同じ蒸溜所'), t('다른 증류소', 'Different distilleries', '別の蒸溜所')]} value={source} change={setSource} />
      <Range name={t('18년 원액 비율', 'Share aged 18 years', '18年物の割合')} min={0} max={100} value={b} display={`${b}%`} change={setB} />
      <div className="dl-track" aria-hidden="true"><span style={{ width: `${100 - b}%` }} /></div>
      <div>
        {t('12년 원액', '12 years ', '12年物')}
        {100 - b}
        {t('% · 18년 원액', '% · 18 years ', '%・18年物')}
        {b}
        %
      </div>
      <Result main={`${name} · ${age}${t('년', ' years', '年')}`}>
        {b === 0 || b === 100 ? t('한쪽 통의 원액만 사용했다.', 'Only one cask contributes.', '一樽だけを使用。') : source === 0 ? t('두 통 모두 같은 증류소에서 나왔다.', 'Both casks come from one distillery.', '二樽とも同じ蒸溜所から。') : t('두 증류소의 몰트 원액이 함께 들어갔다.', 'Malts from two distilleries are present.', '二つの蒸溜所のモルトを使用。')}
        {b > 0 && b < 100 ? t(' 12년 원액이 1%만 들어가도 연수는 12년으로 표시한다.', ' Even 1% of the younger malt makes the age statement 12 years.', '12年物が1%でも入れば表示は12年。') : ''}
      </Result>
    </>
  );
}

function Wood({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const casks = [
    [t('버번', 'Bourbon', 'バーボン'), t('바닐라 · 꿀 · 코코넛', 'Vanilla · honey · coconut', 'バニラ・蜂蜜・ココナッツ'), t('버번을 담았던 통이다. 새 오크에서 왔던 향이 다음 위스키에도 남을 수 있다.', 'New oak flavours can carry over through a former bourbon barrel.', 'バーボン樽には新樽由来の香りが残ることがある。')],
    [t('셰리', 'Sherry', 'シェリー'), t('건포도 · 호두 · 향신료', 'Raisins · walnuts · spice', 'レーズン・クルミ・スパイス'), t('셰리로 준비한 통이다. 같은 셰리 계열이어도 나무의 종류와 셰리 스타일에 따라 차이가 크다.', 'A sherry-seasoned cask varies with oak and sherry style.', 'シェリーで整えた樽。木材とシェリーの種類で変わる。')],
  ] as const;
  const [type, setType] = useState(0);
  const [fill, setFill] = useState(0);
  const [,nose, hint] = casks[type];
  return (
    <>
      {t('이전에 담았던 술', 'Previous contents', '以前の中身')}
      <Options name={t('이전 내용물', 'Previous drink', '前に入っていた酒')} items={casks.map((c) => c[0])} value={type} change={setType} />
      {t('스카치 숙성에 사용한 횟수', 'Uses for Scotch maturation', 'スコッチの熟成に使った回数')}
      <Options name={t('사용 이력', 'Fill history', '使用歴')} items={[t('첫 사용 · First Fill', 'First fill', '初回'), t('재사용 · Refill', 'Refill', '再使用')]} value={fill} change={setFill} />
      <Result main={fill ? t('곡물과 발효 과일 향부터', 'Start with grain and fermented fruit', '穀物や発酵した果実から') : nose}>
        {hint}
        {' '}
        {fill ? `${t('원액 자체의 향을 먼저 찾고 다음 향이 남는지 살핀다.', 'Look for the spirit first, then traces of', '原酒の香りの後に探す余韻')} · ${nose}` : t('통의 영향이 비교적 선명할 수 있다. 그 뒤에 숨은 원액의 향도 찾아보자.', 'Cask influence may be clear. Look for the spirit behind it.', '樽の影響が出やすい。奥にある原酒の香りも探そう。')}
      </Result>
      {t('같은 원액을 비슷한 기간 숙성했다고 가정한 시음 예시다.', 'Assumes similar maturation periods and identical spirit.', '同じ原酒を同程度の期間熟成した場合の例。')}
    </>
  );
}

function Water({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [abv, setAbv] = useState(64.1);
  const [amount, setAmount] = useState(10);
  const [water, setWater] = useState(3);
  const total = amount + water;
  const result = dilution(abv, amount, water);
  return (
    <>
      <Range name={t('원액 도수', 'Starting ABV', '元の度数')} min={40} max={75} step={0.1} value={abv} display={`${abv.toFixed(1)}%`} change={setAbv} />
      <Range name={t('위스키', 'Whisky', 'ウイスキー')} min={5} max={45} value={amount} display={`${amount} mL`} change={setAmount} />
      <Range name={t('추가한 물', 'Water added', '加えた水')} min={0} max={20} step={0.5} value={water} display={`${water} mL`} change={setWater} />
      <Result main={`${abv.toFixed(1)}% → ${result.toFixed(1)}%`} art={<Glass level={total / 65} color={`rgba(201,111,14,${amount / total})`} />}>
        {t('총 부피 약', 'Approximate volume', '総量 約')}
        {' '}
        {total}
        {t('mL · 순알코올', 'mL · Pure alcohol', 'mL・純アルコール')}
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
        {t('물을 넣어도 순알코올의 양은 그대로다.', 'Adding water leaves the amount of pure alcohol unchanged.', '水を加えても純アルコール量は変わらない。')}
      </Result>
    </>
  );
}

export default function Whisky({ lab, locale = 'ko' }: { locale?: Locale; lab: 'blend' | 'wood' | 'water' }) {
  const t = translator(locale);
  if (lab === 'blend')
    return <Frame locale={locale} title={t('두 통을 섞으면 몇 년산일까?', 'Age after blending two casks', '二樽を合わせると何年物？')}><Blend locale={locale} /></Frame>;
  if (lab === 'wood')
    return <Frame locale={locale} title={t('숙성통에 따라 향 찾기', 'Explore cask aromas', '樽ごとの香りを探す')}><Wood locale={locale} /></Frame>;
  return <Frame locale={locale} title={t('가수 전후 도수 비교', 'ABV before and after water', '加水前後の度数')}><Water locale={locale} /></Frame>;
}
