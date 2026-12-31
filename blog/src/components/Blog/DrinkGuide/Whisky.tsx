import type { Locale } from '../../../i18n/types';
import type { CaskHistory, ClimateZone, CondenserType, LyneAngle, OakSpecies } from './WhiskyDiagrams';
import { useState } from 'react';
import { Frame, Meter, Options, Range, Result } from './Frame';
import { dilution, guaiacolSurfaceIndex, maltBlend, stillRefluxScore } from './model';
import { translator } from './translate';
import {
  AngelsShareClimateSvg,
  CaskBlendSvg,
  CutPointTimelineSvg,
  DilutionMolecularSvg,
  OakStaveCrossSectionSvg,
  PotStillSvg,
} from './WhiskyDiagrams';

const LYNE_ANGLES: readonly LyneAngle[] = ['up', 'flat', 'down'];
const CONDENSERS: readonly CondenserType[] = ['shell', 'worm'];
const PPM_PRESETS = [0, 20, 50] as const;
const OAK_SPECIES: readonly OakSpecies[] = ['american', 'european', 'mizunara'];
const CASK_HISTORIES: readonly CaskHistory[] = ['bourbon', 'oloroso', 'px', 'refill'];
const CLIMATE_ZONES: readonly ClimateZone[] = ['scotland', 'kentucky', 'taiwan'];

function StillLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [neckIdx, setNeckIdx] = useState(1); // 0: short, 1: tall
  const [lyneIdx, setLyneIdx] = useState(0); // 0: up, 1: flat, 2: down
  const [condIdx, setCondIdx] = useState(0); // 0: shell, 1: worm
  const [tailCut, setTailCut] = useState(62);
  const [ppmIdx, setPpmIdx] = useState(2); // 0: 0 ppm, 1: 20 ppm, 2: 50 ppm

  const tallNeck = neckIdx === 1;
  const lyneAngle = LYNE_ANGLES[lyneIdx];
  const condenser = CONDENSERS[condIdx];
  const maltPpm = PPM_PRESETS[ppmIdx];

  const reflux = stillRefluxScore(tallNeck, lyneAngle, condenser);
  const copperContact = Math.max(12, Math.min(98, (tallNeck ? 52 : 24) + (condenser === 'shell' ? 36 : 8) + (lyneAngle === 'up' ? 8 : 0)));
  const bodyWeight = Math.max(8, Math.min(96, 104 - reflux));

  const styleHeading = reflux >= 72
    ? t('화사하고 섬세한 경질 뉴메이크 (예: 글렌모렌지 스타일)', 'Light, floral, crisp new-make (e.g., Glenmorangie style)', '華やかで繊細な軽快酒質（例：グレンモーレンジィ型）')
    : reflux >= 42
      ? t('균형 잡힌 과실·맥아 중심 뉴메이크', 'Balanced orchard-fruit and malty new-make', '果実香と麦芽の均衡型ニューメイク')
      : t('오일리하고 묵직한 중후형 뉴메이크 (예: 라가불린·스프링뱅크 스타일)', 'Oily, dense, viscous new-make (e.g., Lagavulin / Springbank style)', 'オイリーで重厚・肉厚な酒質（例：ラガヴーリン／スプリングバンク型）');

  return (
    <>
      <div className="dl-grid-3">
        <div>
          <p style={{ marginBottom: '6px' }}>{t('증류기 목 높이', 'Still neck height', 'ネックの高さ')}</p>
          <Options
            name={t('증류기 목 높이', 'Still neck height', 'ネックの高さ')}
            items={[t('낮고 넓음', 'Short', '低く太い'), t('높고 가늚', 'Tall', '高く細い')]}
            value={neckIdx}
            change={setNeckIdx}
          />
        </div>
        <div>
          <p style={{ marginBottom: '6px' }}>{t('라인암 각도', 'Lyne arm angle', 'ラインアーム角度')}</p>
          <Options
            name={t('라인암 각도', 'Lyne arm angle', 'ラインアーム角度')}
            items={[t('상향', 'Up', '上向き'), t('수평', 'Flat', '水平'), t('하향', 'Down', '下向き')]}
            value={lyneIdx}
            change={setLyneIdx}
          />
        </div>
        <div>
          <p style={{ marginBottom: '6px' }}>{t('응축기 방식', 'Condenser type', '冷却器方式')}</p>
          <Options
            name={t('응축기 방식', 'Condenser type', '冷却器方式')}
            items={[t('쉘 앤 튜브', 'Shell & Tube', 'シェル＆チューブ'), t('웜텁', 'Worm Tub', 'ワームタブ')]}
            value={condIdx}
            change={setCondIdx}
          />
        </div>
      </div>

      <div className="dl-stage">
        <PotStillSvg locale={locale} tallNeck={tallNeck} lyneAngle={lyneAngle} condenser={condenser} reflux={reflux} />
      </div>

      <div className="dl-meter-list">
        <Meter label={t('환류율', 'Reflux', '還流率')} value={reflux} color="var(--ink)" />
        <Meter label={t('구리 접촉', 'Copper', '銅接触')} value={copperContact} color="var(--accent-warm)" />
        <Meter label={t('바디·유질감', 'Body', 'ボディ感')} value={bodyWeight} color="var(--accent-cool)" />
      </div>

      <Result main={styleHeading}>
        <p>
          {condenser === 'worm'
            ? t('웜텁 코일은 구리 접촉이 적어 미량의 황 뉘앙스와 묵직한 육질감이 살아남는다.', 'A worm tub limits copper contact, preserving viscous weight and a subtle savory edge.', 'ワームタブは銅接触が少なく、力強く肉厚な酒質が残りやすい。')
            : t('쉘 앤 튜브 다관 응축기가 황화합물(DMTS)을 적극 제거해 깔끔한 과실향을 강조한다.', 'Narrow copper tubes scrub volatile sulfur compounds for a cleaner fruit-forward spirit.', '細い銅管群が硫黄化合物を効率的に除去し、澄んだ果実香を引き出す。')}
        </p>
      </Result>

      <div className="dl-grid-2" style={{ alignItems: 'end' }}>
        <Range
          name={t('후류 컷 포인트 (낮출수록 늦게 끊음)', 'Feints cut point (lower = later cut)', '後留カット（低いほど遅く切る）')}
          min={56}
          max={66}
          step={1}
          value={tailCut}
          display={`${tailCut}% ABV`}
          change={setTailCut}
        />
        <div>
          <p style={{ marginBottom: '6px' }}>{t('건조 맥아 피트 농도', 'Kilned malt peat level', '乾燥麦芽のピート濃度')}</p>
          <Options
            name={t('건조 맥아 피트 농도', 'Kilned malt peat level', '乾燥麦芽のピート濃度')}
            items={[
              t('비피트 0 ppm', 'Unpeated 0', 'ノンピート 0'),
              t('오크니 20 ppm', 'Orkney 20', 'オークニー 20'),
              t('아일라 50 ppm', 'Islay 50', 'アイラ 50'),
            ]}
            value={ppmIdx}
            change={setPpmIdx}
          />
        </div>
      </div>

      <div className="dl-stage">
        <CutPointTimelineSvg locale={locale} tailCutAbv={tailCut} maltPpm={maltPpm} />
      </div>

      <p className="dl-note">
        {t(
          '페놀 화합물은 에탄올보다 끓는점이 높아 증류 후반에 집중 유출된다. 후류 컷을 56% 쪽으로 늦출수록 같은 맥아에서도 뉴메이크와 병입 원액의 페놀 잔존량이 크게 늘어난다.',
          'Phenols boil higher than ethanol and concentrate late in the spirit run. Pushing the feints cut down toward 56% captures far more smoke from the exact same malted barley.',
          'フェノール類はエタノールより沸点が高く再留の終盤に集中する。後留カットを56%側へ遅らせるほど、同じ麦芽でもニューメイクと瓶詰め時の残存ppmが大きく増える。',
        )}
      </p>
    </>
  );
}

function BlendLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [source, setSource] = useState(0); // 0: same distillery, 1: different
  const [spiritType, setSpiritType] = useState(0); // 0: malt + malt, 1: malt + grain
  const [percentB, setPercentB] = useState(65);
  const [bottling, setBottling] = useState(1); // 0: 40% CF, 1: 46% NCF, 2: 58.5% CS

  const sameDistillery = source === 0;
  const isGrainB = spiritType === 1;
  const maltOnlyResult = maltBlend(sameDistillery, percentB, locale);

  const categoryName = isGrainB
    ? (percentB === 0
        ? t('싱글 몰트', 'Single Malt', 'シングルモルト')
        : percentB === 100
          ? t('싱글 그레인', 'Single Grain', 'シングルグレーン')
          : t('블렌디드 스카치', 'Blended Scotch', 'ブレンデッドスコッチ'))
    : maltOnlyResult.name;

  const legalAge = percentB === 100 ? 18 : 12;
  const isSingleCask = percentB === 0 || percentB === 100;
  const isCaskStrength = bottling === 2;
  const isNcf = bottling >= 1;

  return (
    <>
      <div className="dl-grid-3">
        <div>
          <p style={{ marginBottom: '6px' }}>{t('두 통의 증류소 출처', 'Distillery origin', '二樽の蒸留所')}</p>
          <Options
            name={t('두 통의 증류소 출처', 'Distillery origin', '二樽の蒸留所')}
            items={[t('같은 증류소', 'Same distillery', '同じ蒸留所'), t('서로 다른 증류소', 'Different distilleries', '別の蒸留所')]}
            value={source}
            change={setSource}
          />
        </div>
        <div>
          <p style={{ marginBottom: '6px' }}>{t('원액 조합', 'Spirit composition', '原酒の構成')}</p>
          <Options
            name={t('원액 조합', 'Spirit composition', '原酒の構成')}
            items={[t('몰트 + 몰트', 'Malt + Malt', 'モルト＋モルト'), t('몰트 + 그레인', 'Malt + Grain', 'モルト＋グレーン')]}
            value={spiritType}
            change={setSpiritType}
          />
        </div>
        <div>
          <p style={{ marginBottom: '6px' }}>{t('병입 방식', 'Bottling style', '瓶詰め仕様')}</p>
          <Options
            name={t('병입 방식', 'Bottling style', '瓶詰め仕様')}
            items={[t('40% 냉각여과', '40% Chill-Filtered', '40% 冷却濾過'), t('46% NCF', '46% NCF', '46% NCF'), t('58.5% CS', '58.5% CS', '58.5% CS')]}
            value={bottling}
            change={setBottling}
          />
        </div>
      </div>

      <Range
        name={t('18년 원액(캐스크 B) 배합 비율', 'Share of 18-year Cask B', '18年原酒（樽B）の配合比率')}
        min={0}
        max={100}
        value={percentB}
        display={`${percentB}%`}
        change={setPercentB}
      />

      <div className="dl-stage">
        <CaskBlendSvg
          locale={locale}
          sameDistillery={sameDistillery}
          isGrainB={isGrainB}
          percentB={percentB}
          categoryName={categoryName}
          legalAge={legalAge}
        />
      </div>

      <div className="dl-badge-row">
        <span className="dl-badge" data-active={isSingleCask}>
          {t('Single Cask (단일 통)', 'Single Cask', 'シングルカスク')}
        </span>
        <span className="dl-badge" data-active={isCaskStrength}>
          {t('Cask Strength (무가수)', 'Cask Strength', 'カスクストレングス')}
        </span>
        <span className="dl-badge" data-active={isNcf}>
          {t('NCF (비냉각여과)', 'Non-Chill Filtered', 'ノンチルフィルタード')}
        </span>
      </div>

      <Result main={`${categoryName} · ${legalAge}${t('년', ' Years', '年')}`}>
        <p>
          {isSingleCask
            ? t('두 통 중 한 통만 단독으로 병입해 Single Cask 조건을 충족한다.', 'Only one cask enters the bottle, satisfying Single Cask labeling.', '二樽のうち一樽のみを瓶詰めしており、シングルカスクに該当する。')
            : isGrainB
              ? t('몰트와 그레인 원액을 함께 배합하면 같은 증류소 출신이라도 법정 분류는 블렌디드 스카치가 된다.', 'Combining malt and grain spirit produces Blended Scotch even if both originate from one site.', 'モルトとグレーンを配合すると、同一敷地由来でも法定分類はブレンデッドスコッチとなる。')
              : sameDistillery
                ? t('두 통을 섞었지만 단일 증류소의 몰트 원액뿐이므로 싱글 몰트가 유지된다.', 'Multiple casks from one malt distillery remain Single Malt under SWR 2009.', '二樽を混ぜても単一蒸留所のモルト原酒のみのためシングルモルトが維持される。')
                : t('서로 다른 두 증류소의 몰트 원액을 배합해 블렌디드 몰트로 전환된다.', 'Combining malts from two distilleries shifts the category to Blended Malt.', '異なる二蒸留所のモルトを配合したためブレンデッドモルトへ分類される。')}
          {percentB > 0 && percentB < 100
            ? t(' 12년 원액이 단 1%만 포함돼도 법정 숙성 연수는 12년으로 표기한다.', ' Even 1% of the 12-year spirit locks the age statement at 12 years.', ' 12年原酒が1%でも含まれれば法定年数表記は12年となる。')
            : ''}
        </p>
      </Result>
    </>
  );
}

function WoodLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [speciesIdx, setSpeciesIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(2); // 0..3 -> Char #1..#4
  const [historyIdx, setHistoryIdx] = useState(0);
  const [climateIdx, setClimateIdx] = useState(0);

  const species = OAK_SPECIES[speciesIdx];
  const charLevel = charIdx + 1;
  const history = CASK_HISTORIES[historyIdx];
  const climate = CLIMATE_ZONES[climateIdx];

  const refillFactor = history === 'refill' ? 0.52 : 1;

  const vanillin = Math.round(
    Math.min(
      98,
      ((species === 'american' ? 76 : species === 'mizunara' ? 56 : 38)
        + charLevel * 4
        + (history === 'bourbon' ? 16 : history === 'refill' ? -10 : -4))
      * refillFactor,
    ),
  );
  const tannin = Math.round(
    Math.min(
      98,
      ((species === 'european' ? 80 : species === 'mizunara' ? 58 : 34)
        + (history === 'oloroso' ? 14 : history === 'px' ? 8 : 0))
      * refillFactor,
    ),
  );
  const driedFruit = Math.round(
    Math.min(
      98,
      (history === 'px' ? 92 : history === 'oloroso' ? 80 : history === 'bourbon' ? 24 : 20)
      + (species === 'european' ? 8 : 0),
    ),
  );
  const spiceSmoke = Math.round(
    Math.min(
      98,
      ((species === 'mizunara' ? 74 : species === 'european' ? 62 : 42)
        + charLevel * 8
        + (history === 'oloroso' ? 8 : 0))
      * (history === 'refill' ? 0.65 : 1),
    ),
  );

  const summaryTitle = history === 'refill'
    ? t('원액 본연의 곡물·과실 중심 + 절제된 오크', 'Spirit-first cereal & fruit with restrained oak', '原酒本来の穀物・果実香＋穏やかな樽感')
    : species === 'american'
      ? t('바닐라·코코넛·꿀의 둥근 단향', 'Rounded vanilla, coconut & honey', 'バニラ・ココナッツ・蜂蜜の甘み')
      : species === 'european'
        ? t('단단한 탄닌·건과일·정향 스파이스', 'Firm tannin, dried fruit & clove spice', '引き締まったタンニン・ドライフルーツ・丁子')
        : t('백단향·인센스·동양적 스파이스와 코코넛', 'Sandalwood, temple incense & coconut', '白檀・線香・繊細なスパイスとココナッツ');

  return (
    <>
      <div className="dl-grid-3">
        <div>
          <p style={{ marginBottom: '6px' }}>{t('오크 수종', 'Oak species', 'オーク樹種')}</p>
          <Options
            name={t('오크 수종', 'Oak species', 'オーク樹種')}
            items={[
              t('아메리칸', 'American', 'アメリカン'),
              t('유러피언', 'European', 'ヨーロピアン'),
              t('미즈나라', 'Mizunara', 'ミズナラ'),
            ]}
            value={speciesIdx}
            change={setSpeciesIdx}
          />
        </div>
        <div>
          <p style={{ marginBottom: '6px' }}>{t('차링 강도', 'Char level', 'チャー強度')}</p>
          <Options
            name={t('차링 강도', 'Char level', 'チャー強度')}
            items={['#1', '#2', '#3', '#4']}
            value={charIdx}
            change={setCharIdx}
          />
        </div>
        <div>
          <p style={{ marginBottom: '6px' }}>{t('캐스크 이력', 'Cask history', '樽の使用歴')}</p>
          <Options
            name={t('캐스크 이력', 'Cask history', '樽の使用歴')}
            items={[
              t('버번', 'Bourbon', 'バーボン'),
              t('올로로소', 'Oloroso', 'オロロソ'),
              'PX',
              t('리필', 'Refill', 'リフィル'),
            ]}
            value={historyIdx}
            change={setHistoryIdx}
          />
        </div>
      </div>

      <div className="dl-stage">
        <OakStaveCrossSectionSvg locale={locale} species={species} charLevel={charLevel} history={history} />
      </div>

      <div className="dl-meter-list">
        <Meter label={t('바닐린·꿀', 'Vanillin', 'バニリン')} value={vanillin} color="var(--accent-warm)" />
        <Meter label={t('탄닌·골격', 'Tannin', 'タンニン')} value={tannin} color="var(--ink)" />
        <Meter label={t('건과일·당밀', 'Dried Fruit', 'ドライ果実')} value={driedFruit} color="#9a3412" />
        <Meter label={t('스파이스·숯', 'Spice/Char', 'スパイス')} value={spiceSmoke} color="var(--accent-cool)" />
      </div>

      <Result main={summaryTitle}>
        <p>
          {t(
            `Char #${charLevel} 숯층이 거친 황 성분을 여과하고, 바로 아래 레드 레이어에서 캐러멜과 스모키한 단맛이 용출된다.`,
            `Char #${charLevel} charcoal filters rough sulfur notes while the caramelized red layer beneath releases color and sweet toast.`,
            `Char #${charLevel} の炭化層が荒い硫黄分を吸着し、直下のレッドレイヤーからカラメル香と色調が溶け出す。`,
          )}
        </p>
      </Result>

      <div>
        <p style={{ marginBottom: '6px' }}>{t('숙성 창고 기후대별 엔젤스 셰어 비교', 'Warehouse climate & Angel\'s Share', '貯蔵庫の気候帯とエンジェルズシェア')}</p>
        <Options
          name={t('숙성 기후대', 'Maturation climate', '熟成気候帯')}
          items={[
            t('서늘·고습 (스코틀랜드)', 'Cool & Humid (Scotland)', '冷涼・高湿（スコットランド）'),
            t('고온·건조 (켄터키)', 'Hot & Dry (Kentucky)', '高温・乾燥（ケンタッキー）'),
            t('아열대 (대만·인도)', 'Subtropical (Taiwan/India)', '亜熱帯（台湾・インド）'),
          ]}
          value={climateIdx}
          change={setClimateIdx}
        />
      </div>

      <div className="dl-stage">
        <AngelsShareClimateSvg locale={locale} climate={climate} />
      </div>
    </>
  );
}

const WATER_PRESETS = [0, 1, 3, 5, 10] as const;

function WaterLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const startAbv = 64.1;
  const whiskyMl = 10;
  const [waterMl, setWaterMl] = useState(3);

  const currentAbv = dilution(startAbv, whiskyMl, waterMl);
  const surfaceIndex = guaiacolSurfaceIndex(currentAbv);
  const totalVol = whiskyMl + waterMl;
  const pureAlcohol = (startAbv * whiskyMl) / 100;

  const presetIndex = WATER_PRESETS.indexOf(waterMl as (typeof WATER_PRESETS)[number]);

  const guideHead = currentAbv >= 59
    ? t('캐스크 스트렝스 원액 구간 · 내부 포집 우세', 'Cask-strength zone · Bulk ethanol trapping', 'カスクストレングス帯・バルク保持優勢')
    : currentAbv >= 46
      ? t('전이 구간 · 알코올 자극 완화 및 향 분리 시작', 'Transition zone · Alcohol sting softens, layers separate', '遷移帯・刺激緩和と香味の分離開始')
      : currentAbv >= 27
        ? t('계면 활성 구간 · 구아이아콜 표면 휘발 극대화', 'Interface-active zone · Peak guaiacol volatilization', '界面活性帯・グアイアコール揮発の極大化')
        : t('저도수 과희석 구간 · 향미 밀도 약화', 'Over-diluted zone · Aromatic density thins out', '過希釈帯・香味密度の低下');

  const guideBody = currentAbv >= 59
    ? t(
        '에탄올 클러스터가 액체 내부에 구아이아콜을 붙잡고 있어 스모크가 알코올 열기 뒤에 숨는다. 첫 모금 기준선을 기록한 뒤 1~3 mL씩 천천히 가수해 비교한다.',
        'Bulk ethanol clusters trap guaiacol inside the liquid while ethanol heat dominates. Record your neat baseline before adding water in 1 mL steps.',
        '液中のエタノールクラスターがグアイアコールを保持し、熱感が煙を覆う。ストレートの基準をメモした後に1 mL刻みで加水すると違いが明瞭になる。',
      )
    : currentAbv >= 46
      ? t(
          '내부 클러스터가 느슨해지며 구아이아콜이 액면으로 올라오기 시작한다. 오크 바닐라, 셰리 건과일, 피트 스모크의 경계가 또렷하게 분리되는 구간이다.',
          'Bulk clusters loosen as guaiacol begins migrating upward. Oak vanilla, dried fruit, and peat smoke separate cleanly on the nose.',
          'クラスターが緩みグアイアコールが液面へ移動し始める。樽香、ドライフルーツ、ピート煙の輪郭が明瞭に分かれやすい帯域である。',
        )
      : currentAbv >= 27
        ? t(
            '친양쪽성 구아이아콜 분자가 액체-공기 계면에 집중되어 헤드스페이스로 가장 활발히 증발한다. 칼손과 프리드먼(2017)이 규명한 향 개화의 핵심 구간이다.',
            'Amphipathic guaiacol concentrates right at the liquid–air interface for maximum evaporation into the headspace, matching Karlsson & Friedman (2017).',
            '両親媒性のグアイアコールが気液界面へ高密度に集積し、ヘッドスペースへの揮発が最大化する。カールソン＆フリードマン（2017）が示した開花の核となる帯域である。',
          )
        : t(
            '수분 비중이 지나치게 높아져 소수성 에스테르의 균형과 오일리한 점도가 옅어진다. 시음 목적이라면 40~45% 구간에서 멈추는 편이 유리하다.',
            'Excess water thins mouthfeel and weakens hydrophobic ester balance. For analytical tasting, stopping near 40–45% preserves structure.',
            '水分過多となり疎水性エステルの均衡と粘性が薄れる。テイスティング目的なら40〜45%付近で止めるほうが骨格を保てる。',
          );

  return (
    <>
      <div className="dl-stat-row">
        <div className="dl-stat">
          <span>{t('예상 도수 (이상 근사)', 'Estimated ABV', '予想度数（近似）')}</span>
          <strong>
            {currentAbv.toFixed(1)}
            %
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('구아이아콜 계면 지수', 'Guaiacol Surface', 'グアイアコール界面')}</span>
          <strong>
            {surfaceIndex}
            {' / 100'}
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('혼합 부피 (수축 전)', 'Combined Volume', '混合体積（収縮前）')}</span>
          <strong>
            {totalVol.toFixed(1)}
            {' mL'}
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('순알코올 (불변)', 'Pure Ethanol', '純アルコール（不変）')}</span>
          <strong>
            {pureAlcohol.toFixed(2)}
            {' mL'}
          </strong>
        </div>
      </div>

      <Range
        name={t('64.1% CS 원액 10 mL에 더하는 물의 양', 'Water added to 10 mL of 64.1% CS whisky', '64.1% CS原酒10 mLに加える水量')}
        min={0}
        max={10}
        step={0.5}
        value={waterMl}
        display={`${waterMl.toFixed(1)} mL`}
        change={setWaterMl}
      />

      <Options
        name={t('단계별 가수 프리셋', 'Quick water presets', '加水プリセット')}
        items={WATER_PRESETS.map((v) => `${v} mL`)}
        value={presetIndex}
        change={(i) => setWaterMl(WATER_PRESETS[i])}
      />

      <div className="dl-stage">
        <DilutionMolecularSvg locale={locale} waterMl={waterMl} abv={currentAbv} surfaceIndex={surfaceIndex} />
      </div>

      <Result main={`${startAbv.toFixed(1)}% → ${currentAbv.toFixed(1)}% · ${guideHead}`}>
        <p>{guideBody}</p>
      </Result>
    </>
  );
}

export default function Whisky({ lab, locale = 'ko' }: { locale?: Locale; lab: 'still' | 'blend' | 'wood' | 'water' }) {
  const t = translator(locale);
  if (lab === 'still') {
    return (
      <Frame
        locale={locale}
        drink="whisky"
        badge="DIAGRAM"
        title={t('구리 단식 증류기 물리학과 컷 포인트', 'Pot Still Physics & Distillation Cut Points', '銅製単式蒸留器の物理とカットポイント')}
      >
        <StillLab locale={locale} />
      </Frame>
    );
  }
  if (lab === 'blend') {
    return (
      <Frame
        locale={locale}
        drink="whisky"
        badge="LAB"
        title={t('스카치 법정 5분류 · 캐스크 배합 시뮬레이터', 'Scotch Categories & Cask Blending Lab', 'スコッチ法定5分類・樽ブレンドシミュレーター')}
      >
        <BlendLab locale={locale} />
      </Frame>
    );
  }
  if (lab === 'wood') {
    return (
      <Frame
        locale={locale}
        drink="whisky"
        badge="LAB"
        title={t('오크 통판 단면 화학 · 엔젤스 셰어 시뮬레이터', 'Oak Stave Chemistry & Angel\'s Share Lab', 'オーク樽材の断面化学・エンジェルズシェア')}
      >
        <WoodLab locale={locale} />
      </Frame>
    );
  }
  return (
    <Frame
      locale={locale}
      drink="whisky"
      badge="LAB"
      title={t('구아이아콜 액면 계면 이동 · 가수 시뮬레이터', 'Guaiacol Interface Migration & Dilution Lab', 'グアイアコール界面移動・加水シミュレーター')}
    >
      <WaterLab locale={locale} />
    </Frame>
  );
}
