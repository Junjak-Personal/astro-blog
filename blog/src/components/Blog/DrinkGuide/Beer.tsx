import type { Locale } from '../../../i18n/types';
import type { GlassStyle } from './BeerDiagrams';
import { useState } from 'react';
import {
  BeerGlassSvg,
  HopTimingCurveSvg,
  HydrometerSvg,
  MashingCurveSvg,
  WaterBuGuSvg,
} from './BeerDiagrams';
import { Frame, Meter, Options, Range, Result } from './Frame';
import { apparentAttenuation, beerAbv, buGuRatio, tinsethUtilization } from './model';
import { translator } from './translate';

function betaActivity(temp: number) {
  if (temp >= 74)
    return 0;
  const peak = 62.5;
  const spread = temp < peak ? 4.4 : 4.2;
  const raw = Math.exp(-0.5 * ((temp - peak) / spread) ** 2);
  const denature = temp > 68 ? Math.max(0, 1 - (temp - 68) / 6) : 1;
  return Math.round(raw * denature * 100);
}

function alphaActivity(temp: number) {
  if (temp >= 76)
    return 4;
  const peak = 70;
  const spread = temp < peak ? 5.8 : 3.0;
  const raw = Math.exp(-0.5 * ((temp - peak) / spread) ** 2);
  return Math.round(raw * 100);
}

function expectedAttenuationFromTemp(temp: number) {
  if (temp >= 74)
    return 62;
  const clamped = Math.max(58, Math.min(73, temp));
  return Math.round(85 - ((clamped - 58) / 15) * 21);
}

function aromaRetentionFromTimeline(pos: number) {
  if (pos <= 60) {
    const boilMin = 60 - pos;
    return Math.round(6 + 70 * Math.exp(-0.055 * boilMin));
  }
  if (pos <= 80) {
    const t = (pos - 60) / 20;
    return Math.round(76 + 11 * t);
  }
  const t = (pos - 80) / 20;
  return Math.round(87 + 10 * t);
}

function utilizationFromTimeline(pos: number, og = 1.060) {
  if (pos <= 60) {
    const boilMin = 60 - pos;
    return tinsethUtilization(boilMin, og) * 100;
  }
  if (pos <= 80) {
    const t = (pos - 60) / 20;
    return 4.5 - 2.5 * t;
  }
  return 0.2;
}

function MashingLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [temp, setTemp] = useState(65);
  const [maltIdx, setMaltIdx] = useState(1);

  const beta = betaActivity(temp);
  const alpha = alphaActivity(temp);
  const aa = expectedAttenuationFromTemp(temp);
  const totalAct = Math.max(1, beta + alpha);
  const fermentableShare = temp >= 74 ? 32 : Math.round((beta / totalAct) * 100);
  const dextrinShare = temp >= 74 ? 68 : 100 - fermentableShare;

  const zoneSummary = temp < 60
    ? [
        t('저온 단백질·전분 예비 구간', 'Sub-optimal Low Rest', '低温予備ゾーン'),
        t('전분 호화가 불완전해 본격적인 당화가 느리게 진행된다. 60℃ 이상에서 β-아밀라아제가 본격 활성화된다.', 'Starch gelatinization is incomplete below 60°C; full beta-amylase conversion accelerates above 60°C.', '60℃未満ではでんぷんの糊化が不十分で糖化が遅い。60℃以上でβ-アミラーゼが本格的に働く。'),
      ]
    : temp <= 65
      ? [
          t('β-아밀라아제 우세 · 드라이하고 날렵한 바디', 'Beta-Amylase Dominant · Crisp & Dry', 'β-アミラーゼ優位・ドライで軽快'),
          t('발효성 맥아당 비율이 높아 최종 비중이 낮게 떨어진다. 필스너, 헬레스, 웨스트 코스트 IPA에 적합하다.', 'High fermentable maltose ratio drives strong attenuation. Ideal for Pilsner, Helles, and West Coast IPA.', '発酵性の麦芽糖比率が高く最終比重が下がりやすい。ピルスナーやウエストコーストIPAに適する。'),
        ]
      : temp <= 67
        ? [
            t('균형 당화 구간 · 표준 에일·라거', 'Balanced Conversion · Versatile Body', 'バランス糖化域・標準的なボディ'),
            t('두 효소가 고르게 작동해 적당한 발효도와 부드러운 몰트 골격을 동시에 확보한다. 페일 에일과 비터의 표준 온도대다.', 'Both enzymes overlap cleanly for moderate attenuation and malt support. Standard window for Pale Ale and Bitter.', '両酵素が均衡して働き、適度な発酵度と麦芽骨格を両立する。ペールエールの基準温度帯。'),
          ]
        : temp <= 72
          ? [
              t('α-아밀라아제 우세 · 묵직하고 둥근 바디', 'Alpha-Amylase Dominant · Full & Malty', 'α-アミラーゼ優位・厚みのあるボディ'),
              t('비발효성 한계 덱스트린이 많이 남아 입안을 채우는 잔당감과 질감이 형성된다. 스타우트, 복, 스코티시 에일에 쓰인다.', 'Unfermentable limit dextrins boost residual fullness and mouthfeel. Suited to Stout, Bock, and Scottish Ale.', '非発酵性デキストリンが多く残り、ふくよかな口当たりを作る。スタウトやボックに多用される。'),
            ]
          : [
              t('매시 아웃 구간 · 효소 실활과 점도 저하', 'Mash-Out Zone · Enzyme Denaturation', 'マッシュアウト域・酵素停止と粘度低下'),
              t('74℃ 이상에서 아밀라아제가 빠르게 변성되어 당 조성이 고정되며, 맥즙 점도가 낮아져 여과 효율이 높아진다.', 'Above 74°C enzymes rapidly denature to lock in the sugar profile while lowering wort viscosity for lautering.', '74℃以上でアミラーゼが失活して糖組成が固定され、麦汁粘度が下がりろ過効率が高まる。'),
            ];

  const malts = [
    {
      id: 'pilsner',
      short: t('필스너·페일', 'Pilsner / Pale', 'ピルスナー'),
      srmLabel: 'SRM 2–4',
      ebcLabel: 'EBC 4–8',
      colorTop: '#f6db76',
      colorBottom: '#e5b93a',
      foam: '#fffcf2',
      glass: 'pilsner' as GlassStyle,
      darkText: true,
      name: t('필스너 · 페일 베이스 맥아', 'Pilsner & Pale Base Malt', 'ピルスナー・ペールベース麦芽'),
      notes: t('갓 찧은 곡물, 크래커, 은은한 꿀 향. 전체 배합의 80~100%를 차지하는 효소 공급원이다.', 'Fresh grain, cracker, and light honey. Supplies enzymatic power as 80–100% of the grist.', '新鮮な穀物、クラッカー、淡い蜂蜜。配合の80〜100%を占める酵素供給源。'),
      styles: t('체코 필스너 · 뮌헨 헬레스 · 아메리칸 페일 에일', 'Czech Pilsner · Munich Helles · APA', 'チェコピルスナー・ヘレス・APA'),
    },
    {
      id: 'vienna',
      short: t('비엔나', 'Vienna', 'ヴィエナ'),
      srmLabel: 'SRM 6–9',
      ebcLabel: 'EBC 12–18',
      colorTop: '#e8ad3e',
      colorBottom: '#ca7e1e',
      foam: '#fdf4de',
      glass: 'pilsner' as GlassStyle,
      darkText: true,
      name: t('비엔나 맥아 (초기 메일라드)', 'Vienna Malt (Early Maillard)', 'ヴィエナ麦芽（初期メイラード）'),
      notes: t('고소한 토스트와 비스킷 뉘앙스. 단맛을 과하게 늘리지 않고 황금빛 구리 색감을 더한다.', 'Toasted crust and light biscuit without cloying sweetness, shifting colour toward warm gold-copper.', '香ばしいトーストとビスケット。甘みを過度に増やさず黄金〜銅色を添える。'),
      styles: t('비엔나 라거 · 메르첸 · 페스트비어', 'Vienna Lager · Märzen · Festbier', 'ヴィエナラガー・メルツェン'),
    },
    {
      id: 'munich',
      short: t('뮌헨', 'Munich', 'ミュンヘン'),
      srmLabel: 'SRM 10–15',
      ebcLabel: 'EBC 20–30',
      colorTop: '#d47c24',
      colorBottom: '#9f4a12',
      foam: '#f7e6c4',
      glass: 'tulip' as GlassStyle,
      darkText: false,
      name: t('뮌헨 맥아 (풍부한 멜라노이딘)', 'Munich Malt (Rich Melanoidin)', 'ミュンヘン麦芽（豊富なメラノイジン）'),
      notes: t('짙은 빵 껍질, 구운 견과류, 따뜻한 몰트 단향. 메일라드 반응이 깊어져 둥근 바디를 만든다.', 'Deep bread crust, toasted nuts, and rich melanoidin warmth that round out the palate.', '濃いパンの耳、ローストナッツ、温かな麦芽香。深いメイラード反応が丸みを生む。'),
      styles: t('뮌헨 둔켈 · 도펠복 · 알트비어', 'Munich Dunkel · Doppelbock · Altbier', 'デュンケル・ドッペルボック・アルト'),
    },
    {
      id: 'caramel',
      short: t('카라멜', 'Caramel', 'カラメル'),
      srmLabel: 'SRM 20–30',
      ebcLabel: 'EBC 40–60',
      colorTop: '#b04e18',
      colorBottom: '#6f270c',
      foam: '#ecd4b0',
      glass: 'pint' as GlassStyle,
      darkText: false,
      name: t('카라멜 · 크리스탈 맥아 (결정화 당)', 'Caramel & Crystal Malt', 'カラメル・クリスタル麦芽'),
      notes: t('낟알 내부에서 당화 후 고온 로스팅해 토피, 캐러멜, 건포도 향과 비발효성 단맛을 남긴다.', 'Stewed and crystallized inside the husk for toffee, caramel, raisin notes, and residual sweetness.', '穀粒内で糖化後に高温焙煎し、トフィーやレーズンの香りと残糖感を付与する。'),
      styles: t('잉글리시 비터 · 앰버 에일 · 벨기에 두벨', 'English Bitter · Amber Ale · Dubbel', 'イングリッシュビター・アンバー・デュベル'),
    },
    {
      id: 'chocolate',
      short: t('초콜릿', 'Chocolate', 'チョコレート'),
      srmLabel: 'SRM 32–38',
      ebcLabel: 'EBC 65–75',
      colorTop: '#5e2c18',
      colorBottom: '#2d140c',
      foam: '#d9bc96',
      glass: 'pint' as GlassStyle,
      darkText: false,
      name: t('초콜릿 맥아 (맥아 색도 350–450 SRM)', 'Chocolate Malt (350–450 SRM Grain)', 'チョコレート麦芽（原麦350–450 SRM）'),
      notes: t('전체 곡물의 5~10%만 투입해도 짙은 암갈색과 다크 초콜릿, 코코아, 부드러운 로스팅 향을 완성한다.', 'At just 5–10% of the grist, imparts deep brown hues with dark chocolate and smooth cocoa roast.', '配合5〜10%で深い暗褐色とダークチョコ、穏やかなココア焙煎香を形成する。'),
      styles: t('잉글리시 포터 · 브라운 에일 · 슈바르츠비어', 'English Porter · Brown Ale · Schwarzbier', 'ポーター・ブラウンエール・シュヴァルツ'),
    },
    {
      id: 'roasted',
      short: t('로스티드 발리', 'Roasted Barley', 'ロースト大麦'),
      srmLabel: 'SRM 40+',
      ebcLabel: 'EBC 80+',
      colorTop: '#311a14',
      colorBottom: '#140b09',
      foam: '#d7be9b',
      glass: 'pint' as GlassStyle,
      darkText: false,
      name: t('블랙 페턴트 · 로스티드 발리 (500–600 SRM)', 'Black Patent & Roasted Barley (500–600 SRM)', 'ブラックペテント・ロースト大麦（500–600 SRM）'),
      notes: t('비맥아 보리를 고온 로스팅해 칠흑 같은 색, 에스프레소 쌉쌀함, 드라이한 끝맛과 탄탄한 크림 거품을 만든다.', 'Unmalted barley roasted to ebony darkness for sharp espresso bite, dry finish, and tan foam.', '未発芽大麦の高温焙煎で漆黒の色調、エスプレッソの苦み、ドライな後味を生む。'),
      styles: t('아이리시 드라이 스타우트 · 임페리얼 스타우트', 'Irish Dry Stout · Imperial Stout', 'ドライスタウト・インペリアルスタウト'),
    },
  ];

  const activeMalt = malts[maltIdx];

  return (
    <>
      <Range
        name={t('당화 온도 제어', 'Mash Rest Temperature', '糖化温度の制御')}
        min={55}
        max={76}
        step={1}
        value={temp}
        display={`${temp}℃`}
        change={setTemp}
      />

      <div className="dl-stage">
        <MashingCurveSvg temp={temp} betaAt={betaActivity} alphaAt={alphaActivity} locale={locale} />
      </div>

      <div className="dl-stat-row">
        <div className="dl-stat">
          <span>{t('β-아밀라아제 활성', 'β-Amylase Activity', 'β-アミラーゼ活性')}</span>
          <strong style={{ color: 'var(--accent-cool)' }}>
            {beta}
            %
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('α-아밀라아제 활성', 'α-Amylase Activity', 'α-アミラーゼ活性')}</span>
          <strong style={{ color: 'var(--accent-warm)' }}>
            {alpha}
            %
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('예상 발효도 (AA)', 'Expected Attenuation', '推定発酵度 (AA)')}</span>
          <strong>
            {aa}
            %
          </strong>
        </div>
      </div>

      <div className="dl-meter-list">
        <Meter label={t('맥아당 · 드라이', 'Maltose · Dry', '麦芽糖・ドライ')} value={fermentableShare} color="var(--accent-cool)" />
        <Meter label={t('덱스트린 · 바디', 'Dextrin · Body', 'デキストリン')} value={dextrinShare} color="var(--accent-warm)" />
      </div>

      <Result main={zoneSummary[0]}>
        <p>{zoneSummary[1]}</p>
      </Result>

      {/* SRM Spectrum Explorer */}
      <div style={{ display: 'grid', gap: '8px', paddingTop: '4px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '13px', color: 'var(--ink-strong)' }}>
            {t('SRM 2 → 40+ 맥아 로스팅 색도 스펙트럼 (클릭해 탐색)', 'SRM 2 → 40+ Malt Roasting Spectrum (Click to inspect)', 'SRM 2 → 40+ 麦芽ロースト色度スペクトル（クリックで切替）')}
          </strong>
          <span className="dl-note">EBC ≈ 1.97 × SRM</span>
        </div>

        <div
          role="group"
          aria-label={t('맥아 로스팅 단계 선택', 'Select malt roasting stage', '麦芽ロースト段階の選択')}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(76px, 1fr))', gap: '6px' }}
        >
          {malts.map((m, idx) => {
            const active = idx === maltIdx;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMaltIdx(idx)}
                style={{
                  flexDirection: 'column',
                  gap: '2px',
                  padding: '8px 6px',
                  background: `linear-gradient(180deg, ${m.colorTop}, ${m.colorBottom})`,
                  color: m.darkText ? '#271708' : '#fdf6e8',
                  borderColor: active ? 'var(--ink-strong)' : 'rgba(0,0,0,0.18)',
                  boxShadow: active ? '0 0 0 2px var(--ink)' : 'none',
                  fontWeight: active ? 700 : 550,
                }}
              >
                <span style={{ fontSize: '11.5px', lineHeight: 1.2 }}>{m.short}</span>
                <span style={{ fontSize: '10px', opacity: 0.88 }}>{m.srmLabel}</span>
              </button>
            );
          })}
        </div>

        <Result
          main={activeMalt.name}
          art={(
            <BeerGlassSvg
              style={activeMalt.glass}
              colorTop={activeMalt.colorTop}
              colorBottom={activeMalt.colorBottom}
              foamColor={activeMalt.foam}
              nitro={activeMalt.id === 'roasted'}
              size="sm"
            />
          )}
        >
          <div className="dl-badge-row" style={{ marginBottom: '6px' }}>
            <span className="dl-badge" data-active="true">{activeMalt.srmLabel}</span>
            <span className="dl-badge">{activeMalt.ebcLabel}</span>
          </div>
          <p>{activeMalt.notes}</p>
          <p className="dl-note" style={{ marginTop: '4px' }}>
            {t('대표 스타일: ', 'Benchmark styles: ', '代表スタイル：')}
            {activeMalt.styles}
          </p>
        </Result>
      </div>
    </>
  );
}

function GravityLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [og, setOg] = useState(56);
  const [fg, setFg] = useState(12);

  const presets = [
    { label: t('드라이 스타우트', 'Dry Stout', 'ドライスタウト'), og: 42, fg: 10 },
    { label: t('필스너', 'Pilsner', 'ピルスナー'), og: 48, fg: 8 },
    { label: t('웨스트 코스트 IPA', 'West Coast IPA', 'WC IPA'), og: 64, fg: 11 },
    { label: t('벨기에 트리펠', 'Belgian Tripel', 'トリペル'), og: 84, fg: 10 },
    { label: t('임페리얼 스타우트', 'Imperial Stout', 'インペリアル'), og: 102, fg: 28 },
  ];

  const handleOgChange = (nextOg: number) => {
    setOg(nextOg);
    if (fg >= nextOg - 2)
      setFg(Math.max(4, nextOg - 4));
  };

  const handleFgChange = (nextFg: number) => {
    setFg(Math.min(nextFg, og - 2));
  };

  const ogVal = 1 + og / 1000;
  const fgVal = 1 + fg / 1000;
  const abv = beerAbv(ogVal, fgVal);
  const aa = apparentAttenuation(ogVal, fgVal);
  const plato = og / 4;

  const finishBadge = fg <= 10
    ? t('바삭 · 드라이 마감', 'Crisp & Bone-Dry', 'キレのあるドライ')
    : fg <= 15
      ? t('균형 잡힌 잔당감', 'Balanced Finish', '均衡した残糖感')
      : fg <= 22
        ? t('묵직 · 둥근 몰트 바디', 'Full & Malty Body', '厚みのあるボディ')
        : t('진득 · 디저트급 잔당', 'Rich & Dessert-Full', '濃密な残糖感');

  const strengthBadge = abv < 4.5
    ? t('세션 강도 (<4.5%)', 'Session (<4.5%)', 'セッション (<4.5%)')
    : abv < 6.5
      ? t('표준 강도 (4.5–6.4%)', 'Standard (4.5–6.4%)', '標準強度 (4.5–6.4%)')
      : abv < 8.5
        ? t('하이 ABV (6.5–8.4%)', 'Strong (6.5–8.4%)', 'ハイABV (6.5–8.4%)')
        : t('임페리얼 급 (8.5%+)', 'Imperial (8.5%+)', 'インペリアル級 (8.5%+)');

  const presetIdx = presets.findIndex((p) => p.og === og && p.fg === fg);

  return (
    <>
      <Options
        name={t('스타일 프리셋', 'Style presets', 'スタイルプリセット')}
        items={presets.map((p) => p.label)}
        value={presetIdx}
        change={(idx) => {
          setOg(presets[idx].og);
          setFg(presets[idx].fg);
        }}
      />

      <div className="dl-grid-2">
        <Range
          name={t('초기 비중 · OG', 'Original Gravity · OG', '初期比重 · OG')}
          min={30}
          max={110}
          value={og}
          display={ogVal.toFixed(3)}
          change={handleOgChange}
        />
        <Range
          name={t('최종 비중 · FG', 'Final Gravity · FG', '最終比重 · FG')}
          min={4}
          max={35}
          value={fg}
          display={fgVal.toFixed(3)}
          change={handleFgChange}
        />
      </div>

      <div className="dl-stage">
        <HydrometerSvg ogPoints={og} fgPoints={fg} abv={abv} aa={aa} locale={locale} />
      </div>

      <div className="dl-stat-row">
        <div className="dl-stat">
          <span>{t('예상 도수 (ABV)', 'Estimated ABV', '推定度数 (ABV)')}</span>
          <strong>
            {abv.toFixed(1)}
            %
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('겉보기 발효도 (AA)', 'Apparent Attenuation', '見かけの発酵度 (AA)')}</span>
          <strong style={{ color: 'var(--accent-cool)' }}>
            {aa.toFixed(1)}
            %
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('초기 당도 (°P)', 'Starting Extract (°P)', '初期エキス (°P)')}</span>
          <strong>
            {plato.toFixed(1)}
            °P
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('비중 강하 (ΔSG)', 'Gravity Drop (ΔSG)', '比重低下 (ΔSG)')}</span>
          <strong>
            −
            {((og - fg) / 1000).toFixed(3)}
          </strong>
        </div>
      </div>

      <div className="dl-badge-row">
        <span className="dl-badge" data-active="true">{strengthBadge}</span>
        <span className="dl-badge" data-active="true">{finishBadge}</span>
        <span className="dl-badge">
          (
          {ogVal.toFixed(3)}
          {' '}
          −
          {' '}
          {fgVal.toFixed(3)}
          ) × 131.25
        </span>
      </div>

      <p className="dl-note">
        {t(
          '당이 많이 녹은 OG 맥즙에서는 비중계가 높게 뜨고, 발효로 에탄올이 생성된 FG 맥주에서는 밀도가 낮아져 비중계가 깊게 가라앉는다.',
          'Dense sugary wort buoys the hydrometer high at OG; as yeast converts sugar into lighter ethanol, the hydrometer sinks deeper at FG.',
          '糖濃度の高いOG麦汁では比重計が高く浮き、発酵でエタノールが生じると液密度が下がりFGでは深く沈む。',
        )}
      </p>
    </>
  );
}

interface FlightBeer {
  name: string;
  bjcp: string;
  glass: GlassStyle;
  glassLabel: string;
  temp: string;
  spec: string;
  colorTop: string;
  colorBottom: string;
  foam: string;
  hazy?: boolean;
  nitro?: boolean;
  aroma: string;
  note: string;
  axes: [number, number, number, number]; // malt, hops, esterPhenol, body
}

function FlightLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [idx, setIdx] = useState(0);

  const pairs: readonly [FlightBeer, FlightBeer][] = [
    [
      {
        name: t('독일 바이젠', 'German Weissbier', 'ドイツ・ヴァイツェン'),
        bjcp: 'BJCP 10A',
        glass: 'weizen',
        glassLabel: t('바이젠 톨글라스', 'Weizen Tall Glass', 'ヴァイツェングラス'),
        temp: '6–8℃',
        spec: 'SRM 4 · 5.2% ABV · 12 IBU',
        colorTop: '#f3cb5f',
        colorBottom: '#df9d2d',
        foam: '#fffcf2',
        hazy: true,
        aroma: t('바나나 (초산이소아밀) · 정향 (4-VG)', 'Banana (isoamyl acetate) · Clove (4-VG)', 'バナナ（酢酸イソアミル）・クローブ（4-VG）'),
        note: t('발아 밀맥아 50% 이상과 전용 효모 대사가 만들어 내는 과일·향신료 향이 핵심이다.', 'Over 50% malted wheat with yeast-driven banana esters and phenolic clove spice.', '小麦麦芽50%以上と専用酵母の代謝が生む果実・スパイス香が主軸。'),
        axes: [58, 18, 92, 62],
      },
      {
        name: t('벨기에 비트비어', 'Belgian Witbier', 'ベルギー・ヴィットビール'),
        bjcp: 'BJCP 24A',
        glass: 'tulip',
        glassLabel: t('벨기에 튤립', 'Belgian Tulip', 'ベルギーチューリップ'),
        temp: '5–7℃',
        spec: 'SRM 3 · 4.9% ABV · 15 IBU',
        colorTop: '#f7e59c',
        colorBottom: '#e9c868',
        foam: '#ffffff',
        hazy: true,
        aroma: t('큐라소 오렌지 껍질 · 코리앤더 리날룰', 'Curaçao orange peel · Coriander linalool', 'キュラソー果皮・コリアンダー（リナロール）'),
        note: t('비맥아 생밀의 비단 같은 혼탁감 위로 실제 감귤 껍질과 향신료 씨앗의 상쾌한 향이 돋보인다.', 'Unmalted raw wheat adds silky haze topped with real citrus peel and spicy coriander.', '未発芽小麦の絹のような濁りに、乾燥柑橘果皮と香草種子の爽快感が重なる。'),
        axes: [45, 22, 76, 48],
      },
    ],
    [
      {
        name: t('체코 보헤미안 필스너', 'Czech Bohemian Pilsner', 'チェコ・ピルスナー'),
        bjcp: 'BJCP 3B',
        glass: 'pilsner',
        glassLabel: t('필스너 플루트', 'Pilsner Flute', 'ピルスナーフルート'),
        temp: '4–6℃',
        spec: 'SRM 4 · 4.4% ABV · 40 IBU',
        colorTop: '#f2ca46',
        colorBottom: '#d89b1e',
        foam: '#fffcf2',
        aroma: t('사츠 허브·향신료 · 디콕션 빵 껍질', 'Saaz herbal spice · Decoction bread crust', 'ザーツのハーブ・スパイス・パンの耳'),
        note: t('초연수와 디콕션 매싱이 만든 부드러운 맥아 바탕 위로 길고 우아한 사츠 홉의 쌉쌀함이 남는다.', 'Ultra-soft water and decoction malt cushion a long, rounded Saaz herbal bitterness.', '超軟水とデコクション麦芽の厚みの上で、ザーツの穏やかな苦みが長く続く。'),
        axes: [68, 76, 12, 46],
      },
      {
        name: t('뮌헨 헬레스', 'Munich Helles', 'ミュンヘン・ヘレス'),
        bjcp: 'BJCP 4A',
        glass: 'pilsner',
        glassLabel: t('라거 톨글라스', 'Lager Tall Glass', 'ラガーグラス'),
        temp: '4–6℃',
        spec: 'SRM 3 · 5.0% ABV · 18 IBU',
        colorTop: '#f6d864',
        colorBottom: '#e4b234',
        foam: '#fffdf7',
        aroma: t('갓 구운 흰 빵 · 은은한 꽃 홉', 'Fresh white bread · Delicate floral hops', '焼きたての白パン・穏やかな花香'),
        note: t('필스너와 색은 닮았지만 홉 쓴맛을 절제해 삼킨 뒤 5초 시점까지 고소한 맥아 단맛이 부드럽게 이어진다.', 'Similar pale gold colour, yet restrained hops let soft bready malt sweetness lead the finish.', '外観は似ているが苦みを抑え、飲み込んだ後も白パン様の麦芽甘みが滑らかに残る。'),
        axes: [82, 34, 10, 52],
      },
    ],
    [
      {
        name: t('독일 슈바르츠비어', 'German Schwarzbier', 'ドイツ・シュヴァルツ'),
        bjcp: 'BJCP 8B',
        glass: 'pilsner',
        glassLabel: t('라거 플루트', 'Lager Flute', 'ラガーフルート'),
        temp: '6–8℃',
        spec: 'SRM 26 · 4.8% ABV · 24 IBU',
        colorTop: '#4e271a',
        colorBottom: '#22110c',
        foam: '#e6d3b8',
        aroma: t('은은한 다크 초콜릿 · 깔끔한 라거 마감', 'Gentle dark chocolate · Clean lager finish', '穏やかなダークチョコ・軽快なラガー後味'),
        note: t('껍질 제거 흑맥아와 하면발효 덕분에 칠흑 같은 외관과 달리 탄맛과 떫은맛 없이 경쾌하게 떨어진다.', 'Dehusked dark malt and cold lagering keep a jet-black beer crisp without burnt astringency.', '殻を除いた濃色麦芽と下面発酵により、漆黒の外観に反して雑味なく軽快に切れる。'),
        axes: [74, 38, 12, 42],
      },
      {
        name: t('아이리시 드라이 스타우트', 'Irish Dry Stout', 'アイリッシュスタウト'),
        bjcp: 'BJCP 15B',
        glass: 'pint',
        glassLabel: t('스타우트 파인트', 'Stout Pint', 'スタウトパイント'),
        temp: '6–8℃',
        spec: 'SRM 40 · 4.2% ABV · 38 IBU',
        colorTop: '#2c1713',
        colorBottom: '#120a09',
        foam: '#e2cba5',
        nitro: true,
        aroma: t('로스티드 발리 에스프레소 · 질소 크림 거품', 'Roasted barley espresso · Nitro velvet foam', 'ロースト大麦のエスプレッソ・窒素の泡'),
        note: t('질소 75% 혼합 가스가 초미세 서징 거품을 만들고, 볶은 보리가 드라이한 커피 여운을 남긴다.', '75% nitrogen micro-bubbles build a creamy cap over dry, crisp roasted-barley espresso.', '窒素75%混合ガスが濃密な泡を作り、ロースト大麦の乾いたコーヒー感が締める。'),
        axes: [80, 56, 26, 54],
      },
    ],
    [
      {
        name: t('웨스트 코스트 IPA', 'West Coast IPA', 'ウエストコーストIPA'),
        bjcp: 'BJCP 21A',
        glass: 'ipa',
        glassLabel: t('IPA 전용 글라스', 'IPA Glass', 'IPA専用グラス'),
        temp: '7–9℃',
        spec: 'SRM 8 · 6.8% ABV · 65 IBU',
        colorTop: '#e3942a',
        colorBottom: '#b85c12',
        foam: '#fcf1d8',
        aroma: t('자몽 껍질 · 솔잎 송진 · 선명한 드라이함', 'Grapefruit pith · Pine resin · Crisp dryness', 'グレープフルーツ果皮・松脂・鋭いキレ'),
        note: t('투명한 호박색과 높은 황산염 수질, 낮은 FG가 어우러져 길고 명쾌한 홉 쓴맛을 전달한다.', 'Brilliant amber clarity, high-sulfate water, and low FG highlight sharp, lingering hop bitterness.', '澄んだ琥珀色と高硫酸水質、低いFGが鮮明で長いホップの苦みを引き立てる。'),
        axes: [44, 95, 22, 42],
      },
      {
        name: t('헤이지 · 뉴잉글랜드 IPA', 'Hazy / New England IPA', 'ヘイジー・NEIPA'),
        bjcp: 'BJCP 21C',
        glass: 'ipa',
        glassLabel: t('IPA · 튤립 글라스', 'IPA / Tulip Glass', 'IPA・チューリップ'),
        temp: '7–10℃',
        spec: 'SRM 5 · 6.6% ABV · 35 IBU',
        colorTop: '#f6c343',
        colorBottom: '#e0961f',
        foam: '#fff9e6',
        hazy: true,
        aroma: t('망고 · 패션프루트 · 3MH/3MHA 과즙감', 'Mango · Passionfruit · 3MH/3MHA juice', 'マンゴー・パッションフルーツ・果汁感'),
        note: t('귀리·밀과 염화물 우세 수질, 발효 중 드라이 호핑으로 쓴맛은 낮추고 열대과일 질감을 극대화한다.', 'Oats, wheat, chloride-rich water, and active dry-hopping maximize soft tropical aromatics.', 'オーツ麦・高塩化物水質・発酵中ドライホップで苦みを抑え熱帯果実感を最大化する。'),
        axes: [48, 86, 66, 76],
      },
    ],
  ];

  const axisLabels = [
    t('몰트', 'Malt', '麦芽'),
    t('홉', 'Hops', 'ホップ'),
    t('에스테르·페놀', 'Ester/Phenol', 'エステル等'),
    t('바디', 'Body', 'ボディ'),
  ] as const;

  const axisColors = ['var(--ink)', 'var(--accent-cool)', 'var(--accent-warm)', 'hsl(var(--muted-foreground))'] as const;

  return (
    <>
      <Options
        name={t('비교 스타일 카테고리', 'Style comparison category', '比較カテゴリ')}
        items={[t('밀맥주', 'Wheat', '小麦ビール'), t('라거', 'Lager', 'ラガー'), t('흑맥주', 'Dark Beer', '黒ビール'), 'IPA']}
        value={idx}
        change={setIdx}
      />

      <div className="dl-grid-2">
        {pairs[idx].map((beer) => (
          <div
            key={beer.name}
            style={{
              display: 'grid',
              gap: '10px',
              padding: '14px',
              borderRadius: '11px',
              border: '1px solid var(--wash-border)',
              background: 'var(--wash)',
              alignContent: 'start',
            }}
          >
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <BeerGlassSvg
                style={beer.glass}
                colorTop={beer.colorTop}
                colorBottom={beer.colorBottom}
                foamColor={beer.foam}
                hazy={beer.hazy}
                nitro={beer.nitro}
              />
              <div style={{ minWidth: 0, flex: 1, display: 'grid', gap: '5px' }}>
                <strong style={{ fontSize: '15.5px', lineHeight: 1.3, color: 'var(--ink-strong)' }}>{beer.name}</strong>
                <div className="dl-badge-row">
                  <span className="dl-badge" data-active="true">{beer.temp}</span>
                  <span className="dl-badge">{beer.glassLabel}</span>
                </div>
                <span className="dl-note">
                  {beer.bjcp}
                  {' · '}
                  {beer.spec}
                </span>
              </div>
            </div>

            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-strong)' }}>
              {beer.aroma}
            </div>
            <p>{beer.note}</p>

            <div className="dl-meter-list" style={{ marginTop: '2px' }}>
              {axisLabels.map((label, axIdx) => (
                <Meter key={label} label={label} value={beer.axes[axIdx]} color={axisColors[axIdx]} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="dl-note">
        {t(
          '같은 온도에서 두 잔을 나란히 시음하면 잔의 입구 형태와 거품 밀도, 삼킨 뒤 5초 시점의 몰트 대 홉 균형 차이가 또렷하게 드러난다.',
          'Tasting both glasses side by side at their target serving temperature highlights glassware aroma capture and the 5-second malt-versus-hop finish.',
          '適温で二杯を並べて比べると、グラス形状による香りの集約と、飲み込んで5秒後の麦芽対ホップの均衡差が明瞭に浮かび上がる。',
        )}
      </p>
    </>
  );
}

function HopsLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [pos, setPos] = useState(45); // 0 = 60m, 45 = 15m, 80 = whirlpool, 100 = dry hop
  const [waterIdx, setWaterIdx] = useState(0);

  const stagePresets = [
    { pos: 0, label: t('60분 초반 자비', '60m Early Boil', '60分 煮沸初期') },
    { pos: 45, label: t('15분 후반 자비', '15m Late Boil', '15分 煮沸終盤') },
    { pos: 80, label: t('0분 월풀 (78℃)', '0m Whirlpool (78°C)', '0分 ワールプール') },
    { pos: 100, label: t('드라이 호핑 (18℃)', 'Dry Hop (18°C)', 'ドライホップ') },
  ];

  const waters = [
    {
      name: t('버턴온트렌트', 'Burton-on-Trent', 'バートン'),
      ca: 280,
      so4: 720,
      cl: 55,
      hco3: 280,
      og: 1.064,
      ibu: 65,
      tag: t('극고황산염 · 날카로운 IPA', 'Extreme Sulfate · Crisp IPA', '極高硫酸・鋭いIPA'),
      desc: t('황산염이 염화물의 13배 이상 높아 홉의 쓴맛을 건조하고 명쾌하게 밀어 올린다. 잉글리시·웨스트 코스트 IPA의 역사적 원형이다.', 'Sulfate exceeds chloride by >13:1, sharpening dry hop bitterness. The historic blueprint for crisp English and West Coast IPA.', '硫酸イオンが塩化物の13倍超に達し、ホップの苦みを乾いた輪郭で際立たせる。IPAの歴史的原型。'),
    },
    {
      name: t('플젠 (체코)', 'Plzeň (Czechia)', 'プルゼニ'),
      ca: 7,
      so4: 5,
      cl: 5,
      hco3: 15,
      og: 1.048,
      ibu: 38,
      tag: t('초연수 · 보헤미안 필스너', 'Ultra-Soft · Czech Pilsner', '超軟水・ピルスナー'),
      desc: t('총 미네랄이 극도로 낮은 초연수여서 높은 IBU의 사츠 홉을 써도 거친 광물성 떫은맛 없이 부드럽게 마무리된다.', 'Ultra-low mineral load lets generous Saaz hop rates finish softly without harsh mineral astringency.', '総ミネラルが極めて少ない超軟水のため、ザーツホップを多用しても硬い渋みが出ない。'),
    },
    {
      name: t('뮌헨 (독일)', 'Munich (Germany)', 'ミュンヘン'),
      ca: 75,
      so4: 10,
      cl: 2,
      hco3: 200,
      og: 1.052,
      ibu: 20,
      tag: t('고중탄산염 · 둔켈·헬레스', 'High Bicarbonate · Dunkel', '高重炭酸・デュンケル'),
      desc: t('풍부한 중탄산염이 로스팅 맥아의 산성을 완충해 매시 pH 5.2~5.4를 지키며, 저황산염으로 부드러운 몰트 단맛을 살린다.', 'Elevated bicarbonate buffers acidic dark malts toward mash pH 5.2–5.4 while low sulfate keeps malt flavours plush.', '豊富な重炭酸イオンが濃色麦芽の酸性を緩衝してマッシュpH 5.2〜5.4を保ち、麦芽の甘みを引き出す。'),
    },
    {
      name: t('뉴잉글랜드 (NEIPA)', 'New England (NEIPA)', 'ニューイングランド'),
      ca: 125,
      so4: 85,
      cl: 175,
      hco3: 90,
      og: 1.066,
      ibu: 36,
      tag: t('고염화물 (1:2) · 헤이지 IPA', 'Chloride-Rich (1:2) · Hazy', '高塩化物 (1:2)・ヘイジー'),
      desc: t('염화물이 황산염의 약 2배로 설계되어 쓴맛의 각을 둥글게 깎고, 과즙 같은 벨벳 마우스필을 형성한다.', 'Roughly 1:2 sulfate-to-chloride ratio softens bitter edges and accentuates pillowy, juicy mouthfeel.', '塩化物イオンを硫酸の約2倍に設定し、苦みの角を丸めて果汁のような滑らかな口当たりを作る。'),
    },
  ];

  const activeWater = waters[waterIdx];
  const utilPct = utilizationFromTimeline(pos, activeWater.og);
  const aromaPct = aromaRetentionFromTimeline(pos);
  // Reference dose: 25 g of 10% AA hops into 20 L batch
  const doseIbu = (25 * 0.10 * (utilPct / 100) * 1000) / 20;

  const stageLabel = pos <= 15
    ? t(`끓임 ${60 - pos}분 · 100℃ (쓴맛 극대화)`, `Boil ${60 - pos} min · 100°C (Bittering)`, `煮沸 ${60 - pos}分・100℃（苦味最大化）`)
    : pos <= 60
      ? t(`끓임 ${60 - pos}분 · 100℃ (플레이버 균형)`, `Boil ${60 - pos} min · 100°C (Flavour)`, `煮沸 ${60 - pos}分・100℃（香味均衡）`)
      : pos <= 85
        ? t('월풀 · 75–80℃ (고비점 정유 추출)', 'Whirlpool · 75–80°C (Essential Oils)', 'ワールプール・75–80℃（精油抽出）')
        : t('발효 중·후 드라이 호핑 · 15–22℃', 'Dry Hopping · 15–22°C (Cold-Side)', '発酵中・後ドライホップ・15–22℃');

  const stageDetail = pos <= 15
    ? t(
        '장시간 100℃ 자비로 알파산이 수용성 이소알파산으로 최대 전환된다(틴세스 이용률 포화 구간). 휘발성 정유는 수증기와 함께 대부분 날아간다.',
        'Extended 100°C boiling maximizes alpha-acid isomerization into bitter iso-alpha acids while driving off volatile essential oils.',
        '長時間の100℃煮沸でα酸が水溶性イソα酸へ最大転換される一方、揮発性精油は大半が蒸散する。',
      )
    : pos <= 60
      ? t(
          '알파산 이용률은 초반의 절반 이하로 낮아지는 대신 미르센·리날룰 같은 감귤·꽃 향 성분이 맥즙에 남아 입체적인 홉 플레이버를 만든다.',
          'Utilization drops below half of early-boil levels while preserving citrus and floral oils for layered mid-palate hop flavour.',
          'α酸利用率は初期の半分以下に抑えられ、柑橘や花の芳香成分が残り立体的なホップ風味を作る。',
        )
      : pos <= 85
        ? t(
            '불을 끄고 75~80℃로 낮춰 홉을 우리면 추가 이성질화를 크게 줄이면서 고비점 정유를 부드럽게 뽑아낸다. 체감 쓴맛이 낮은 헤이지 IPA의 핵심 공정이다.',
            'Steeping at 75–80°C sharply curtails new bitterness while cleanly extracting lush aromatics—central to modern Hazy IPA design.',
            '75〜80℃へ下げて浸漬することで追加の異性化を抑えつつ高沸点精油を穏やかに抽出する。ヘイジーIPAの要となる工程。',
          )
        : t(
            '열 없이 신선한 홉 향을 추출하며, 활발한 발효 중 투입 시 효모가 티올 전구체를 3MH·3MHA 열대과일 향으로 바이오트랜스포메이션한다. 과다 투입 시 홉 크리프(재발효)와 홉 번(목 긁는 떫은맛)에 주의해야 한다.',
            'Cold extraction maximizes fresh aroma; active-fermentation additions drive yeast biotransformation into tropical 3MH/3MHA thiols. Excess dosing risks hop creep and harsh polyphenol hop burn.',
            '非加熱で鮮烈な香りを引き出し、活性発酵中の投入では酵母がチオール前駆体を3MH・3MHAへ生体変換する。過剰投入によるホップクリープとホップバーンに注意が必要。',
          );

  const stagePresetIdx = stagePresets.findIndex((p) => Math.abs(p.pos - pos) <= 2);
  const currentBuGu = buGuRatio(activeWater.ibu, activeWater.og);
  const ionRatioText = activeWater.cl > 0 ? `${(activeWater.so4 / activeWater.cl).toFixed(1)} : 1` : '—';

  return (
    <>
      <Options
        name={t('홉 투입 단계 프리셋', 'Hop addition stage presets', 'ホップ投入段階')}
        items={stagePresets.map((p) => p.label)}
        value={stagePresetIdx}
        change={(i) => setPos(stagePresets[i].pos)}
      />

      <Range
        name={t('홉 투입 타임라인 (초반 자비 → 드라이 호핑)', 'Hop Addition Timeline (Early Boil → Dry Hop)', '投入タイムライン（煮沸初期→ドライホップ）')}
        min={0}
        max={100}
        step={1}
        value={pos}
        display={stageLabel}
        change={setPos}
      />

      <div className="dl-stage">
        <HopTimingCurveSvg
          pos={pos}
          utilAt={(p) => utilizationFromTimeline(p, activeWater.og)}
          aromaAt={aromaRetentionFromTimeline}
          locale={locale}
        />
      </div>

      <div className="dl-stat-row">
        <div className="dl-stat">
          <span>{t('틴세스 이용률 (U)', 'Tinseth Utilization', 'ティンセス利用率')}</span>
          <strong style={{ color: 'var(--accent-warm)' }}>
            {utilPct.toFixed(1)}
            %
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('기준 투입 IBU 기여', 'Ref. IBU (25g/20L)', '基準IBU寄与')}</span>
          <strong style={{ color: 'var(--accent-warm)' }}>
            +
            {doseIbu.toFixed(1)}
            {' '}
            IBU
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('아로마 잔존율', 'Aroma Retention', 'アロマ残存率')}</span>
          <strong style={{ color: 'var(--accent-cool)' }}>
            {aromaPct}
            %
          </strong>
        </div>
      </div>

      <Result main={stageLabel}>
        <p>{stageDetail}</p>
      </Result>

      {/* Water Ion Profile & BU:GU Simulator */}
      <div style={{ display: 'grid', gap: '10px', paddingTop: '6px', borderTop: '1px solid hsl(var(--border))' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '6px' }}>
          <strong style={{ fontSize: '13.5px', color: 'var(--ink-strong)' }}>
            {t('양조수 이온 프로파일 (SO₄²⁻ : Cl⁻) & BU:GU 균형', 'Brewing Water Ions (SO₄²⁻ : Cl⁻) & BU:GU Balance', '醸造水イオン比（SO₄²⁻ : Cl⁻）とBU:GU均衡')}
          </strong>
          <span className="dl-badge" data-active="true">
            SO₄²⁻ : Cl⁻ =
            {' '}
            {ionRatioText}
          </span>
        </div>

        <Options
          name={t('수질 프로파일 프리셋', 'Water profile presets', '醸造水プロファイル')}
          items={waters.map((w) => w.name)}
          value={waterIdx}
          change={setWaterIdx}
        />

        <div className="dl-stage">
          <WaterBuGuSvg so4={activeWater.so4} cl={activeWater.cl} buGu={currentBuGu} locale={locale} />
        </div>

        <div className="dl-stat-row">
          <div className="dl-stat">
            <span>Ca²⁺</span>
            <strong>
              {activeWater.ca}
              {' '}
              ppm
            </strong>
          </div>
          <div className="dl-stat">
            <span>SO₄²⁻</span>
            <strong style={{ color: 'var(--accent-warm)' }}>
              {activeWater.so4}
              {' '}
              ppm
            </strong>
          </div>
          <div className="dl-stat">
            <span>Cl⁻</span>
            <strong style={{ color: 'var(--accent-cool)' }}>
              {activeWater.cl}
              {' '}
              ppm
            </strong>
          </div>
          <div className="dl-stat">
            <span>HCO₃⁻ (pH)</span>
            <strong>
              {activeWater.hco3}
              {' '}
              ppm
            </strong>
          </div>
        </div>

        <div className="dl-badge-row">
          <span className="dl-badge" data-active="true">{activeWater.tag}</span>
          <span className="dl-badge">
            OG
            {' '}
            {activeWater.og.toFixed(3)}
            {' · '}
            {activeWater.ibu}
            {' '}
            IBU → BU:GU
            {' '}
            {currentBuGu.toFixed(2)}
          </span>
        </div>

        <p className="dl-note">{activeWater.desc}</p>
      </div>
    </>
  );
}

export default function Beer({
  lab,
  locale = 'ko',
}: {
  locale?: Locale;
  lab: 'mashing' | 'flight' | 'hops' | 'gravity';
}) {
  const t = translator(locale);
  if (lab === 'mashing') {
    return (
      <Frame locale={locale} drink="beer" badge="DIAGRAM" title={t('당화 효소 온도 곡선 & SRM 맥아 색도', 'Mashing Enzyme Curve & Malt SRM Spectrum', '糖化酵素の温度曲線と麦芽SRM色度')}>
        <MashingLab locale={locale} />
      </Frame>
    );
  }
  if (lab === 'flight') {
    return (
      <Frame locale={locale} drink="beer" badge="LAB" title={t('스타일 4대 비교 · 전용 잔과 향미 축', 'Style Flight · Glassware & Flavour Axes', 'スタイル4種比較・専用グラスと香味軸')}>
        <FlightLab locale={locale} />
      </Frame>
    );
  }
  if (lab === 'hops') {
    return (
      <Frame locale={locale} drink="beer" badge="LAB" title={t('홉 투입 타이밍 곡선 & 수질 이온 균형', 'Hop Timing Curves & Brewing Water Balance', 'ホップ投入曲線と醸造水イオンバランス')}>
        <HopsLab locale={locale} />
      </Frame>
    );
  }
  return (
    <Frame locale={locale} drink="beer" badge="LAB" title={t('비중계 시뮬레이터 · OG / FG와 발효도', 'Hydrometer Lab · OG, FG & Attenuation', '比重計ラボ・OG／FGと発酵度')}>
      <GravityLab locale={locale} />
    </Frame>
  );
}
