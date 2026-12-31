import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Locale } from '../../../i18n/types';
import { useRef, useState } from 'react';
import { Frame, Meter, Options, Range, Result, Ruby } from './Frame';
import { ginjoClasses, sakeDesignations } from './model';
import { FermentationDiagram, LineageDiagram, ShochuDiagram } from './NihonshuDiagrams';
import { translator } from './translate';

/* -------------------------------------------------------------------------- */
/* 1. Rice Polishing Geometry & 8 Special Designations Lab                    */
/* -------------------------------------------------------------------------- */

interface DesignationMeta {
  id: string;
  kanji: string;
  reading: string;
  limit: string;
}

const DESIGNATIONS: readonly DesignationMeta[] = [
  { id: 'junmai-daiginjo', kanji: '純米大吟醸', reading: 'じゅんまいだいぎんじょう', limit: '≤50%' },
  { id: 'daiginjo', kanji: '大吟醸', reading: 'だいぎんじょう', limit: '≤50%' },
  { id: 'junmai-ginjo', kanji: '純米吟醸', reading: 'じゅんまいぎんじょう', limit: '≤60%' },
  { id: 'ginjo', kanji: '吟醸', reading: 'ぎんじょう', limit: '≤60%' },
  { id: 'tokubetsu-junmai', kanji: '特別純米', reading: 'とくべつじゅんまい', limit: '≤60% / 特別' },
  { id: 'tokubetsu-honjozo', kanji: '特別本醸造', reading: 'とくべつほんじょうぞう', limit: '≤60% / 特別' },
  { id: 'junmai', kanji: '純米', reading: 'じゅんまい', limit: '—' },
  { id: 'honjozo', kanji: '本醸造', reading: 'ほんじょうぞう', limit: '≤70%' },
];

function estimateMillingHours(ratio: number, flat: boolean): number {
  const removed = 100 - ratio;
  // Non-linear milling time: removing outer 30% takes ~10h, reaching 50% ~48h, 20% ~148h
  const base = Math.round(0.022 * (removed ** 2.02) + 4);
  return flat ? Math.round(base * 1.16) : base;
}

function RiceLab({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [ratio, setRatio] = useState(50);
  const [added, setAdded] = useState(0); // 0 = Junmai (none), 1 = Brewer's alcohol added
  const [shape, setShape] = useState(0); // 0 = Spherical (球形精米), 1 = Flat (扁平精米)

  const flat = shape === 1;
  const matched = new Set(sakeDesignations(ratio, added === 1));
  const ginjoSummary = ginjoClasses(ratio, added === 1, locale);
  const hours = estimateMillingHours(ratio, flat);

  // Grain cross-section geometry (outer brown rice: rx=110, ry=62)
  const outerRx = 110;
  const outerRy = 62;
  const scale = Math.sqrt(ratio / 100);
  // Spherical polishing shaves tips disproportionately -> more round (lower aspect ratio)
  // Flat polishing follows the oblong contour evenly -> keeps natural elongation and removes side proteins better
  const milledRx = flat
    ? outerRx * (0.28 + 0.72 * scale)
    : outerRx * (0.14 + 0.86 * (scale ** 1.18));
  const milledRy = flat
    ? outerRy * (0.18 + 0.82 * (scale ** 1.12))
    : outerRy * (0.34 + 0.66 * (scale ** 0.88));

  // Shinpaku inner core
  const coreRx = Math.min(milledRx - 6, 44);
  const coreRy = Math.min(milledRy - 5, 22);

  // Qualitative protein removal efficiency (0..100%)
  const proteinRemoved = Math.min(
    99,
    Math.round((100 - ratio) * (flat ? 1.24 : 1.06) + (flat ? 9 : 0)),
  );

  const highestTitle = (() => {
    if (added === 0) {
      if (ratio <= 50) {
        return (
          <>
            <Ruby kanji="純米大吟醸" reading="じゅんまいだいぎんじょう" />
            {' · '}
            <Ruby kanji="純米吟醸" reading="じゅんまいぎんじょう" />
          </>
        );
      }
      if (ratio <= 60) {
        return (
          <>
            <Ruby kanji="純米吟醸" reading="じゅんまいぎんじょう" />
            {' · '}
            <Ruby kanji="特別純米" reading="とくべつじゅんまい" />
          </>
        );
      }
      return <Ruby kanji="純米" reading="じゅんまい" />;
    }
    if (ratio <= 50) {
      return (
        <>
          <Ruby kanji="大吟醸" reading="だいぎんじょう" />
          {' · '}
          <Ruby kanji="吟醸" reading="ぎんじょう" />
        </>
      );
    }
    if (ratio <= 60) {
      return (
        <>
          <Ruby kanji="吟醸" reading="ぎんじょう" />
          {' · '}
          <Ruby kanji="特別本醸造" reading="とくべつほんじょうぞう" />
        </>
      );
    }
    if (ratio <= 70)
      return <Ruby kanji="本醸造" reading="ほんじょうぞう" />;
    return <Ruby kanji="普通酒" reading="ふつうしゅ" />;
  })();

  return (
    <>
      <div className="dl-grid-2">
        <Options
          name={t('양조 알코올 첨가', 'Brewing alcohol', '醸造アルコール')}
          items={[
            t('무첨가 (純米계)', 'None (Junmai)', '無添加（純米系）'),
            t('양조알코올 ≤10%', 'Added ≤10%', '添加あり（≤10%）'),
          ]}
          value={added}
          change={setAdded}
        />
        <Options
          name={t('정미 방식', 'Polishing geometry', '精米形状')}
          items={[
            t('구형 정미 (球形精米)', 'Spherical (球形)', '球形精米'),
            t('편평 정미 (扁平精米)', 'Flat (扁平)', '扁平精米'),
          ]}
          value={shape}
          change={setShape}
        />
      </div>

      <Range
        name={t('정미보합 (精米歩合)', 'Polishing ratio (精米歩合)', '精米歩合（せいまいぶあい）')}
        min={20}
        max={75}
        value={ratio}
        display={`${ratio}%`}
        change={setRatio}
      />

      {/* Rice Kernel Cross-Section SVG */}
      <div className="dl-stage">
        <svg
          viewBox="0 0 560 198"
          role="img"
          aria-label={t(`정미보합 ${ratio}% 쌀알 횡단면과 심백 노출 시각화`, `Rice kernel cross-section at ${ratio}% polishing ratio showing exposed shinpaku core`, `精米歩合${ratio}％の米粒断面と心白の露出図`)}
        >
          <defs>
            <radialGradient id="nh-hull-grad" cx="50%" cy="50%" r="55%">
              <stop offset="55%" stopColor="var(--accent-warm)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--accent-warm)" stopOpacity="0.42" />
            </radialGradient>
            <radialGradient id="nh-rice-grad" cx="45%" cy="42%" r="60%">
              <stop offset="0%" stopColor="var(--node-bg)" stopOpacity="1" />
              <stop offset="100%" stopColor="var(--wash)" stopOpacity="0.96" />
            </radialGradient>
            <pattern id="nh-shinpaku-dots" width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.9" fill="var(--ink)" opacity="0.28" />
              <circle cx="5" cy="5" r="0.7" fill="var(--ink)" opacity="0.2" />
            </pattern>
          </defs>

          {/* Original 100% Brown Rice Outer Hull (Removed Layer) */}
          <ellipse
            cx="210"
            cy="98"
            rx={outerRx}
            ry={outerRy}
            fill="url(#nh-hull-grad)"
            stroke="var(--accent-warm)"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />

          {/* Embryo notch indicator on original brown rice */}
          <path d="M 110 74 Q 118 84 106 96" fill="none" stroke="var(--accent-warm)" strokeWidth="1.2" opacity="0.65" />

          {/* Remaining Polished White Rice Kernel */}
          <ellipse
            cx="210"
            cy="98"
            rx={milledRx}
            ry={milledRy}
            fill="url(#nh-rice-grad)"
            stroke="var(--ink)"
            strokeWidth="2"
          />

          {/* Central Shinpaku Core */}
          <ellipse
            cx="210"
            cy="98"
            rx={Math.max(12, coreRx)}
            ry={Math.max(8, coreRy)}
            fill="var(--wash)"
            stroke="var(--ink-strong)"
            strokeWidth="1.3"
            strokeDasharray="3 2"
          />
          <ellipse
            cx="210"
            cy="98"
            rx={Math.max(12, coreRx)}
            ry={Math.max(8, coreRy)}
            fill="url(#nh-shinpaku-dots)"
          />

          <text x="210" y="96" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--ink-strong)">心白</text>
          <text x="210" y="109" textAnchor="middle" fontSize="9" fill="var(--ink)">しんぱく</text>

          {/* Callout Leaders on Right */}
          <line x1={210 + outerRx - 8} y1="68" x2="364" y2="42" stroke="var(--accent-warm)" strokeWidth="1.2" />
          <circle cx={210 + outerRx - 8} cy="68" r="3" fill="var(--accent-warm)" />
          <text x="372" y="38" fontSize="11.5" fontWeight="700" fill="var(--accent-warm)">
            {t(`깎아 낸 외층 (${100 - ratio}%)`, `Removed Hull (${100 - ratio}%)`, `削った表層（${100 - ratio}％）`)}
          </text>
          <text x="372" y="54" fontSize="10" fill="hsl(var(--muted-foreground))">
            {t('단백질 · 지질 · 잡미 원인 제거', 'Proteins & lipids stripped away', 'タンパク質・脂質・雑味の要因')}
          </text>

          <line x1={210 + milledRx - 2} y1="98" x2="364" y2="98" stroke="var(--ink)" strokeWidth="1.2" />
          <circle cx={210 + milledRx - 2} cy="98" r="3" fill="var(--ink)" />
          <text x="372" y="94" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
            {t(`남은 백미 (${ratio}%)`, `Polished Rice (${ratio}%)`, `残った白米（${ratio}％）`)}
          </text>
          <text x="372" y="110" fontSize="10" fill="hsl(var(--muted-foreground))">
            {flat
              ? t('편평 정미: 측면 단백질층까지 균일 제거', 'Flat polish: trims side protein evenly', '扁平精米：側面のタンパク質も均一に除去')
              : t('구형 정미: 길이 방향이 먼저 깎여 둥글어짐', 'Spherical: tips polish faster into a sphere', '球形精米：長軸方向が先に削れて丸くなる')}
          </text>

          <line x1="210" y1={98 + Math.max(8, coreRy)} x2="364" y2="156" stroke="var(--ink-strong)" strokeWidth="1.1" strokeDasharray="3 2" />
          <text x="372" y="152" fontSize="11.5" fontWeight="700" fill="hsl(var(--foreground))">
            {t('심백 (心白 · しんぱく)', 'Shinpaku Starch Core', '心白（しんぱく）')}
          </text>
          <text x="372" y="168" fontSize="10" fill="hsl(var(--muted-foreground))">
            {t('미세 공극으로 누룩균 균사가 깊게 침투', 'Porous starch lets koji mycelium penetrate', '微細な空隙へ麹菌の菌糸が深く破精込む')}
          </text>

          {/* Bottom scale note */}
          <text x="210" y="182" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
            {t(`현미 100 kg → 백미 ${ratio} kg (${flat ? '扁平精米' : '球形精米'})`, `100 kg brown → ${ratio} kg polished (${flat ? 'Flat' : 'Spherical'})`, `玄米100kg → 白米${ratio}kg（${flat ? '扁平精米' : '球形精米'}）`)}
          </text>
        </svg>
      </div>

      {/* Live Numeric Stats */}
      <div className="dl-stat-row">
        <div className="dl-stat">
          <span>{t('현미 100kg → 백미', '100 kg → Polished', '玄米100kg → 白米')}</span>
          <strong>
            {ratio}
            {' '}
            kg
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('예상 정미 시간', 'Est. Milling Time', '推定精米時間')}</span>
          <strong>
            {t(`약 ${hours}시간`, `~${hours} hrs`, `約${hours}時間`)}
          </strong>
        </div>
        <div className="dl-stat">
          <span>{t('표층 단백질 제거 지수', 'Protein Removal Index', '表層タンパク除去指数')}</span>
          <strong>
            {proteinRemoved}
            %
          </strong>
        </div>
      </div>

      {/* 8 Special Designations Badges */}
      <div style={{ display: 'grid', gap: '6px' }}>
        <span className="dl-note">
          {t('특정명칭주 8종 충족 여부 (3등미 이상 · 누룩미 15% 이상 전제)', '8 Special Designations Eligibility (assuming ≥3rd grade rice & ≥15% koji)', '特定名称酒8区分の該当状況（3等米以上・麹米15％以上前提）')}
        </span>
        <div className="dl-badge-row">
          {DESIGNATIONS.map((d) => (
            <span key={d.id} className="dl-badge" data-active={matched.has(d.id)}>
              <Ruby kanji={d.kanji} reading={d.reading} />
              <small style={{ opacity: 0.72 }}>{d.limit}</small>
            </span>
          ))}
        </div>
      </div>

      <Result main={highestTitle}>
        <p>
          {ratio <= 50
            ? t(
                `정미보합 ${ratio}%는 50% 이하 상한과 60% 이하 상한을 모두 만족한다. 관능 요건(‘특히 양호’)이나 브랜드 라인업 전략에 따라 ${ginjoSummary} 중 선택해 표기한다.`,
                `At ${ratio}% polish, both the ≤50% and ≤60% ceilings are met (${ginjoSummary}). Breweries may still bottle as Ginjo based on sensory criteria or lineup positioning.`,
                `精米歩合${ratio}％は50％以下と60％以下の両条件を満たす（${ginjoSummary}）。香味・色沢の基準や商品設計により吟醸系で出荷することもある。`,
              )
            : ratio <= 60
              ? t(
                  `정미보합 ${ratio}%는 60% 이하 구간으로 긴죠 및 특별 등급의 정미 조건을 충족한다.`,
                  `At ${ratio}% polish, this satisfies the ≤60% ceiling for Ginjo and Tokubetsu designations.`,
                  `精米歩合${ratio}％は60％以下の範囲にあり、吟醸および特別区分の条件を満たす。`,
                )
              : ratio <= 70
                ? t(
                    added === 0
                      ? `양조 알코올 무첨가이므로 정미보합 ${ratio}%에서도 순미(純米) 명칭을 사용할 수 있다.`
                      : `양조 알코올을 10% 이내로 첨가하고 정미보합 70% 이하를 만족하므로 혼죠조(本醸造) 기준에 해당한다.`,
                    added === 0
                      ? `Without brewer's alcohol, Junmai carries no statutory polishing ceiling (must be disclosed on the label).`
                      : `With ≤10% brewer's alcohol and ≤70% polish, this meets the Honjozo designation.`,
                    added === 0
                      ? `醸造アルコール無添加のため、精米歩合${ratio}％でも純米酒の区分を満たす。`
                      : `醸造アルコール添加（10％以下）かつ精米歩合70％以下のため本醸造に該当する。`,
                  )
                : t(
                    added === 0
                      ? `순미(純米)는 정미보합 법정 상한이 없으며 쌀 본연의 풍부한 감칠맛이 두드러진다.`
                      : `양조 알코올을 첨가하면서 정미보합이 70%를 넘으면 특정명칭주에 들지 않아 일반주(普通酒)로 분류된다.`,
                    added === 0
                      ? `Junmai has no upper polishing ceiling and highlights fuller rice umami.`
                      : `Adding brewer's alcohol above 70% polish places the sake outside the eight designations (Futsushu).`,
                    added === 0
                      ? `純米には精米歩合の上限規定がなく、米本来の旨みが豊かに表れる。`
                      : `醸造アルコール添加で精米歩合70％を超えると特定名称酒に該当せず普通酒となる。`,
                  )}
        </p>
      </Result>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Post-Pressing 4-Stage Compound Label Builder                            */
/* -------------------------------------------------------------------------- */

function LabelBuilder({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [cut, setCut] = useState(2); // 0=Blend, 1=Arabashiri, 2=Nakadori, 3=Seme
  const [roka, setRoka] = useState(1); // 0=Filtered(濾過), 1=Unfiltered(無濾過)
  const [hiire, setHiire] = useState(3); // 0=2x(火入れ), 1=Namachozo(生貯蔵), 2=Namazume(生詰), 3=Namazake(生)
  const [kasui, setKasui] = useState(1); // 0=Diluted(加水), 1=Undiluted(原酒)

  // Construct authentic Japanese compound label with Ruby tags
  const parts: { kanji: string; reading: string }[] = [];
  if (cut === 1)
    parts.push({ kanji: 'あらばしり', reading: '' });
  else if (cut === 2)
    parts.push({ kanji: '中取り', reading: 'なかとり' });
  else if (cut === 3)
    parts.push({ kanji: '責め', reading: 'せめ' });

  const suffixParts: { kanji: string; reading: string }[] = [];
  if (roka === 1)
    suffixParts.push({ kanji: '無濾過', reading: 'むろか' });
  if (hiire === 1)
    suffixParts.push({ kanji: '生貯蔵', reading: 'なまちょぞう' });
  else if (hiire === 2)
    suffixParts.push({ kanji: '生詰', reading: 'なまづめ' });
  else if (hiire === 3)
    suffixParts.push({ kanji: kasui === 1 ? '生' : '生酒', reading: kasui === 1 ? 'なま' : 'なまざけ' });
  if (kasui === 1)
    suffixParts.push({ kanji: '原酒', reading: 'げんしゅ' });

  // Compute 4 sensory/storage meters
  const freshness = Math.min(100, 32 + (hiire === 3 ? 46 : hiire === 2 ? 26 : hiire === 1 ? 18 : 0) + (roka === 1 ? 10 : 0) + (cut === 1 ? 12 : cut === 2 ? 6 : 0));
  const stability = Math.max(12, 92 - (hiire === 3 ? 68 : hiire === 2 ? 32 : hiire === 1 ? 22 : 0) - (roka === 1 ? 8 : 0) - (cut === 1 ? 4 : 0));
  const alcohol = Math.min(98, 52 + (kasui === 1 ? 30 : 0) + (cut === 3 ? 12 : cut === 1 ? 4 : 0));
  const density = Math.min(100, 38 + (roka === 1 ? 22 : 0) + (kasui === 1 ? 24 : 0) + (hiire === 3 ? 8 : 0) + (cut === 3 ? 8 : cut === 2 ? 4 : 0));

  const storageAdvice = hiire === 3
    ? t('비열처리 생주(生酒)이므로 효모·효소가 살아 있다. 반드시 5℃ 이하 냉장 유통·보관해야 한다.', 'Unpasteurized Namazake retains active enzymes; strict refrigeration (≤5°C) is mandatory.', '非加熱の生酒のため酵素が生きている。必ず5℃以下の要冷蔵で管理する。')
    : hiire === 2
      ? t('숙성 전 1회 화입 후 병입 시 비열처리한 나마즈메(生詰)다. 섬세한 향을 지키기 위해 냉장 보관을 권장한다.', 'Pasteurized once before storage and bottled raw (Namazume); refrigerated storage preserves delicate esters.', '貯蔵前のみ1回火入れした生詰酒。繊細な香りを守るため冷蔵保管が推奨される。')
      : hiire === 1
        ? t('생주 상태로 숙성한 뒤 출하 전 1회 살균한 나마쵸조(生貯蔵)다. 신선함과 유통 안정성의 균형이 좋다.', 'Aged raw and pasteurized once before shipping (Namachozo), balancing freshness and shelf resilience.', '生で貯蔵し瓶詰前に1回火入れした生貯蔵酒。鮮度と流通安定性のバランスが良い。')
        : t('2회 화입(火入れ)으로 미생물과 효소 활성을 완전히 멈춰 상온·냉암소 보관이 안정적이다.', 'Double pasteurization (2× Hiire) stabilizes enzymes for reliable cool dark storage.', '2回の火入れにより酵素の働きを止めており、冷暗所での保存安定性が高い。');

  return (
    <>
      <div style={{ display: 'grid', gap: '10px' }}>
        <div>
          <span className="dl-note" style={{ display: 'block', marginBottom: '4px' }}>
            1.
            {' '}
            {t('압착 구간', 'Pressing Cut', '搾り区分')}
          </span>
          <Options
            name={t('압착 구간', 'Pressing cut', '搾り区分')}
            items={[
              t('표준 혼합', 'Full Blend', '標準ブレンド'),
              t('아라바시리 (あらばしり)', 'Arabashiri', 'あらばしり'),
              t('나카토리 (中取り)', 'Nakadori (中取り)', '中取り'),
              t('세메 (責め)', 'Seme (責め)', '責め'),
            ]}
            value={cut}
            change={setCut}
          />
        </div>

        <div className="dl-grid-2">
          <div>
            <span className="dl-note" style={{ display: 'block', marginBottom: '4px' }}>
              2.
              {' '}
              {t('활성탄 여과', 'Filtration', '濾過')}
            </span>
            <Options
              name={t('여과 여부', 'Filtration', '濾過の有無')}
              items={[t('여과 (濾過)', 'Filtered (濾過)', '濾過あり'), t('무여과 (無濾過)', 'Muroka (無濾過)', '無濾過')]}
              value={roka}
              change={setRoka}
            />
          </div>
          <div>
            <span className="dl-note" style={{ display: 'block', marginBottom: '4px' }}>
              4.
              {' '}
              {t('가수 조정', 'Water Dilution', '加水調整')}
            </span>
            <Options
              name={t('가수 여부', 'Dilution', '加水の有無')}
              items={[t('가수 (加水)', 'Diluted (加水)', '加水あり'), t('원주 (原酒)', 'Genshu (原酒)', '原酒（無加水）')]}
              value={kasui}
              change={setKasui}
            />
          </div>
        </div>

        <div>
          <span className="dl-note" style={{ display: 'block', marginBottom: '4px' }}>
            3.
            {' '}
            {t('가열 살균 (火入れ · 60–65℃)', 'Pasteurization (火入れ · 60–65°C)', '火入れ（60–65℃ 加熱殺菌）')}
          </span>
          <Options
            name={t('화입 횟수', 'Pasteurization', '火入れ回数')}
            items={[
              t('2회 화입 (일반)', '2× Hiire (Standard)', '2回火入れ（標準）'),
              t('1회 · 출하 전 (生貯蔵)', '1× Pre-bottle (生貯蔵)', '1回・瓶詰前（生貯蔵）'),
              t('1회 · 숙성 전 (生詰)', '1× Pre-age (生詰)', '1回・貯蔵前（生詰）'),
              t('0회 · 비열처리 (生酒)', '0× Raw (生酒)', '0回・非加熱（生酒）'),
            ]}
            value={hiire}
            change={setHiire}
          />
        </div>
      </div>

      {/* Live Compound Label Result + 4 Meters */}
      <Result
        main={(
          <span lang="ja">
            {parts.map((p) => (
              <span key={p.kanji} style={{ marginRight: '8px' }}>
                {p.reading ? <Ruby kanji={p.kanji} reading={p.reading} /> : p.kanji}
              </span>
            ))}
            {suffixParts.length > 0
              ? suffixParts.map((p) => (
                  <Ruby key={p.kanji} kanji={p.kanji} reading={p.reading} />
                ))
              : (
                  <>
                    <Ruby kanji="清酒" reading="せいしゅ" />
                    {' '}
                    <span style={{ fontSize: '0.78em', fontWeight: 500, color: 'hsl(var(--muted-foreground))' }}>
                      (
                      {t('표준 화입 · 가수', 'Standard 2× Hiire · Diluted', '標準火入れ・加水')}
                      )
                    </span>
                  </>
                )}
          </span>
        )}
      >
        <div className="dl-meter-list" style={{ marginTop: '10px', marginBottom: '10px' }}>
          <Meter label={t('신선함', 'Freshness', '鮮度')} value={freshness} color="var(--ink)" />
          <Meter label={t('보존성', 'Stability', '保存性')} value={stability} color="var(--accent-cool)" />
          <Meter label={t('알코올감', 'Alcohol', '度数感')} value={alcohol} color="var(--accent-warm)" />
          <Meter label={t('풍미 밀도', 'Density', '風味密度')} value={density} color="var(--ink-strong)" />
        </div>
        <p>{storageAdvice}</p>
      </Result>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Draggable 2D Flavor Compass SVG + Modern/Classic + 10 Temp Spectrum     */
/* -------------------------------------------------------------------------- */

interface BenchmarkPin {
  id: string;
  kanji: string;
  reading: string;
  name: Record<Locale, string>;
  body: number; // 0 (Light/淡麗) .. 1 (Full/濃醇)
  sweet: number; // 0 (Dry/辛口) .. 1 (Sweet/甘口)
  era: 'modern' | 'classic';
  note: Record<Locale, string>;
}

const BENCHMARKS: readonly BenchmarkPin[] = [
  {
    id: 'kubota',
    kanji: '久保田 千寿',
    reading: 'くぼた せんじゅ',
    name: { ko: '쿠보타 센쥬', en: 'Kubota Senju', jp: '久保田 千寿' },
    body: 0.22,
    sweet: 0.24,
    era: 'classic',
    note: { ko: '니가타 정통 담려카라구치 · 생선회와 어울리는 단정한 식중주', en: 'Classic Niigata light & dry benchmark built for delicate sashimi', jp: '新潟の正統派淡麗辛口・繊細な刺身に寄り添う食中酒' },
  },
  {
    id: 'dassai',
    kanji: '獺祭 45',
    reading: 'だっさい 45',
    name: { ko: '닷사이 45', en: 'Dassai 45', jp: '獺祭 45' },
    body: 0.33,
    sweet: 0.72,
    era: 'modern',
    note: { ko: '야마다니시키 45% · 백도·리치 계열 긴죠향과 산뜻한 단맛', en: '45% Yamada Nishiki · bright peach-lychee esters and clean gentle sweetness', jp: '山田錦45％・白桃やライチ様の吟醸香と澄んだ甘み' },
  },
  {
    id: 'kazenomori',
    kanji: '風の森',
    reading: 'かぜのもり',
    name: { ko: '카제노모리', en: 'Kaze no Mori', jp: '風の森' },
    body: 0.64,
    sweet: 0.65,
    era: 'modern',
    note: { ko: '나라 무로카나마겐슈 · 미세 탄산감과 쥬시한 현대적 과실감', en: 'Nara muroka namagenshu · natural micro-spritz and juicy modern fruit', jp: '奈良の無濾過生原酒・微発泡とジューシーな現代的果実味' },
  },
  {
    id: 'gekkeikan',
    kanji: '伝匠月桂冠',
    reading: 'でんしょうげっけいかん',
    name: { ko: '덴쇼 겟케이칸', en: 'Densho Gekkeikan', jp: '伝匠月桂冠' },
    body: 0.56,
    sweet: 0.36,
    era: 'classic',
    note: { ko: '교토 후시미 연수 · 부드러운 쌀 감칠맛과 깔끔한 후반 피니시', en: 'Soft Fushimi water · supple rice umami balanced by a brisk finish', jp: '京都伏見の軟水・柔らかな米の旨みと潔い切れ味' },
  },
  {
    id: 'masuizumi',
    kanji: '満寿泉 貴醸酒',
    reading: 'ますいずみ きじょうしゅ',
    name: { ko: '마스이즈미 키죠슈', en: 'Masuizumi Kijoshu', jp: '満寿泉 貴醸酒' },
    body: 0.84,
    sweet: 0.78,
    era: 'modern',
    note: { ko: '도야마 귀양주 · 귀부 와인에 비견되는 실키한 점도와 농밀한 단맛', en: 'Toyama kijoshu · noble-rot-like silkiness and concentrated lush sweetness', jp: '富山の貴醸酒・貴腐ワインに喩えられる濃密な甘みと滑らかさ' },
  },
];

interface TempBand {
  temp: string;
  kanji: string;
  reading: string;
  celsius: number;
}

const TEMP_BANDS: readonly TempBand[] = [
  { temp: '5℃', kanji: '雪冷え', reading: 'ゆきびえ', celsius: 5 },
  { temp: '10℃', kanji: '花冷え', reading: 'はなびえ', celsius: 10 },
  { temp: '15℃', kanji: '涼冷え', reading: 'すずびえ', celsius: 15 },
  { temp: '20℃', kanji: '常温・冷や', reading: 'じょうおん', celsius: 20 },
  { temp: '30℃', kanji: '日向燗', reading: 'ひなたかん', celsius: 30 },
  { temp: '35℃', kanji: '人肌燗', reading: 'ひとはだかん', celsius: 35 },
  { temp: '40℃', kanji: 'ぬる燗', reading: 'ぬるかん', celsius: 40 },
  { temp: '45℃', kanji: '上燗', reading: 'じょうかん', celsius: 45 },
  { temp: '50℃', kanji: '熱燗', reading: 'あつかん', celsius: 50 },
  { temp: '55℃+', kanji: '飛切り燗', reading: 'とびきりかん', celsius: 55 },
];

// Compass plot inner rectangle inside viewBox="0 0 460 320"
const PAD_L = 44;
const PAD_R = 44;
const PAD_T = 34;
const PAD_B = 34;
const PLOT_W = 460 - PAD_L - PAD_R;
const PLOT_H = 320 - PAD_T - PAD_B;

function TasteCompass({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [body, setBody] = useState(0.33); // default: Dassai 45
  const [sweet, setSweet] = useState(0.72);
  const [era, setEra] = useState<0 | 1>(0); // 0 = Modern, 1 = Classic
  const [activePin, setActivePin] = useState<string | null>('dassai');
  const [dragging, setDragging] = useState(false);

  const clamp01 = (v: number) => Math.max(0.04, Math.min(0.96, v));

  const updateFromClient = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg)
      return;
    const rect = svg.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * 460;
    const vy = ((clientY - rect.top) / rect.height) * 320;
    const nextBody = clamp01((vx - PAD_L) / PLOT_W);
    const nextSweet = clamp01(1 - (vy - PAD_T) / PLOT_H);
    setBody(nextBody);
    setSweet(nextSweet);
    setActivePin(null);
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-pin]'))
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging)
      return;
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const selectPin = (pin: BenchmarkPin) => {
    setBody(pin.body);
    setSweet(pin.sweet);
    setEra(pin.era === 'modern' ? 0 : 1);
    setActivePin(pin.id);
  };

  // Current quadrant & Modern/Classic 6-tier style
  const isFull = body >= 0.5;
  const isSweet = sweet >= 0.5;
  const weightBand = body < 0.36 ? 'Light' : body < 0.68 ? 'Medium' : 'Full';
  const eraName = era === 0 ? 'Modern' : 'Classic';

  const quadrantKanji = isFull
    ? (isSweet ? '濃醇甘口' : '濃醇辛口')
    : (isSweet ? '淡麗甘口' : '淡麗辛口');
  const quadrantReading = isFull
    ? (isSweet ? 'のうじゅんあまくち' : 'のうじゅんからくち')
    : (isSweet ? 'たんれいあまくち' : 'たんれいからくち');

  // Recommended temperature indices (0..9)
  const recTemps = new Set<number>();
  if (era === 0) {
    // Modern aromatic / fruit-acid driven -> chilled spectrum
    if (sweet >= 0.78 && body >= 0.7) {
      recTemps.add(1);
      recTemps.add(2);
      recTemps.add(3);
    }
    else if (body < 0.5) {
      recTemps.add(0);
      recTemps.add(1);
    }
    else {
      recTemps.add(0);
      recTemps.add(1);
      recTemps.add(2);
    }
  }
  else {
    // Classic rice & umami driven -> wide room-to-warm spectrum
    if (body < 0.36) {
      recTemps.add(1);
      recTemps.add(2);
      recTemps.add(3);
      recTemps.add(6);
    }
    else if (body < 0.68) {
      recTemps.add(3);
      recTemps.add(5);
      recTemps.add(6);
      recTemps.add(7);
    }
    else {
      recTemps.add(5);
      recTemps.add(6);
      recTemps.add(7);
      recTemps.add(8);
    }
  }

  const px = PAD_L + body * PLOT_W;
  const py = PAD_T + (1 - sweet) * PLOT_H;
  const matchedPin = BENCHMARKS.find((b) => b.id === activePin);

  // Japanese ordering phrase with Ruby
  const orderBody = isFull
    ? (
        <>
          <Ruby kanji="旨" reading="うま" />
          みがしっかりした
        </>
      )
    : <>すっきりした</>;
  const orderEra = era === 0
    ? (
        <>
          <Ruby kanji="華" reading="はな" />
          やかな
        </>
      )
    : (
        <>
          <Ruby kanji="落" reading="お" />
          ち
          <Ruby kanji="着" reading="つ" />
          いた
        </>
      );
  const orderSweet = isSweet
    ? <Ruby kanji="甘口" reading="あまくち" />
    : <Ruby kanji="辛口" reading="からくち" />;

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <Options
          name={t('주질 계열 (Modern / Classic)', 'Style era (Modern / Classic)', '酒質系統（モダン／クラシック）')}
          items={[
            t('Modern · 과실향·산미 중심', 'Modern · Fruit & Acid', 'Modern・果実香と酸'),
            t('Classic · 쌀·감칠맛 중심', 'Classic · Rice & Umami', 'Classic・米と旨み'),
          ]}
          value={era}
          change={(v) => setEra(v as 0 | 1)}
        />
        <span className="dl-note">
          {t('좌표를 드래그하거나 대표 핀을 클릭해 보자.', 'Drag anywhere on the compass or tap a benchmark pin.', '平面をドラッグするか代表銘柄のピンをクリックしよう。')}
        </span>
      </div>

      {/* Interactive Draggable 2D Quadrant Compass SVG */}
      <div className="dl-quadrant-wrap">
        <svg
          ref={svgRef}
          viewBox="0 0 460 320"
          style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'none' }}
          role="application"
          tabIndex={0}
          aria-label={t('드래그 가능한 니혼슈 주질 2D 나침반', 'Draggable 2D Nihonshu flavor compass', 'ドラッグ可能な日本酒の酒質2Dコンパス')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={(e) => {
            const step = 0.06;
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              setBody((b) => clamp01(b + step));
              setActivePin(null);
            }
            else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setBody((b) => clamp01(b - step));
              setActivePin(null);
            }
            else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSweet((s) => clamp01(s + step));
              setActivePin(null);
            }
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSweet((s) => clamp01(s - step));
              setActivePin(null);
            }
          }}
        >
          <defs>
            <linearGradient id="q-tl" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--ink)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--ink)" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="q-tr" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-warm)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--accent-warm)" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="q-bl" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--accent-cool)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent-cool)" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="q-br" x1="1" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="var(--accent-rose)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--accent-warm)" stopOpacity="0.04" />
            </linearGradient>
            <clipPath id="compass-clip">
              <rect x={PAD_L} y={PAD_T} width={PLOT_W} height={PLOT_H} rx="10" />
            </clipPath>
          </defs>

          {/* 4 Soft Quadrant Gradient Washes */}
          <g clipPath="url(#compass-clip)">
            <rect x={PAD_L} y={PAD_T} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#q-tl)" />
            <rect x={PAD_L + PLOT_W / 2} y={PAD_T} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#q-tr)" />
            <rect x={PAD_L} y={PAD_T + PLOT_H / 2} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#q-bl)" />
            <rect x={PAD_L + PLOT_W / 2} y={PAD_T + PLOT_H / 2} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#q-br)" />

            {/* Concentric Contour Circles */}
            {[44, 88, 134, 180].map((r) => (
              <circle
                key={r}
                cx={PAD_L + PLOT_W / 2}
                cy={PAD_T + PLOT_H / 2}
                r={r}
                fill="none"
                stroke="var(--node-stroke)"
                strokeWidth="0.9"
                strokeDasharray="3 4"
                opacity="0.7"
              />
            ))}

            {/* Center Crosshair Axes */}
            <line x1={PAD_L} y1={PAD_T + PLOT_H / 2} x2={PAD_L + PLOT_W} y2={PAD_T + PLOT_H / 2} stroke="var(--edge-stroke)" strokeWidth="1.2" />
            <line x1={PAD_L + PLOT_W / 2} y1={PAD_T} x2={PAD_L + PLOT_W / 2} y2={PAD_T + PLOT_H} stroke="var(--edge-stroke)" strokeWidth="1.2" />
          </g>

          {/* Plot Border */}
          <rect x={PAD_L} y={PAD_T} width={PLOT_W} height={PLOT_H} rx="10" fill="none" stroke="var(--node-stroke)" strokeWidth="1.2" />

          {/* Quadrant Corner Labels (Kanji + Hiragana Reading) */}
          <g pointerEvents="none">
            <text x={PAD_L + 12} y={PAD_T + 20} fontSize="11.5" fontWeight="750" fill="var(--ink-strong)" opacity={!isFull && isSweet ? 1 : 0.62}>淡麗甘口</text>
            <text x={PAD_L + 12} y={PAD_T + 33} fontSize="8.8" fill="hsl(var(--muted-foreground))">たんれいあまくち</text>

            <text x={PAD_L + PLOT_W - 12} y={PAD_T + 20} textAnchor="end" fontSize="11.5" fontWeight="750" fill="var(--accent-warm)" opacity={isFull && isSweet ? 1 : 0.62}>濃醇甘口</text>
            <text x={PAD_L + PLOT_W - 12} y={PAD_T + 33} textAnchor="end" fontSize="8.8" fill="hsl(var(--muted-foreground))">のうじゅんあまくち</text>

            <text x={PAD_L + 12} y={PAD_T + PLOT_H - 22} fontSize="11.5" fontWeight="750" fill="var(--accent-cool)" opacity={!isFull && !isSweet ? 1 : 0.62}>淡麗辛口</text>
            <text x={PAD_L + 12} y={PAD_T + PLOT_H - 9} fontSize="8.8" fill="hsl(var(--muted-foreground))">たんれいからくち</text>

            <text x={PAD_L + PLOT_W - 12} y={PAD_T + PLOT_H - 22} textAnchor="end" fontSize="11.5" fontWeight="750" fill="var(--accent-rose)" opacity={isFull && !isSweet ? 1 : 0.62}>濃醇辛口</text>
            <text x={PAD_L + PLOT_W - 12} y={PAD_T + PLOT_H - 9} textAnchor="end" fontSize="8.8" fill="hsl(var(--muted-foreground))">のうじゅんからくち</text>
          </g>

          {/* Axis Labels */}
          <text x="230" y="20" textAnchor="middle" fontSize="11" fontWeight="700" fill="hsl(var(--foreground))">
            {t('▲ 甘口 (あまくち · 달콤함)', '▲ Sweet · 甘口 (あまくち)', '▲ 甘口（あまくち）')}
          </text>
          <text x="230" y="308" textAnchor="middle" fontSize="11" fontWeight="700" fill="hsl(var(--foreground))">
            {t('▼ 辛口 (からくち · 드라이함)', '▼ Dry · 辛口 (からくち)', '▼ 辛口（からくち）')}
          </text>
          <text x="16" y="160" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="hsl(var(--foreground))" transform="rotate(-90 16 160)">
            {t('淡麗 たんれい (가벼움)', 'Light · 淡麗', '淡麗（たんれい）')}
          </text>
          <text x="444" y="160" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="hsl(var(--foreground))" transform="rotate(90 444 160)">
            {t('濃醇 のうじゅん (묵직함)', 'Full · 濃醇', '濃醇（のうじゅん）')}
          </text>

          {/* 5 Clickable Benchmark Nihonshu Pins */}
          {BENCHMARKS.map((pin) => {
            const x = PAD_L + pin.body * PLOT_W;
            const y = PAD_T + (1 - pin.sweet) * PLOT_H;
            const chosen = activePin === pin.id;
            const labelLeft = pin.body > 0.72;
            return (
              <g
                key={pin.id}
                data-pin={pin.id}
                className="dl-svg-node"
                role="button"
                tabIndex={0}
                aria-label={pin.name[locale]}
                onClick={(e) => {
                  e.stopPropagation();
                  selectPin(pin);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectPin(pin);
                  }
                }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={chosen ? 7.5 : 5.5}
                  fill={chosen ? 'var(--accent-warm)' : 'var(--node-bg)'}
                  stroke={chosen ? 'var(--node-bg)' : 'var(--accent-warm)'}
                  strokeWidth="2"
                />
                <text
                  x={labelLeft ? x - 11 : x + 11}
                  y={y + 3.5}
                  textAnchor={labelLeft ? 'end' : 'start'}
                  fontSize="10"
                  fontWeight={chosen ? '750' : '600'}
                  fill="hsl(var(--foreground))"
                >
                  {pin.name[locale]}
                </text>
              </g>
            );
          })}

          {/* Draggable Reticle Handle */}
          <g pointerEvents="none">
            <line x1={px} y1={PAD_T} x2={px} y2={PAD_T + PLOT_H} stroke="var(--ink)" strokeWidth="0.9" strokeDasharray="3 3" opacity="0.55" />
            <line x1={PAD_L} y1={py} x2={PAD_L + PLOT_W} y2={py} stroke="var(--ink)" strokeWidth="0.9" strokeDasharray="3 3" opacity="0.55" />
            <circle cx={px} cy={py} r="14" fill="var(--ink)" opacity="0.18" />
            <circle cx={px} cy={py} r="7" fill="var(--ink)" stroke="var(--node-bg)" strokeWidth="2.2" />
          </g>
        </svg>
      </div>

      {/* Quick Benchmark Pin Buttons for effortless mobile tap */}
      <div className="dl-badge-row">
        {BENCHMARKS.map((pin) => (
          <button
            key={pin.id}
            type="button"
            aria-pressed={activePin === pin.id}
            style={{ minHeight: '30px', padding: '3px 9px', fontSize: '12px' }}
            onClick={() => selectPin(pin)}
          >
            {pin.name[locale]}
          </button>
        ))}
      </div>

      {/* 10-Step Serving Temperature Spectrum */}
      <div style={{ display: 'grid', gap: '6px' }}>
        <span className="dl-note">
          {t('음용 온도 10단계 스펙트럼 · 현재 주질 권장 온도대 하이라이트', '10-Step Serving Temperature Spectrum · Recommended range highlighted', '飲用温度10段階スペクトラム・現在の酒質に合う適温帯を強調表示')}
        </span>
        <div className="dl-temp-strip">
          {TEMP_BANDS.map((band, idx) => (
            <div key={band.kanji} className="dl-temp-pill" data-match={recTemps.has(idx)}>
              <div>
                <Ruby kanji={band.kanji} reading={band.reading} />
              </div>
              <small>{band.temp}</small>
            </div>
          ))}
        </div>
      </div>

      {/* Result Card: Classification + Japanese Ordering Phrase */}
      <Result
        main={(
          <>
            <Ruby kanji={quadrantKanji} reading={quadrantReading} />
            {' · '}
            {eraName}
            {' '}
            {weightBand}
          </>
        )}
      >
        {matchedPin && (
          <p style={{ color: 'var(--ink-strong)', fontWeight: 600, marginBottom: '6px' }}>
            <Ruby kanji={matchedPin.kanji} reading={matchedPin.reading} />
            {' — '}
            {matchedPin.note[locale]}
          </p>
        )}
        <div style={{ fontSize: '14px', color: 'hsl(var(--foreground))', marginBottom: '4px' }} lang="ja">
          「
          {orderEra}
          香りで、
          {orderBody}
          {orderSweet}
          の
          <Ruby kanji="日本酒" reading="にほんしゅ" />
          はありますか？」
        </div>
        {locale === 'ko' && (
          <p>
            {era === 0 ? '화사한 향에' : '차분한 향에'}
            {' '}
            {isFull ? '감칠맛이 탄탄하고' : '산뜻하고'}
            {' '}
            {isSweet ? '달콤한' : '드라이한'}
            {' '}
            니혼슈가 있을까요?
          </p>
        )}
        {locale === 'en' && (
          <p>
            Do you have a
            {' '}
            {era === 0 ? 'fragrant' : 'calm, grain-forward'}
            {' '}
            Nihonshu that is
            {' '}
            {isFull ? 'rich and savory' : 'light and crisp'}
            {' '}
            with a
            {' '}
            {isSweet ? 'sweet' : 'dry'}
            {' '}
            finish?
          </p>
        )}
        {locale === 'jp' && (
          <p>
            {era === 0
              ? '現代的な香りや酸味を活かすため冷酒帯（雪冷え〜涼冷え）が基準となる。'
              : '米の旨みと骨格が際立つため、常温から燗酒帯（人肌燗〜熱燗）まで幅広く楽しめる。'}
          </p>
        )}
      </Result>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Root Export                                                                */
/* -------------------------------------------------------------------------- */

export type NihonshuLabKind = 'fermentation' | 'rice' | 'lineage' | 'label' | 'taste' | 'shochu';

export default function Nihonshu({ lab, locale = 'ko' }: { locale?: Locale; lab: NihonshuLabKind }) {
  const t = translator(locale);
  if (lab === 'fermentation') {
    return (
      <Frame
        locale={locale}
        drink="nihonshu"
        badge="DIAGRAM"
        title={t('병행복발효와 삼단 담금 4일 타임라인', 'Multiple Parallel Fermentation & Three-Stage Mashing', '並行複発酵と三段仕込みの4日間')}
      >
        <FermentationDiagram locale={locale} />
      </Frame>
    );
  }
  if (lab === 'rice') {
    return (
      <Frame
        locale={locale}
        drink="nihonshu"
        badge="LAB"
        title={t('정미보합 · 정미 방식과 특정명칭주 시뮬레이터', 'Rice Polishing Geometry & Special Designation Lab', '精米歩合・精米形状と特定名称酒シミュレーター')}
      >
        <RiceLab locale={locale} />
      </Frame>
    );
  }
  if (lab === 'lineage') {
    return (
      <Frame
        locale={locale}
        drink="nihonshu"
        badge="DIAGRAM"
        title={t('주요 주조호적미 14종 교배 계보도', 'Sake Brewing Rice Breeding Lineage (14 Cultivars)', '主要酒造好適米14品種の交配系譜図')}
      >
        <LineageDiagram locale={locale} />
      </Frame>
    );
  }
  if (lab === 'label') {
    return (
      <Frame
        locale={locale}
        drink="nihonshu"
        badge="LAB"
        title={t('출하 공정 4단계와 복합 라벨 빌더', 'Post-Pressing Process & Compound Label Builder', '上槽後の4工程と複合ラベルビルダー')}
      >
        <LabelBuilder locale={locale} />
      </Frame>
    );
  }
  if (lab === 'shochu') {
    return (
      <Frame
        locale={locale}
        drink="nihonshu"
        badge="DIAGRAM"
        title={t('동북아 증류주 전래 경로와 소주 대류 음용법', 'East Asian Distillation Routes & Convection Serving', '東アジア蒸留酒の伝来経路と対流による飲み方')}
      >
        <ShochuDiagram locale={locale} />
      </Frame>
    );
  }
  return (
    <Frame
      locale={locale}
      drink="nihonshu"
      badge="LAB"
      title={t('인터랙티브 주질 나침반과 음용 온도 스펙트럼', 'Interactive Flavor Compass & Serving Temperature', 'インタラクティブ酒質コンパスと飲用温度帯')}
    >
      <TasteCompass locale={locale} />
    </Frame>
  );
}
