import type { Locale } from '../../../i18n/types';
import { useState } from 'react';
import { Options, Result, Ruby } from './Frame';
import { translator } from './translate';

/* -------------------------------------------------------------------------- */
/* 1. Fermentation Pathways + Sandan-Jikomi 4-Day Timeline                    */
/* -------------------------------------------------------------------------- */

interface MashStage {
  day: string;
  kanji: string;
  reading: string;
  label: Record<Locale, string>;
  ratio: number;
  addition: Record<Locale, string>;
  note: Record<Locale, string>;
}

const MASH_STAGES: readonly MashStage[] = [
  {
    day: 'Day 0',
    kanji: '酒母',
    reading: 'しゅぼ',
    label: { ko: '주모 (밑술)', en: 'Shubo (Starter)', jp: '酒母（もと）' },
    ratio: 7,
    addition: {
      ko: '총 원료의 약 7% · 효모 대량 배양 완료',
      en: '~7% of total mash · dense healthy yeast colony ready',
      jp: '総原料の約7％・優良酵母を高密度に培養済み',
    },
    note: {
      ko: '강한 산성(유산) 환경에서 우량 효모를 고밀도로 키워 잡균의 침입을 먼저 봉쇄한다.',
      en: 'High lactic acidity and dense yeast suppress spoilage microbes before scaling up.',
      jp: '乳酸の酸性環境と高密度の酵母で雑菌の繁殖を防ぎ、本仕込みの土台を整える。',
    },
  },
  {
    day: 'Day 1',
    kanji: '初添え',
    reading: 'はつぞえ',
    label: { ko: '하츠조에 (1단)', en: 'Hatsuzoe (1st)', jp: '初添え（一段目）' },
    ratio: 22,
    addition: {
      ko: '1차 투입 (약 15%) · 누적 22%',
      en: '1st addition (~15%) · cumulative 22%',
      jp: '1回目投入（約15％）・累計22％',
    },
    note: {
      ko: '주모의 약 두 배 규모로 찐 쌀·쌀누룩·물을 더해 효모가 무리 없이 적응하도록 돕는다.',
      en: 'Roughly doubles the starter volume with steamed rice, koji, and water so yeast adapts cleanly.',
      jp: '酒母の約2倍量の蒸米・麹・水を加え、酵母濃度を落とし過ぎずに発酵を立ち上げる。',
    },
  },
  {
    day: 'Day 2',
    kanji: '踊り',
    reading: 'おどり',
    label: { ko: '오도리 (휴식)', en: 'Odori (Rest)', jp: '踊り（休止日）' },
    ratio: 22,
    addition: {
      ko: '추가 투입 없음 · 효모 증식 대기 (누적 22%)',
      en: 'No addition · yeast multiplication day (22%)',
      jp: '投入なし・酵母を増殖させる休息日（累計22％）',
    },
    note: {
      ko: '하루 쉬며 효모 개체 수를 충분히 불린다. 모로미 표면이 춤추듯 보글거려 ‘오도리’라 부른다.',
      en: 'A 24-hour pause lets yeast multiply vigorously; gentle bubbling gives this "dancing" day its name.',
      jp: '丸一日置いて酵母数を十分に増やす。もろみが踊るように泡立つ様子から名付けられた。',
    },
  },
  {
    day: 'Day 3',
    kanji: '仲添え',
    reading: 'なかぞえ',
    label: { ko: '나카조에 (2단)', en: 'Nakazoe (2nd)', jp: '仲添え（二段目）' },
    ratio: 52,
    addition: {
      ko: '2차 투입 (약 30%) · 누적 52%',
      en: '2nd addition (~30%) · cumulative 52%',
      jp: '2回目投入（約30％）・累計52％',
    },
    note: {
      ko: '하츠조에의 약 두 배 분량을 투입한다. 효모 밀도가 이미 높아 산도와 온도가 안정적으로 유지된다.',
      en: 'Adds roughly double the first addition; strong yeast density keeps temperature and acidity stable.',
      jp: '初添えの約2倍量を投入する。十分な酵母密度により温度と酸度が安定して保たれる。',
    },
  },
  {
    day: 'Day 4',
    kanji: '留添え',
    reading: 'とめぞえ',
    label: { ko: '토메조에 (3단)', en: 'Tomezoe (3rd)', jp: '留添え（三段目）' },
    ratio: 100,
    addition: {
      ko: '최종 투입 (약 48%) · 누적 100% 완성',
      en: 'Final addition (~48%) · 100% mash volume',
      jp: '最終投入（約48％）・累計100％仕込み完了',
    },
    note: {
      ko: '나머지 절반 가까이를 투입해 본발효에 들어간다. 이때 물 대신 청주를 넣으면 농후 감미주인 귀양주(貴醸酒)가 된다.',
      en: 'Completes the full mash for 3–4 weeks of cold fermentation; replacing water with sake here creates Kijoshu.',
      jp: '残り約半分を仕込んで本発酵に入る。ここで仕込み水の一部を清酒に替えると貴醸酒になる。',
    },
  },
];

export function FermentationDiagram({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [step, setStep] = useState(4);
  const current = MASH_STAGES[step];

  return (
    <>
      <div className="dl-stage">
        <svg viewBox="0 0 680 278" role="img" aria-label={t('와인 단발효, 맥주 단행복발효, 니혼슈 병행복발효 비교 도식', 'Comparison of wine single fermentation, beer sequential fermentation, and nihonshu multiple parallel fermentation', 'ワインの単発酵、ビールの単行複発酵、日本酒の並行複発酵の比較図')}>
          <defs>
            <marker id="nh-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--edge-stroke)" />
            </marker>
            <marker id="nh-arrow-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--ink)" />
            </marker>
          </defs>

          {/* Row 1: Wine — Single Fermentation */}
          <g>
            <rect x="8" y="10" width="664" height="68" rx="12" fill="var(--node-bg)" stroke="var(--node-stroke)" strokeWidth="1" />
            <text x="22" y="34" fontSize="12.5" fontWeight="700" fill="hsl(var(--foreground))">
              {t('와인 · 단발효', 'Wine · Single', 'ワイン・単発酵')}
            </text>
            <text x="22" y="52" fontSize="10.5" fill="hsl(var(--muted-foreground))">
              {t('単発酵 (たんはっこう)', 'Single Fermentation', 'たんはっこう')}
            </text>

            <rect x="158" y="23" width="132" height="42" rx="8" fill="var(--surface)" stroke="var(--node-stroke)" />
            <text x="224" y="42" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="hsl(var(--foreground))">
              {t('포도당 · 과당', 'Grape Sugars', 'ブドウ糖・果糖')}
            </text>
            <text x="224" y="57" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
              {t('당화 불필요', 'Ready to ferment', '糖化不要')}
            </text>

            <line x1="292" y1="44" x2="342" y2="44" stroke="var(--edge-stroke)" strokeWidth="1.6" markerEnd="url(#nh-arrow)" />

            <rect x="346" y="23" width="150" height="42" rx="8" fill="var(--accent-cool-soft)" stroke="var(--accent-cool)" strokeWidth="1.1" />
            <text x="421" y="42" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="hsl(var(--foreground))">
              {t('효모 단독 발효', 'Yeast Fermentation', '酵母のみで発酵')}
            </text>
            <text x="421" y="57" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
              {t('1단계 반응', 'One-step conversion', '一段階反応')}
            </text>

            <line x1="498" y1="44" x2="540" y2="44" stroke="var(--edge-stroke)" strokeWidth="1.6" markerEnd="url(#nh-arrow)" />

            <rect x="544" y="23" width="116" height="42" rx="8" fill="var(--surface)" stroke="var(--node-stroke)" />
            <text x="602" y="41" textAnchor="middle" fontSize="12" fontWeight="700" fill="hsl(var(--foreground))">11–15% ABV</text>
            <text x="602" y="56" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
              {t('과즙 당분 한계', 'Sugar-limited', '果汁糖分に依存')}
            </text>
          </g>

          {/* Row 2: Beer — Sequential Multiple Fermentation */}
          <g>
            <rect x="8" y="88" width="664" height="72" rx="12" fill="var(--node-bg)" stroke="var(--node-stroke)" strokeWidth="1" />
            <text x="22" y="114" fontSize="12.5" fontWeight="700" fill="hsl(var(--foreground))">
              {t('맥주 · 단행복발효', 'Beer · Sequential', 'ビール・単行複発酵')}
            </text>
            <text x="22" y="132" fontSize="10.5" fill="hsl(var(--muted-foreground))">
              {t('単行複発酵', 'Two separate vessels', 'たんこうふくはっこう')}
            </text>

            <rect x="158" y="103" width="102" height="42" rx="8" fill="var(--surface)" stroke="var(--node-stroke)" />
            <text x="209" y="122" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="hsl(var(--foreground))">
              {t('맥아 전분', 'Malt Starch', '麦芽でんぷん')}
            </text>
            <text x="209" y="137" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
              {t('고분자 탄수화물', 'Complex starch', '多糖類')}
            </text>

            <line x1="262" y1="124" x2="288" y2="124" stroke="var(--edge-stroke)" strokeWidth="1.6" markerEnd="url(#nh-arrow)" />

            <rect x="292" y="103" width="106" height="42" rx="8" fill="var(--accent-warm-soft)" stroke="var(--accent-warm)" strokeWidth="1.1" />
            <text x="345" y="121" textAnchor="middle" fontSize="11" fontWeight="650" fill="hsl(var(--foreground))">
              {t('① 당화조', '1. Mash Tun', '① 糖化槽')}
            </text>
            <text x="345" y="136" textAnchor="middle" fontSize="9.8" fill="hsl(var(--muted-foreground))">
              {t('맥아 효소 → 맥즙', 'Enzymes → Wort', '麦芽酵素→麦汁')}
            </text>

            <line x1="400" y1="124" x2="424" y2="124" stroke="var(--edge-stroke)" strokeWidth="1.6" markerEnd="url(#nh-arrow)" />

            <rect x="428" y="103" width="94" height="42" rx="8" fill="var(--accent-warm-soft)" stroke="var(--accent-warm)" strokeWidth="1.1" />
            <text x="475" y="121" textAnchor="middle" fontSize="11" fontWeight="650" fill="hsl(var(--foreground))">
              {t('② 발효조', '2. Fermenter', '② 発酵槽')}
            </text>
            <text x="475" y="136" textAnchor="middle" fontSize="9.8" fill="hsl(var(--muted-foreground))">
              {t('고농도 당 노출', 'High initial sugar', '高濃度糖液')}
            </text>

            <line x1="524" y1="124" x2="540" y2="124" stroke="var(--edge-stroke)" strokeWidth="1.6" markerEnd="url(#nh-arrow)" />

            <rect x="544" y="103" width="116" height="42" rx="8" fill="var(--surface)" stroke="var(--node-stroke)" />
            <text x="602" y="121" textAnchor="middle" fontSize="12" fontWeight="700" fill="hsl(var(--foreground))">4–9% ABV</text>
            <text x="602" y="136" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
              {t('삼투압 제약', 'Osmotic ceiling', '浸透圧の制約')}
            </text>
          </g>

          {/* Row 3: Nihonshu — Multiple Parallel Fermentation (Highlighted) */}
          <g>
            <rect x="8" y="170" width="664" height="98" rx="12" fill="var(--wash)" stroke="var(--ink)" strokeWidth="1.5" />
            <text x="22" y="197" fontSize="12.5" fontWeight="750" fill="var(--ink-strong)">
              {t('니혼슈 · 병행복발효', 'Nihonshu · Parallel', '日本酒・並行複発酵')}
            </text>
            <text x="22" y="215" fontSize="10.5" fill="var(--ink)">
              <tspan x="22">並行複発酵</tspan>
              <tspan x="22" dy="15">へいこうふくはっこう</tspan>
            </text>
            <text x="22" y="249" fontSize="10" fill="hsl(var(--muted-foreground))">
              {t('단일 탱크 동시 진행', 'Simultaneous in 1 tank', '単一タンクで同時進行')}
            </text>

            <rect x="158" y="198" width="96" height="44" rx="8" fill="var(--node-bg)" stroke="var(--wash-border)" />
            <text x="206" y="217" textAnchor="middle" fontSize="11.5" fontWeight="650" fill="hsl(var(--foreground))">
              {t('찐 쌀 전분', 'Rice Starch', '蒸米でんぷん')}
            </text>
            <text x="206" y="232" textAnchor="middle" fontSize="9.8" fill="hsl(var(--muted-foreground))">
              {t('심백(心白)', 'Shinpaku core', '心白')}
            </text>

            <line x1="256" y1="220" x2="278" y2="220" stroke="var(--ink)" strokeWidth="1.8" markerEnd="url(#nh-arrow-ink)" />

            {/* Single Tank Box showing simultaneous loop */}
            <rect x="282" y="180" width="236" height="78" rx="10" fill="var(--node-bg)" stroke="var(--ink)" strokeWidth="1.4" strokeDasharray="4 2" />
            <text x="400" y="196" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--ink)">
              {t('단일 발효 탱크 (모로미 · もろみ)', 'Single Tank (Moromi Mash)', '単一発酵タンク（もろみ）')}
            </text>

            <rect x="292" y="204" width="96" height="36" rx="7" fill="var(--accent-warm-soft)" stroke="var(--accent-warm)" strokeWidth="1" />
            <text x="340" y="219" textAnchor="middle" fontSize="10.5" fontWeight="650" fill="hsl(var(--foreground))">
              {t('쌀누룩 당화', 'Koji Amylase', '米麹の糖化')}
            </text>
            <text x="340" y="233" textAnchor="middle" fontSize="9.2" fill="hsl(var(--muted-foreground))">
              {t('전분 → 포도당', 'Starch → Glucose', 'でんぷん→糖')}
            </text>

            {/* Simultaneous cycle arrows */}
            <path d="M 390 216 Q 402 209 412 216" fill="none" stroke="var(--ink)" strokeWidth="1.5" markerEnd="url(#nh-arrow-ink)" />
            <path d="M 412 228 Q 400 235 390 228" fill="none" stroke="var(--ink)" strokeWidth="1.5" markerEnd="url(#nh-arrow-ink)" />

            <rect x="414" y="204" width="94" height="36" rx="7" fill="var(--wash)" stroke="var(--ink)" strokeWidth="1" />
            <text x="461" y="219" textAnchor="middle" fontSize="10.5" fontWeight="650" fill="var(--ink-strong)">
              {t('효모 발효', 'Yeast Action', '酵母の発酵')}
            </text>
            <text x="461" y="233" textAnchor="middle" fontSize="9.2" fill="hsl(var(--muted-foreground))">
              {t('즉시 에탄올화', 'Instant ethanol', '即座にアルコール化')}
            </text>

            <text x="400" y="252" textAnchor="middle" fontSize="9.3" fill="var(--ink-strong)">
              {t('낮은 삼투압 스트레스 유지', 'Low osmotic stress throughout', '低い浸透圧ストレスを維持')}
            </text>

            <line x1="520" y1="220" x2="540" y2="220" stroke="var(--ink)" strokeWidth="1.8" markerEnd="url(#nh-arrow-ink)" />

            <rect x="544" y="196" width="116" height="48" rx="8" fill="var(--node-bg)" stroke="var(--ink)" strokeWidth="1.4" />
            <text x="602" y="216" textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--ink-strong)">18–20% ABV</text>
            <text x="602" y="233" textAnchor="middle" fontSize="9.8" fill="var(--ink)">
              {t('가수 전 도수', 'Before dilution', '加水前の度数')}
            </text>
          </g>
        </svg>
      </div>

      {/* Sandan-Jikomi Interactive 4-Day Timeline */}
      <div style={{ display: 'grid', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
          <strong style={{ fontSize: '13.5px' }}>
            <Ruby kanji="三段仕込み" reading="さんだんじこみ" />
            {' '}
            {t('4일 타임라인 인스펙터', '4-Day Mashing Inspector', '4日間タイムライン')}
          </strong>
          <span className="dl-note">
            {t('각 단계를 클릭해 누적 탱크 용량을 확인하자.', 'Select a stage to inspect mash growth.', '各段階をクリックして仕込みの推移を確認しよう。')}
          </span>
        </div>

        <div className="dl-stage" style={{ padding: '10px 12px' }}>
          <svg viewBox="0 0 640 126" role="img" aria-label={t('삼단 담금 4일 탱크 누적량 차트', 'Three-stage mashing 4-day volume progression', '三段仕込みの4日間タンク容量推移')}>
            {MASH_STAGES.map((s, idx) => {
              const x = 14 + idx * 124;
              const active = idx === step;
              const barMax = 66;
              const barH = Math.max(8, Math.round((s.ratio / 100) * barMax));
              const barY = 82 - barH;
              return (
                <g
                  key={s.day}
                  className="dl-svg-node"
                  role="button"
                  tabIndex={0}
                  aria-pressed={active}
                  aria-label={`${s.day} ${s.kanji} ${s.ratio}%`}
                  onClick={() => setStep(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setStep(idx);
                    }
                  }}
                >
                  <rect
                    x={x}
                    y="6"
                    width="112"
                    height="114"
                    rx="9"
                    fill={active ? 'var(--wash)' : 'var(--node-bg)'}
                    stroke={active ? 'var(--ink)' : 'var(--node-stroke)'}
                    strokeWidth={active ? 1.7 : 1}
                  />
                  {/* Mini tank silhouette */}
                  <rect x={x + 28} y="16" width="56" height={barMax} rx="5" fill="var(--surface-strong)" stroke="var(--node-stroke)" strokeWidth="0.8" />
                  <rect
                    x={x + 29}
                    y={barY}
                    width="54"
                    height={barH}
                    rx="4"
                    fill={idx === 2 ? 'var(--accent-warm)' : 'var(--ink)'}
                    opacity={active ? 0.92 : 0.45}
                  />
                  <text x={x + 56} y={s.ratio >= 22 ? Math.min(76, Math.max(30, barY + barH / 2 + 4)) : barY - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={s.ratio >= 22 ? '#ffffff' : 'hsl(var(--foreground))'}>
                    {s.ratio}
                    %
                  </text>
                  <text x={x + 56} y="97" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={active ? 'var(--ink-strong)' : 'hsl(var(--foreground))'}>
                    {s.day}
                    {' '}
                    ·
                    {s.kanji}
                  </text>
                  <text x={x + 56} y="111" textAnchor="middle" fontSize="9.3" fill="hsl(var(--muted-foreground))">
                    {s.reading}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <Options
          name={t('삼단 담금 단계', 'Three-stage mashing step', '三段仕込みの段階')}
          items={MASH_STAGES.map((s) => `${s.day} ${s.label[locale]}`)}
          value={step}
          change={setStep}
        />

        <Result
          main={(
            <>
              {current.day}
              {' · '}
              <Ruby kanji={current.kanji} reading={current.reading} />
              {' '}
              (
              {current.label[locale]}
              )
            </>
          )}
        >
          <p style={{ color: 'var(--ink-strong)', fontWeight: 600, marginBottom: '4px' }}>
            {current.addition[locale]}
          </p>
          <p>{current.note[locale]}</p>
        </Result>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Interactive Sake Brewing Rice Lineage Tree (14 Cultivars)               */
/* -------------------------------------------------------------------------- */

type RiceId
  = | 'omachi'
    | 'kamenoo'
    | 'miyamanishiki'
    | 'hattannishiki'
    | 'hakutsurunishiki'
    | 'yamadanishiki'
    | 'gohyakumangoku'
    | 'dewasansan'
    | 'ginpu'
    | 'aiyama'
    | 'senbonnishiki'
    | 'koshitanrei'
    | 'akitasakekomachi'
    | 'iwai';

interface RiceNode {
  id: RiceId;
  x: number;
  y: number;
  kanji: string;
  reading: string;
  name: Record<Locale, string>;
  region: Record<Locale, string>;
  year: string;
  originNote: Record<Locale, string>;
  shinpaku: Record<Locale, string>;
  flavor: Record<Locale, string>;
  tag?: Record<Locale, string>;
}

const RICE_NODES: readonly RiceNode[] = [
  // Row 1: Foundational & heirloom roots
  {
    id: 'omachi',
    x: 84,
    y: 44,
    kanji: '雄町',
    reading: 'おまち',
    name: { ko: '오마치', en: 'Omachi', jp: '雄町' },
    region: { ko: '오카야마', en: 'Okayama', jp: '岡山' },
    year: '1859',
    originNote: { ko: '현존 최고(最古) 재래 직계 · 와타리부네의 원류', en: 'Oldest surviving heirloom line; ancestor of Wataribune', jp: '現存最古の在来直系・渡船の原流' },
    shinpaku: { ko: '크고 둥근 심백 · 키가 1.5m 넘어 재배 난도 높음', en: 'Large rounded shinpaku; tall 1.5 m stalks lodge easily', jp: '大きく丸い心白・草丈1.5m超で栽培難度が高い' },
    flavor: { ko: '단단한 감칠맛, 입체적인 여운, 숙성·데우기 적성 우수', en: 'Structured earthy umami, layered depth, excels with age or warmth', jp: '芯のある旨みと立体的な余韻、熟成や燗酒でも真価を発揮' },
    tag: { ko: '재래 원류', en: 'Heirloom', jp: '在来原流' },
  },
  {
    id: 'kamenoo',
    x: 236,
    y: 44,
    kanji: '亀の尾',
    reading: 'かめのお',
    name: { ko: '카메노오', en: 'Kame no O', jp: '亀の尾' },
    region: { ko: '야마가타', en: 'Yamagata', jp: '山形' },
    year: '1893',
    originNote: { ko: '야마가타 재래 선조 · 코시히카리와 고햐쿠만고쿠 원류', en: 'Yamagata heirloom ancestor of Koshihikari & Gohyakumangoku', jp: '山形在来の先祖・コシヒカリと五百万石の源流' },
    shinpaku: { ko: '작지만 단단한 전분 구조 · 1980년대 복원 재배', en: 'Compact firm starch structure; revived in the 1980s', jp: '小粒ながら引き締まったでんぷん構造・1980年代に復刻' },
    flavor: { ko: '개성 있는 산미와 묵직한 쌀의 풍미, 개성파 지자케 핵심', en: 'Distinct acidity and rustic grain depth prized in craft jizake', jp: '個性的な酸味と重厚な米の旨み、個性派地酒の象徴' },
    tag: { ko: '재래 원류', en: 'Heirloom', jp: '在来原流' },
  },
  {
    id: 'miyamanishiki',
    x: 466,
    y: 44,
    kanji: '美山錦',
    reading: 'みやまにしき',
    name: { ko: '미야마니시키', en: 'Miyama Nishiki', jp: '美山錦' },
    region: { ko: '나가노', en: 'Nagano', jp: '長野' },
    year: '1978',
    originNote: { ko: '타카네니시키에 감마선 조사로 육성한 내한성 돌연변이', en: 'Cold-hardy gamma-ray mutant of Takane Nishiki', jp: 'たかね錦へのガンマ線照射で育成された耐冷変異品種' },
    shinpaku: { ko: '선명한 백색 심백 · 한랭 산간지 재배 안정성 탁월', en: 'Bright white shinpaku; outstanding alpine cold tolerance', jp: '明瞭な心白・寒冷な山間地での栽培安定性が抜群' },
    flavor: { ko: '매끄러운 질감과 부드러운 향, 산뜻하고 깔끔한 마무리', en: 'Silky texture, gentle aromatics, crisp mountain clarity', jp: '滑らかな舌触りと穏やかな香り、すっきりした後口' },
    tag: { ko: 'γ선 돌연변이', en: 'γ-ray mutant', jp: 'γ線変異' },
  },
  {
    id: 'hattannishiki',
    x: 696,
    y: 44,
    kanji: '八反錦',
    reading: 'はったんにしき',
    name: { ko: '핫탄니시키', en: 'Hattan Nishiki', jp: '八反錦' },
    region: { ko: '히로시마', en: 'Hiroshima', jp: '広島' },
    year: '1983',
    originNote: { ko: '히로시마 재래종 핫탄구사(八反草) 계통 개량', en: 'Bred from Hiroshima heirloom Hattangusa lineage', jp: '広島在来の八反草系統をベースに改良' },
    shinpaku: { ko: '크고 굵은 심백 · 긴죠·다이긴죠 고도정미 대응', en: 'Broad pronounced shinpaku suited to Ginjo & Daiginjo', jp: '大きく太い心白・吟醸から大吟醸まで対応' },
    flavor: { ko: '경쾌하고 깔끔한 흐름, 히로시마 연수 스타일과 조화', en: 'Bright, tidy palate harmonizing with Hiroshima soft water', jp: '軽快ですっきりした流れ、広島軟水スタイルに好適' },
    tag: { ko: '八反草계', en: 'Hattangusa', jp: '八反草系' },
  },

  // Row 2: Core breeding pillars
  {
    id: 'hakutsurunishiki',
    x: 84,
    y: 166,
    kanji: '白鶴錦',
    reading: 'はくつるにしき',
    name: { ko: '하쿠츠루니시키', en: 'Hakutsuru Nishiki', jp: '白鶴錦' },
    region: { ko: '효고', en: 'Hyogo', jp: '兵庫' },
    year: '2007',
    originNote: { ko: '야마다호 × 와타리부네 (야마다니시키의 형제 교배 계통)', en: 'Sibling cross of Yamadaho × Wataribune (same parents as Yamada Nishiki)', jp: '山田穂 × 渡船（山田錦と同じ両親を持つ兄弟品種）' },
    shinpaku: { ko: '야마다니시키보다 키가 작아 도복 내성이 우수하고 대립', en: 'Shorter, sturdier stalks than Yamada Nishiki with large kernels', jp: '山田錦より短稈で倒伏に強く、大粒で高度精米向き' },
    flavor: { ko: '탄탄한 산미와 선명한 과실감, 깔끔한 구조미', en: 'Firm acidity, clear fruit poise, structured clean finish', jp: 'しっかりした酸味と澄んだ果実味、端正な骨格' },
  },
  {
    id: 'yamadanishiki',
    x: 236,
    y: 166,
    kanji: '山田錦',
    reading: 'やまだにしき',
    name: { ko: '야마다니시키', en: 'Yamada Nishiki', jp: '山田錦' },
    region: { ko: '효고 (특A지구)', en: 'Hyogo (Spec. A)', jp: '兵庫（特A）' },
    year: '1923',
    originNote: { ko: '야마다호(효고) × 와타리부네(오마치 계통) 교배', en: 'Cross of Yamadaho × Wataribune (Omachi lineage)', jp: '山田穂（兵庫） × 渡船（雄町系）の交配' },
    shinpaku: { ko: '대립·선형 심백 · 20~35% 극한 고도정미에도 파손 적음', en: 'Large linear shinpaku; resists shattering even at 20–35% polish', jp: '大粒・線状心白で20〜35％の超高精米でも割れにくい' },
    flavor: { ko: '화사한 긴죠향과 풍성한 감칠맛, 완벽한 균형의 ‘주미의 왕’', en: 'Balanced ginjo aromatics, generous umami — the "King of Sake Rice"', jp: '華やかな吟醸香と豊かな旨みの調和、酒米の王様' },
    tag: { ko: '주미의 왕', en: 'King of Rice', jp: '酒米の王' },
  },
  {
    id: 'gohyakumangoku',
    x: 390,
    y: 166,
    kanji: '五百万石',
    reading: 'ごひゃくまんごく',
    name: { ko: '고햐쿠만고쿠', en: 'Gohyakumangoku', jp: '五百万石' },
    region: { ko: '니가타', en: 'Niigata', jp: '新潟' },
    year: '1957',
    originNote: { ko: '카메노오 계통(신200호) × 키쿠스이(오마치·와타리부네계)', en: 'Kame no O line (Shin 200) × Kikusui (Omachi/Wataribune line)', jp: '亀の尾系（新200号） × 菊水（雄町・渡船系）' },
    shinpaku: { ko: '심백은 크지만 낟알이 작아 50% 미만 고도정미에는 불리', en: 'Large shinpaku in a smaller kernel; limits deep milling under 50%', jp: '心白は大きいが小粒なため50％未満の高度精米にはやや不向き' },
    flavor: { ko: '깨끗하고 경쾌한 니가타 담려카라구치(淡麗辛口)의 대명사', en: 'Defines crisp, transparent Niigata tanrei karakuchi (light & dry)', jp: '透明感ある軽快な新潟「淡麗辛口」の代名詞' },
  },
  {
    id: 'dewasansan',
    x: 544,
    y: 166,
    kanji: '出羽燦々',
    reading: 'でわさんさん',
    name: { ko: '데와산산', en: 'Dewa Sansan', jp: '出羽燦々' },
    region: { ko: '야마가타', en: 'Yamagata', jp: '山形' },
    year: '1995',
    originNote: { ko: '미야마니시키 × 하나후부키 (야마가타현 독자 장려품종)', en: 'Miyama Nishiki × Hanafubuki (Yamagata signature variety)', jp: '美山錦 × 華吹雪（山形県独自の奨励品種）' },
    shinpaku: { ko: '대립·높은 심백 발현율 · 내한·내병·도복 내성 우수', en: 'Large grain, high shinpaku rate; strong cold & lodging resistance', jp: '大粒で心白発現率が高く、耐冷・耐病・耐倒伏に優れる' },
    flavor: { ko: '부드럽고 화사한 준마이긴죠 특화, 매끄러운 감칠맛', en: 'Tailored for supple, aromatic Yamagata Junmai Ginjo', jp: '柔らかく華やかな純米吟醸向け、滑らかな旨み' },
  },
  {
    id: 'ginpu',
    x: 696,
    y: 166,
    kanji: '吟風',
    reading: 'ぎんぷう',
    name: { ko: '긴푸', en: 'Ginpu', jp: '吟風' },
    region: { ko: '홋카이도', en: 'Hokkaido', jp: '北海道' },
    year: '2000',
    originNote: { ko: '핫탄니시키 계통(공육150호) × 키라라397 교배', en: 'Hattan Nishiki line × Hokkaido Kirara 397', jp: '八反錦系（空育150号） × きらら397の交配' },
    shinpaku: { ko: '북방 한랭지 적응력과 큰 심백을 겸비한 홋카이도 주력미', en: 'Combines northern cold hardiness with a broad shinpaku core', jp: '寒冷地適性と大きな心白を兼ね備えた北海道の主力酒米' },
    flavor: { ko: '맑고 힘 있는 바디감과 깔끔한 여운의 홋카이도 고급주', en: 'Clean, poised body with crisp freshness in Hokkaido premium sake', jp: '澄んで芯のあるボディと端正な余韻を持つ北海道の上級酒' },
  },

  // Row 3: Modern descendants & Kyoto independent heirloom
  {
    id: 'aiyama',
    x: 84,
    y: 288,
    kanji: '愛山',
    reading: 'あいやま',
    name: { ko: '아이야마', en: 'Aiyama', jp: '愛山' },
    region: { ko: '효고', en: 'Hyogo', jp: '兵庫' },
    year: '1941',
    originNote: { ko: '야마다니시키 × 오마치 혈통(아이후네117 × 산유67)', en: 'Cross combining Yamada Nishiki and Omachi lines', jp: '山田錦と雄町の血統を併せ持つ（愛船117 × 山雄67）' },
    shinpaku: { ko: '매우 큰 심백과 높은 용해성 · 재배량이 적은 희소 품종', en: 'Extra-large soluble shinpaku; scarce low-yield cultivar', jp: '極めて大きな心白と高い溶解性・生産量の少ない希少品種' },
    flavor: { ko: '쥬시한 과실감과 농밀한 감칠맛, 고급 지자케의 인기 품종', en: 'Juicy fruit intensity and plush umami coveted by craft brewers', jp: 'ジューシーな果実味と濃密な旨みで人気を集める希少米' },
  },
  {
    id: 'senbonnishiki',
    x: 236,
    y: 288,
    kanji: '千本錦',
    reading: 'せんぼんにしき',
    name: { ko: '센본니시키', en: 'Senbon Nishiki', jp: '千本錦' },
    region: { ko: '히로시마', en: 'Hiroshima', jp: '広島' },
    year: '1990',
    originNote: { ko: '야마다니시키 × 나카테신센본 (히로시마 기후 적응)', en: 'Yamada Nishiki × Nakate Shinsenbon adapted to Hiroshima', jp: '山田錦 × 中生新千本（広島の気候向けに育成）' },
    shinpaku: { ko: '적정한 당화 속도와 안정된 심백 크기', en: 'Balanced saccharification rate and uniform shinpaku', jp: '適正な糖化速度と安定した心白サイズ' },
    flavor: { ko: '선명한 긴죠향과 시원한 균형미, 맑은 여운', en: 'Clear ginjo aromatics, refreshing poise, crisp finish', jp: '明瞭な吟醸香と爽やかなバランス、清澄な後口' },
  },
  {
    id: 'koshitanrei',
    x: 390,
    y: 288,
    kanji: '越淡麗',
    reading: 'こしたんれい',
    name: { ko: '코시탄레이', en: 'Koshitanrei', jp: '越淡麗' },
    region: { ko: '니가타', en: 'Niigata', jp: '新潟' },
    year: '2004',
    originNote: { ko: '야마다니시키 × 고햐쿠만고쿠 (1989년 착수, 15년 육성)', en: 'Yamada Nishiki × Gohyakumangoku (15-year Niigata breeding)', jp: '山田錦 × 五百万石（1989年着手、15年かけて完成）' },
    shinpaku: { ko: '고햐쿠만고쿠의 소립 한계를 극복한 니가타 다이긴죠 전용미', en: 'Overcomes Gohyakumangoku kernel size limits for Daiginjo milling', jp: '五百万石の小粒さを克服した新潟独自の大吟醸向け品種' },
    flavor: { ko: '부드러운 감칠맛과 니가타 특유의 투명한 피니시 양립', en: 'Unites gentle softness with Niigata\'s signature crystalline finish', jp: '柔らかな膨らみと新潟らしい透明感ある切れ味を両立' },
  },
  {
    id: 'akitasakekomachi',
    x: 544,
    y: 288,
    kanji: 'あきた酒こまち',
    reading: 'あきたさけこまち',
    name: { ko: '아키타사케코마치', en: 'Akita Sake Komachi', jp: 'あきた酒こまち' },
    region: { ko: '아키타', en: 'Akita', jp: '秋田' },
    year: '1992',
    originNote: { ko: '아키타현 전략 육성 (미야마니시키 계통 간접 계승)', en: 'Akita strategic cultivar (indirect Miyama Nishiki ancestry)', jp: '秋田県戦略育成（美山錦の系譜を間接的に継承）' },
    shinpaku: { ko: '균일한 흡수와 뛰어난 효모 반응성 · 고도정미 안정적', en: 'Uniform water absorption and strong yeast responsiveness', jp: '均一な吸水性と高い酵母反応性・高度精米に安定' },
    flavor: { ko: '섬세한 단맛과 깨끗하고 매끄러운 뒷맛', en: 'Delicate sweetness, pure texture, clean lingering finish', jp: '繊細な甘みと澄んだ余韻が際立つ秋田の現代酒質' },
  },
  {
    id: 'iwai',
    x: 696,
    y: 288,
    kanji: '祝',
    reading: 'いわい',
    name: { ko: '이와이', en: 'Iwai', jp: '祝' },
    region: { ko: '교토', en: 'Kyoto', jp: '京都' },
    year: '1933 / 1991',
    originNote: { ko: '교토 재래 노죠호(野条穂) 파생 · 1991년 지역 복원', en: 'Derived from Kyoto heirloom Nojoho; revived in 1991', jp: '京都在来の野条穂から派生・1991年に地域復刻' },
    shinpaku: { ko: '크고 단단한 심백 · 저단백으로 교토 연수 양조에 최적', en: 'Large firm low-protein shinpaku tailored to soft Fushimi water', jp: '大きく堅実な心白・低タンパクで京都伏見の軟水に最適' },
    flavor: { ko: '우아하고 부드러운 질감, 은은한 과실감과 우아한 여운', en: 'Graceful silky texture, subtle fruit, refined soft finish', jp: '優雅で柔らかな口当たり、穏やかな香りと気品ある余韻' },
    tag: { ko: '교토 독립계', en: 'Kyoto line', jp: '京都独立系' },
  },
];

interface RiceEdge {
  from: RiceId;
  to: RiceId;
  indirect?: boolean;
  outerLeft?: boolean;
  midChannel?: boolean;
}

const RICE_EDGES: readonly RiceEdge[] = [
  { from: 'omachi', to: 'hakutsurunishiki', indirect: true },
  { from: 'omachi', to: 'yamadanishiki', indirect: true },
  { from: 'omachi', to: 'gohyakumangoku', indirect: true },
  { from: 'omachi', to: 'aiyama', indirect: true, outerLeft: true },
  { from: 'kamenoo', to: 'gohyakumangoku', indirect: true },
  { from: 'yamadanishiki', to: 'aiyama' },
  { from: 'yamadanishiki', to: 'senbonnishiki' },
  { from: 'yamadanishiki', to: 'koshitanrei' },
  { from: 'gohyakumangoku', to: 'koshitanrei' },
  { from: 'miyamanishiki', to: 'dewasansan' },
  { from: 'miyamanishiki', to: 'akitasakekomachi', indirect: true, midChannel: true },
  { from: 'hattannishiki', to: 'ginpu' },
];

const NODE_W = 132;
const NODE_H = 50;

function collectAncestors(target: RiceId): Set<RiceId> {
  const result = new Set<RiceId>();
  const stack: RiceId[] = [target];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const e of RICE_EDGES) {
      if (e.to === cur && !result.has(e.from)) {
        result.add(e.from);
        stack.push(e.from);
      }
    }
  }
  return result;
}

function collectDescendants(target: RiceId): Set<RiceId> {
  const result = new Set<RiceId>();
  const stack: RiceId[] = [target];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const e of RICE_EDGES) {
      if (e.from === cur && !result.has(e.to)) {
        result.add(e.to);
        stack.push(e.to);
      }
    }
  }
  return result;
}

function buildEdgePath(edge: RiceEdge, map: Map<RiceId, RiceNode>): string {
  const a = map.get(edge.from)!;
  const b = map.get(edge.to)!;
  if (edge.outerLeft) {
    const sx = a.x - NODE_W / 2;
    const sy = a.y;
    const tx = b.x - NODE_W / 2;
    const ty = b.y;
    return `M ${sx} ${sy} C 8 ${sy + 30}, 8 ${ty - 30}, ${tx} ${ty}`;
  }
  if (edge.midChannel) {
    const sx = a.x;
    const sy = a.y + NODE_H / 2;
    const tx = b.x - 16;
    const ty = b.y - NODE_H / 2;
    return `M ${sx} ${sy} C ${sx - 10} ${sy + 85}, 466 ${ty - 70}, ${tx} ${ty}`;
  }
  const sx = a.x;
  const sy = a.y + NODE_H / 2;
  const tx = b.x;
  const ty = b.y - NODE_H / 2;
  const midY = (sy + ty) / 2;
  return `M ${sx} ${sy} C ${sx} ${midY}, ${tx} ${midY}, ${tx} ${ty}`;
}

export function LineageDiagram({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [selected, setSelected] = useState<RiceId>('yamadanishiki');

  const nodeMap = new Map(RICE_NODES.map((n) => [n.id, n]));
  const ancestors = collectAncestors(selected);
  const descendants = collectDescendants(selected);
  const activeNode = nodeMap.get(selected)!;

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span className="dl-note">
          {t('품종 노드를 클릭하면 조상(금색)과 후손(에메랄드) 교배 계보가 강조된다.', 'Click any cultivar to highlight its ancestors (gold) and descendants (emerald).', '品種ノードをクリックすると祖先（金）と後代（翠）の交配系譜がハイライトされる。')}
        </span>
        <div className="dl-badge-row">
          <span className="dl-badge" style={{ borderColor: 'var(--accent-warm)', background: 'var(--accent-warm-soft)', color: 'hsl(var(--foreground))' }}>
            {t('조상 계보', 'Ancestors', '祖先系譜')}
          </span>
          <span className="dl-badge" data-active="true">
            {t('선택 / 후손', 'Selected / Descendants', '選択・後代')}
          </span>
        </div>
      </div>

      <div className="dl-stage">
        <svg
          viewBox="0 0 780 332"
          style={{ minWidth: '640px' }}
          role="img"
          aria-label={t('주요 주조호적미 14종 인터랙티브 교배 계보도', 'Interactive breeding lineage tree of 14 major sake brewing rice cultivars', '主要酒造好適米14品種のインタラクティブ交配系譜図')}
        >
          <defs>
            <marker id="rice-arr-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 1 2 L 8.5 5 L 1 8 z" fill="var(--edge-stroke)" />
            </marker>
            <marker id="rice-arr-warm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
              <path d="M 1 2 L 8.5 5 L 1 8 z" fill="var(--accent-warm)" />
            </marker>
            <marker id="rice-arr-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
              <path d="M 1 2 L 8.5 5 L 1 8 z" fill="var(--ink)" />
            </marker>
          </defs>

          {/* Subtle tier guides */}
          <text x="16" y="13" fontSize="9.5" fontWeight="650" fill="hsl(var(--muted-foreground))" opacity="0.8">
            {t('1세대 · 재래 원류 및 독립 모본', 'Gen 1 · Heirlooms & Primary Roots', '第1世代・在来原流と親品種')}
          </text>
          <text x="16" y="134" fontSize="9.5" fontWeight="650" fill="hsl(var(--muted-foreground))" opacity="0.8">
            {t('2세대 · 핵심 교배 주력미', 'Gen 2 · Core Crosses', '第2世代・中核交配品種')}
          </text>
          <text x="16" y="256" fontSize="9.5" fontWeight="650" fill="hsl(var(--muted-foreground))" opacity="0.8">
            {t('3세대 · 지역 특화 육성 및 독립 복원', 'Gen 3 · Regional Specialties & Revivals', '第3世代・地域特化育成と復刻種')}
          </text>

          {/* Edges */}
          {RICE_EDGES.map((edge) => {
            const isAncEdge = (edge.to === selected || ancestors.has(edge.to)) && ancestors.has(edge.from);
            const isDescEdge = (edge.from === selected || descendants.has(edge.from)) && descendants.has(edge.to);
            const stroke = isAncEdge ? 'var(--accent-warm)' : isDescEdge ? 'var(--ink)' : 'var(--edge-stroke)';
            const width = isAncEdge || isDescEdge ? 2.2 : 1.2;
            const opacity = isAncEdge || isDescEdge ? 0.95 : 0.34;
            const marker = isAncEdge ? 'url(#rice-arr-warm)' : isDescEdge ? 'url(#rice-arr-ink)' : 'url(#rice-arr-muted)';
            return (
              <path
                key={`${edge.from}-${edge.to}`}
                d={buildEdgePath(edge, nodeMap)}
                fill="none"
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={edge.indirect ? '4 3' : undefined}
                opacity={opacity}
                markerEnd={marker}
              />
            );
          })}

          {/* Nodes */}
          {RICE_NODES.map((n) => {
            const isSel = n.id === selected;
            const isAnc = ancestors.has(n.id);
            const isDesc = descendants.has(n.id);
            const related = isSel || isAnc || isDesc;
            const fill = isSel
              ? 'var(--wash)'
              : isAnc
                ? 'var(--accent-warm-soft)'
                : isDesc
                  ? 'var(--wash)'
                  : 'var(--node-bg)';
            const stroke = isSel
              ? 'var(--ink)'
              : isAnc
                ? 'var(--accent-warm)'
                : isDesc
                  ? 'var(--ink)'
                  : 'var(--node-stroke)';
            const strokeWidth = isSel ? 2.2 : isAnc || isDesc ? 1.5 : 1;

            return (
              <g
                key={n.id}
                className="dl-svg-node"
                opacity={related ? 1 : 0.42}
                role="button"
                tabIndex={0}
                aria-pressed={isSel}
                aria-label={`${n.name[locale]} (${n.kanji}, ${n.region[locale]})`}
                onClick={() => setSelected(n.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelected(n.id);
                  }
                }}
              >
                <rect
                  x={n.x - NODE_W / 2}
                  y={n.y - NODE_H / 2}
                  width={NODE_W}
                  height={NODE_H}
                  rx="10"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                />
                <text
                  x={n.x}
                  y={n.y - 6}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight={isSel ? '800' : '700'}
                  fill={isSel ? 'var(--ink-strong)' : 'hsl(var(--foreground))'}
                >
                  {n.kanji}
                </text>
                <text
                  x={n.x}
                  y={n.y + 8}
                  textAnchor="middle"
                  fontSize="9.3"
                  fill="hsl(var(--muted-foreground))"
                >
                  {locale === 'jp' ? n.reading : `${n.name[locale]} · ${n.region[locale]}`}
                </text>
                <text
                  x={n.x}
                  y={n.y + 20}
                  textAnchor="middle"
                  fontSize="8.8"
                  fill={isAnc ? 'var(--accent-warm)' : isSel || isDesc ? 'var(--ink)' : 'hsl(var(--muted-foreground))'}
                >
                  {locale === 'jp' ? `${n.region.jp} · ${n.year}` : `${n.reading} · ${n.year}`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Cultivar Detail Card */}
      <Result
        main={(
          <>
            <Ruby kanji={activeNode.kanji} reading={activeNode.reading} />
            {locale !== 'jp' && ` · ${activeNode.name[locale]}`}
          </>
        )}
      >
        <div className="dl-badge-row" style={{ marginBottom: '8px' }}>
          <span className="dl-badge" data-active="true">{activeNode.region[locale]}</span>
          <span className="dl-badge">{activeNode.year}</span>
          {activeNode.tag && <span className="dl-badge">{activeNode.tag[locale]}</span>}
        </div>
        <div style={{ display: 'grid', gap: '4px', fontSize: '13px' }}>
          <div>
            <b>{t('계보 · 육성', 'Lineage', '系譜・育成')}</b>
            {': '}
            {activeNode.originNote[locale]}
          </div>
          <div>
            <b>{t('심백 · 재배', 'Shinpaku & Grain', '心白・特性')}</b>
            {': '}
            {activeNode.shinpaku[locale]}
          </div>
          <div>
            <b>{t('향미 특징', 'Flavor Profile', '酒質の特徴')}</b>
            {': '}
            {activeNode.flavor[locale]}
          </div>
        </div>

        {(ancestors.size > 0 || descendants.size > 0) && (
          <div className="dl-badge-row" style={{ marginTop: '10px' }}>
            {Array.from(ancestors).map((id) => {
              const item = nodeMap.get(id)!;
              return (
                <button
                  key={id}
                  type="button"
                  style={{ minHeight: '28px', padding: '2px 8px', fontSize: '12px', borderColor: 'var(--accent-warm)' }}
                  onClick={() => setSelected(id)}
                >
                  ↑
                  {' '}
                  {item.kanji}
                </button>
              );
            })}
            {Array.from(descendants).map((id) => {
              const item = nodeMap.get(id)!;
              return (
                <button
                  key={id}
                  type="button"
                  style={{ minHeight: '28px', padding: '2px 8px', fontSize: '12px', borderColor: 'var(--ink)' }}
                  onClick={() => setSelected(id)}
                >
                  ↓
                  {' '}
                  {item.kanji}
                </button>
              );
            })}
          </div>
        )}
      </Result>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. East Asian Distillation Routes + Mizuwari vs Oyuwari Convection SVG     */
/* -------------------------------------------------------------------------- */

export function ShochuDiagram({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [route, setRoute] = useState<'both' | 'korea' | 'japan'>('both');
  const [serve, setServe] = useState(0); // 0 = Mizuwari, 1 = Oyuwari

  const koreaActive = route === 'both' || route === 'korea';
  const japanActive = route === 'both' || route === 'japan';

  return (
    <>
      {/* Part A: Historical Distillation Routes */}
      <div style={{ display: 'grid', gap: '8px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <strong style={{ fontSize: '13.5px' }}>
            {t('동북아 증류주 전래 2대 경로', 'Two East Asian Distillation Pathways', '東アジア蒸留酒の2大伝来経路')}
          </strong>
          <Options
            name={t('전래 경로 필터', 'Historical route filter', '伝来経路フィルター')}
            items={[t('전체 비교', 'Both Routes', '両方比較'), t('한반도 경로', 'Korea Route', '朝鮮半島経路'), t('일본 경로', 'Japan Route', '日本経路')]}
            value={route === 'both' ? 0 : route === 'korea' ? 1 : 2}
            change={(i) => setRoute(i === 0 ? 'both' : i === 1 ? 'korea' : 'japan')}
          />
        </div>

        <div className="dl-stage">
          <svg
            viewBox="0 0 680 216"
            role="img"
            aria-label={t('한반도와 일본으로 향한 동북아 증류주 전래 경로 비교', 'Historical distillation pathways into Korea and Japan', '朝鮮半島と日本への東アジア蒸留酒伝来経路の比較')}
          >
            <defs>
              <marker id="sh-arr-warm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--accent-warm)" />
              </marker>
              <marker id="sh-arr-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--ink)" />
              </marker>
            </defs>

            {/* Northern Route: Persia -> Mongol -> Goryeo */}
            <g opacity={koreaActive ? 1 : 0.28}>
              <rect x="8" y="10" width="664" height="90" rx="12" fill="var(--accent-warm-soft)" stroke="var(--accent-warm)" strokeWidth="1.2" />
              <text x="22" y="30" fontSize="11" fontWeight="750" fill="var(--accent-warm)">
                {t('대륙 북방 경로 · 한반도 (안동소주 · 개성소주)', 'Continental Northern Route · Korea', '大陸北方ルート・朝鮮半島')}
              </text>

              <rect x="22" y="40" width="180" height="48" rx="8" fill="var(--node-bg)" stroke="var(--accent-warm)" strokeWidth="1" />
              <text x="112" y="61" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="hsl(var(--foreground))">
                {t('중세 페르시아 · 아랍권', 'Medieval Persia', '中世ペルシャ')}
              </text>
              <text x="112" y="77" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
                {t('아락(Arak) 증류기 기술', 'Arak pot-still tech', 'アラック蒸留技術')}
              </text>

              <path d="M 204 64 C 220 64, 224 64, 240 64" fill="none" stroke="var(--accent-warm)" strokeWidth="2" markerEnd="url(#sh-arr-warm)" />

              <rect x="244" y="40" width="166" height="48" rx="8" fill="var(--node-bg)" stroke="var(--accent-warm)" strokeWidth="1" />
              <text x="327" y="61" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="hsl(var(--foreground))">
                {t('몽골 제국 (원나라)', 'Mongol Empire (Yuan)', 'モンゴル帝国（元）')}
              </text>
              <text x="327" y="77" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
                {t('13세기 동아시아 전파', '13th-century expansion', '13世紀に東アジアへ波及')}
              </text>

              <path d="M 412 64 C 428 64, 432 64, 448 64" fill="none" stroke="var(--accent-warm)" strokeWidth="2" markerEnd="url(#sh-arr-warm)" />

              <rect x="452" y="40" width="206" height="48" rx="8" fill="var(--node-bg)" stroke="var(--accent-warm)" strokeWidth="1.3" />
              <text x="555" y="61" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="hsl(var(--foreground))">
                {t('고려 (개성 · 안동 · 제주)', 'Goryeo (Gaeseong · Andong)', '高麗（開城・安東）')}
              </text>
              <text x="555" y="77" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
                {t('원 주둔지 중심 → 안동소주', 'Garrison hubs → Andong Soju', '駐屯地から安東焼酎へ')}
              </text>
            </g>

            {/* Southern Maritime Route: Siam -> Ryukyu -> Kyushu */}
            <g opacity={japanActive ? 1 : 0.28}>
              <rect x="8" y="112" width="664" height="94" rx="12" fill="var(--wash)" stroke="var(--ink)" strokeWidth="1.4" />
              <text x="22" y="132" fontSize="11" fontWeight="750" fill="var(--ink-strong)">
                {t('해양 남방 경로 · 일본 (아와모리 · 본격소주 4대 GI)', 'Maritime Southern Route · Japan (Awamori & 4 GI Regions)', '海洋南方ルート・日本（泡盛・本格焼酎4大GI）')}
              </text>

              <rect x="22" y="142" width="180" height="50" rx="8" fill="var(--node-bg)" stroke="var(--ink)" strokeWidth="1" />
              <text x="112" y="163" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="hsl(var(--foreground))">
                {t('동남아 샴 왕국 (태국)', 'Kingdom of Siam', '東南アジア・シャム王国')}
              </text>
              <text x="112" y="179" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
                {t('라오카오 · 인디카 쌀 증류', 'Lao Khao · Indica rice', 'ラオカオ・インディカ米')}
              </text>

              <path d="M 204 167 C 220 167, 224 167, 240 167" fill="none" stroke="var(--ink)" strokeWidth="2" markerEnd="url(#sh-arr-ink)" />

              <rect x="244" y="142" width="174" height="50" rx="8" fill="var(--node-bg)" stroke="var(--ink)" strokeWidth="1.2" />
              <text x="331" y="163" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
                {t('류큐 왕국 (오키나와)', 'Ryukyu Kingdom', '琉球王国（沖縄）')}
              </text>
              <text x="331" y="179" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
                {t('泡盛(あわもり) · 흑누룩균 · GI 琉球', 'Awamori · Black Koji · GI Ryukyu', '泡盛・黒麹菌・GI琉球')}
              </text>

              <path d="M 420 167 C 436 167, 440 167, 456 167" fill="none" stroke="var(--ink)" strokeWidth="2" markerEnd="url(#sh-arr-ink)" />

              <rect x="460" y="142" width="198" height="50" rx="8" fill="var(--node-bg)" stroke="var(--ink)" strokeWidth="1.4" />
              <text x="559" y="163" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
                {t('규슈 본토 (본격소주)', 'Kyushu Mainland', '九州本土（本格焼酎）')}
              </text>
              <text x="559" y="179" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
                {t('GI 薩摩(고구마) · 球磨(쌀) · 壱岐(보리)', 'GI Satsuma · Kuma · Iki', 'GI 薩摩・球磨・壱岐')}
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Part B: Mizuwari vs Oyuwari Convection Flow SVG */}
      <div style={{ display: 'grid', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <strong style={{ fontSize: '13.5px' }}>
            <Ruby kanji="水割り" reading="みずわり" />
            {' vs '}
            <Ruby kanji="お湯割り" reading="おゆわり" />
            {' · '}
            {t('잔 내부 대류 원리', 'In-Glass Convection Dynamics', 'グラス内の対流原理')}
          </strong>
          <Options
            name={t('소주 음용법', 'Shochu serving method', '焼酎の割り方')}
            items={[
              t('미즈와리 (水割り)', 'Mizuwari (Cold)', '水割り'),
              t('오유와리 (お湯割り)', 'Oyuwari (Hot)', 'お湯割り'),
            ]}
            value={serve}
            change={setServe}
          />
        </div>

        <div className="dl-grid-2" style={{ alignItems: 'center' }}>
          <div className="dl-stage" style={{ padding: '10px' }}>
            <svg
              viewBox="0 0 280 210"
              role="img"
              aria-label={serve === 0
                ? t('미즈와리 잔 내부: 소주 먼저, 찬물 나중에 부어 비중 차이로 섞이는 대류 흐름', 'Mizuwari glass showing shochu poured first over ice followed by cold water sinking through lighter alcohol', '水割りグラス：焼酎を先に注ぎ、後から冷水を注いで比重差で混ざる流れ')
                : t('오유와리 잔 내부: 뜨거운 물 먼저, 소주 나중에 부어 열대류로 섞이는 흐름', 'Oyuwari glass showing hot water poured first followed by cooler shochu sinking to drive thermal convection', 'お湯割りグラス：お湯を先に注ぎ、後から焼酎を注いで熱対流で混ざる流れ')}
            >
              <defs>
                <linearGradient id="mizu-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-cool)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--ink)" stopOpacity="0.16" />
                </linearGradient>
                <linearGradient id="oyu-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-warm)" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="var(--accent-warm)" stopOpacity="0.12" />
                </linearGradient>
                <marker id="conv-cool" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--accent-cool)" />
                </marker>
                <marker id="conv-warm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--accent-warm)" />
                </marker>
              </defs>

              {/* Pouring stream at top */}
              <path
                d="M 140 8 L 140 52"
                stroke={serve === 0 ? 'var(--accent-cool)' : 'var(--ink)'}
                strokeWidth="3"
                strokeDasharray="5 3"
                markerEnd={serve === 0 ? 'url(#conv-cool)' : 'url(#conv-cool)'}
              />
              <text x="140" y="24" dx="12" fontSize="10" fontWeight="700" fill={serve === 0 ? 'var(--accent-cool)' : 'var(--ink-strong)'}>
                {serve === 0
                  ? t('② 찬물 나중에', '2. Cold water 2nd', '② 冷水を後から')
                  : t('② 상온 소주 나중에', '2. Shochu 2nd', '② 焼酎を後から')}
              </text>

              {/* Steam wisps for Oyuwari */}
              {serve === 1 && (
                <g opacity="0.72" fill="none" stroke="var(--accent-warm)" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M 96 42 Q 90 30 98 18" />
                  <path d="M 116 38 Q 111 26 118 14" />
                  <path d="M 184 42 Q 178 30 186 18" />
                </g>
              )}

              {/* Tumbler Glass */}
              <path
                d="M 78 52 L 90 182 Q 91 190 100 190 L 180 190 Q 189 190 190 182 L 202 52 Z"
                fill={serve === 0 ? 'url(#mizu-fill)' : 'url(#oyu-fill)'}
                stroke="hsl(var(--foreground))"
                strokeOpacity="0.45"
                strokeWidth="2"
              />
              {/* Liquid surface ellipse */}
              <ellipse
                cx="140"
                cy="66"
                rx="58"
                ry="7"
                fill={serve === 0 ? 'var(--accent-cool)' : 'var(--accent-warm)'}
                opacity="0.22"
              />

              {/* Ice cubes for Mizuwari */}
              {serve === 0 && (
                <g opacity="0.75">
                  <rect x="98" y="72" width="24" height="22" rx="4" transform="rotate(-10 110 83)" fill="var(--node-bg)" stroke="var(--accent-cool)" strokeWidth="1.2" />
                  <rect x="148" y="76" width="24" height="22" rx="4" transform="rotate(12 160 87)" fill="var(--node-bg)" stroke="var(--accent-cool)" strokeWidth="1.2" />
                  <rect x="122" y="100" width="22" height="20" rx="4" transform="rotate(-5 133 110)" fill="var(--node-bg)" stroke="var(--accent-cool)" strokeWidth="1.1" />
                </g>
              )}

              {/* Convection loops */}
              {serve === 0
                ? (
                    <g fill="none" strokeWidth="2.2" strokeLinecap="round">
                      {/* Denser cold water sinking down center */}
                      <path d="M 140 74 C 142 110, 144 135, 138 166" stroke="var(--accent-cool)" markerEnd="url(#conv-cool)" />
                      {/* Lighter alcohol rising along walls */}
                      <path d="M 118 168 C 102 152, 99 124, 108 102" stroke="var(--ink)" strokeDasharray="4 3" markerEnd="url(#conv-cool)" />
                      <path d="M 162 168 C 178 152, 181 124, 172 102" stroke="var(--ink)" strokeDasharray="4 3" markerEnd="url(#conv-cool)" />
                    </g>
                  )
                : (
                    <g fill="none" strokeWidth="2.2" strokeLinecap="round">
                      {/* Cooler denser shochu sinking down center */}
                      <path d="M 140 74 C 140 112, 140 140, 140 172" stroke="var(--accent-cool)" markerEnd="url(#conv-cool)" />
                      {/* Warm 60-70°C water rising in twin convection rolls */}
                      <path d="M 124 174 C 98 162, 96 112, 118 82" stroke="var(--accent-warm)" markerEnd="url(#conv-warm)" />
                      <path d="M 156 174 C 182 162, 184 112, 162 82" stroke="var(--accent-warm)" markerEnd="url(#conv-warm)" />
                    </g>
                  )}

              {/* Bottom label */}
              <text x="140" y="204" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="hsl(var(--muted-foreground))">
                {serve === 0
                  ? t('① 얼음 + 소주 먼저 → 비중 차 자연 혼합', '1. Ice + Shochu first → density-driven mix', '① 氷＋焼酎を先に → 比重差で自然に混和')
                  : t('① 60–70℃ 온수 먼저 → 열대류로 자가 교반', '1. 60–70°C water first → self-stirring convection', '① 60–70℃のお湯を先に → 熱対流で均一に混和')}
              </text>
            </svg>
          </div>

          <Result
            main={serve === 0
              ? (
                  <>
                    <Ruby kanji="水割り" reading="みずわり" />
                    {' · '}
                    {t('소주 먼저, 찬물 나중에', 'Shochu First, Cold Water Second', '焼酎が先、冷水があと')}
                  </>
                )
              : (
                  <>
                    <Ruby kanji="お湯割り" reading="おゆわり" />
                    {' · '}
                    {t('온수 먼저, 소주 나중에', 'Hot Water First, Shochu Second', 'お湯が先、焼酎があと')}
                  </>
                )}
          >
            {serve === 0
              ? (
                  <p>
                    {t(
                      '얼음을 채운 잔에 소주를 먼저 붓고 찬물을 나중에 따른다. 물의 비중(1.00)이 에탄올(0.79)보다 무거워 찬물이 아래로 가라앉으며 가볍게 섞이고, 부드럽고 청량한 식중 스타일이 완성된다.',
                      'Pour shochu over ice first, then cold water. Because water (density 1.00) is heavier than ethanol (0.79), cold water sinks through the spirit for a crisp, clean blend.',
                      '氷を満たしたグラスに焼酎を先に注ぎ、後から冷水を注ぐ。水はアルコールより比重が大きいため下へ沈みながら自然に馴染み、軽快な食中スタイルになる。',
                    )}
                  </p>
                )
              : (
                  <p>
                    {t(
                      '약 60~70℃의 뜨거운 물을 먼저 붓고 상온의 소주를 나중에 따른다. 차갑고 밀도가 높은 소주가 바닥으로 내려가고 따뜻한 물이 위로 오르는 자연 열대류가 일어나, 젓지 않아도 고르게 섞이며 고구마·보리·쌀의 향이 활짝 열린다.',
                      'Pour 60–70°C hot water first, then room-temperature shochu. Cooler, denser shochu sinks while warm water rises, creating a natural thermal convection loop that blends smoothly without stirring and lifts rich aromatics.',
                      '60〜70℃のお湯を先に注ぎ、後から常温の焼酎を注ぐ。冷たく密度の高い焼酎が沈み、温かい湯が上昇する熱対流が起きるため、混ぜなくても均一に馴染み原料の香りが大きく開く。',
                    )}
                  </p>
                )}
          </Result>
        </div>
      </div>
    </>
  );
}
