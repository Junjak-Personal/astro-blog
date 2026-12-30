import type { Locale } from '../../../i18n/types';
import { useState } from 'react';
import { Frame, Options, Range, Result } from './Frame';
import { ginjoClasses } from './model';
import { translator } from './translate';

function Rice({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [ratio, setRatio] = useState(50);
  const [added, setAdded] = useState(0);
  const names = ginjoClasses(ratio, added === 1, locale);
  return (
    <>
      <Options name={t('양조 알코올 첨가', 'Brewing alcohol', '醸造アルコール')} items={[t('무첨가', 'None added', '添加なし'), t('양조 알코올 첨가', 'Alcohol added', '添加あり')]} value={added} change={setAdded} />
      <Range name={t('정미보합', 'Rice polishing ratio', '精米歩合')} min={20} max={75} value={ratio} display={`${ratio}%`} change={setRatio} />
      <div className="dl-track" aria-hidden="true"><span style={{ width: `${ratio}%` }} /></div>
      <div>
        {t('현미 100kg → 백미', '100 kg brown rice → polished rice ', '玄米100kg → 白米')}
        <b>
          {ratio}
          kg
        </b>
        {' '}
        {t('· 깎아 낸 부분', '· Removed ', '・削った部分')}
        {100 - ratio}
        kg
      </div>
      <Result main={names || t('긴죠 계열 범위 밖', 'Outside ginjo limits', '吟醸の範囲外')}>
        {ratio <= 50 ? t('50% 이하라 두 가지 명칭의 정미보합 조건에 모두 들어간다.', 'At 50% or less both polishing criteria are met.', '50%以下なら両方の精米歩合の条件を満たす。') : ratio <= 60 ? t('60% 이하지만 다이긴죠의 50% 한도를 넘는다.', 'Within 60% but above the 50% daiginjo limit.', '60%以下だが大吟醸の50%を超える。') : t('60%를 넘으면 긴죠 계열의 정미보합 조건을 충족하지 않는다.', 'Above 60% neither polishing criterion is met.', '60%を超えると吟醸の条件を満たさない。')}
        <br />
        {t('긴죠 계열만 비교한다. 실제 표기에는 제조법과 향미 등 다른 요건도 적용된다.', 'Ginjo categories only. Production and sensory criteria also apply.', '吟醸系のみの比較。実際には製法や香味などの条件もある。')}
      </Result>
    </>
  );
}

function Label({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const labels = [
    ['無濾過', t('무여과', 'Muroka', 'むろか'), t('술을 짠 뒤 활성탄 처리 등을 생략했다. 색이 맑아도 무여과일 수 있다.', 'No further treatment such as charcoal filtration after pressing. It can look clear.', '搾った後の活性炭処理などを省いた。透明な場合もある。'), t('탁도', 'clarity', '透明度')],
    ['生酒', t('나마자케', 'Namazake', 'なまざけ'), t('한 번도 가열 살균하지 않았다. 구매 전에 냉장 보관 안내를 확인하자.', 'Never pasteurised. Check refrigeration instructions.', '一度も火入れしていない。冷蔵の指示を確認しよう。'), t('탄산의 세기', 'carbonation', 'ガス感')],
    ['原酒', t('겐슈', 'Genshu', 'げんしゅ'), t('원칙적으로 짜낸 뒤 물로 도수를 맞추지 않았다. 숫자는 알코올 표시에서 확인한다.', 'Generally undiluted after pressing. Check the stated ABV.', '原則として搾った後に加水調整していない。度数は表示を確認する。'), t('실제 도수', 'actual ABV', '実際の度数')],
  ] as const;
  const [i, setI] = useState(0);
  const [kanji, name, hint, unknown] = labels[i];
  return (
    <>
      {t('라벨에서 궁금한 단어를 눌러 보자.', 'Select a term from the label.', 'ラベルの言葉を選ぼう。')}
      <Options name={t('라벨 표시', 'Label terms', 'ラベルの表示')} items={labels.map((l) => l[0])} value={i} change={setI} />
      <Result main={`${kanji} · ${name}`}>
        {hint}
        <br />
        {t('이 글자만으로는', 'This alone cannot tell you the ', 'この文字だけでは')}
        <b>{unknown}</b>
        {t('를 알 수 없다.', '.', 'はわからない。')}
      </Result>
    </>
  );
}

function Taste({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const styles = [t('담려아마구치', 'Light and sweet', '淡麗甘口'), t('농순아마구치', 'Rich and sweet', '濃醇甘口'), t('담려카라구치', 'Light and dry', '淡麗辛口'), t('농순카라구치', 'Rich and dry', '濃醇辛口')];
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
      <Range name={t('가벼움 → 묵직함', 'Light → full', '軽い → 重い')} min={1} max={6} value={body} display={`${body} / 6`} change={setBody} />
      <Range name={t('드라이함 → 달콤함', 'Dry → sweet', '辛口 → 甘口')} min={1} max={6} value={sweet} display={`${sweet} / 6`} change={setSweet} />
      <Result main={styles[index]}>
        <span lang="ja">
          {weight}
          、
          {finish}
          の日本酒はありますか？
        </span>
        {locale === 'ko' && (
          <>
            <br />
            {body > 3 ? '감칠맛이 진하고' : '산뜻하고'}
            {' '}
            {sweet > 3 ? '달콤한' : '드라이한'}
            {' '}
            니혼슈가 있을까요?
          </>
        )}
        {locale === 'en' && (
          <>
            <br />
            Do you have a
            {' '}
            {body > 3 ? 'rich, savoury' : 'light, refreshing'}
            {' '}
            sake with a
            {' '}
            {sweet > 3 ? 'sweet' : 'dry'}
            {' '}
            finish?
          </>
        )}
      </Result>
      {t('개인의 체감을 표시하는 눈금이다. 라벨의 일본주도와 산도를 환산한 값은 아니다.', 'These are personal impressions, independent of sake meter and acidity readings.', '体感を表す目盛り。日本酒度や酸度からの換算値ではない。')}
    </>
  );
}

export default function Nihonshu({ lab, locale = 'ko' }: { locale?: Locale; lab: 'rice' | 'label' | 'taste' }) {
  const t = translator(locale);
  if (lab === 'rice')
    return <Frame locale={locale} title={t('100kg의 쌀을 깎으면', 'Polishing 100 kg of rice', '米100kgを磨くと')}><Rice locale={locale} /></Frame>;
  if (lab === 'label')
    return <Frame locale={locale} title={t('라벨 한 단어씩 읽기', 'Read a label one word at a time', 'ラベルを一語ずつ読む')}><Label locale={locale} /></Frame>;
  return <Frame locale={locale} title={t('내 취향으로 주문하기', 'Order to your taste', '好みを伝えて注文する')}><Taste locale={locale} /></Frame>;
}
