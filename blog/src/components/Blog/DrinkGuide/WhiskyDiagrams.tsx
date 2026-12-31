import type { Locale } from '../../../i18n/types';
import { useId } from 'react';
import { translator } from './translate';

export type LyneAngle = 'up' | 'flat' | 'down';
export type CondenserType = 'shell' | 'worm';
export type OakSpecies = 'american' | 'european' | 'mizunara';
export type CaskHistory = 'bourbon' | 'oloroso' | 'px' | 'refill';
export type ClimateZone = 'scotland' | 'kentucky' | 'taiwan';

export function PotStillSvg({
  locale,
  tallNeck,
  lyneAngle,
  condenser,
  reflux,
}: {
  locale: Locale;
  tallNeck: boolean;
  lyneAngle: LyneAngle;
  condenser: CondenserType;
  reflux: number;
}) {
  const uid = useId().replace(/:/g, '');
  const t = translator(locale);

  const neckTopY = tallNeck ? 38 : 92;
  const neckLeft = tallNeck ? 148 : 134;
  const neckRight = tallNeck ? 176 : 190;
  const swanApexY = neckTopY - 12;
  const lyneStartX = tallNeck ? 180 : 192;
  const lyneStartY = neckTopY + 6;
  const lyneEndX = 338;
  const lyneEndY = lyneAngle === 'up'
    ? Math.max(24, lyneStartY - 26)
    : lyneAngle === 'down'
      ? lyneStartY + 34
      : lyneStartY;

  const dropletCount = reflux >= 72 ? 5 : reflux >= 45 ? 3 : 1;
  const dropletOffsets = [0, 1, 2, 3, 4].slice(0, dropletCount);
  const copperGradId = `copper-${uid}`;
  const heatGradId = `heat-${uid}`;
  const coolGradId = `cool-${uid}`;

  return (
    <svg
      viewBox="0 0 560 270"
      role="img"
      aria-label={t('구리 단식 증류기 물리 구조도', 'Copper pot still geometry diagram', '銅製単式蒸留器の構造図')}
    >
      <defs>
        <linearGradient id={copperGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#9a3412" />
          <stop offset="32%" stopColor="#ea580c" />
          <stop offset="56%" stopColor="#fdba74" />
          <stop offset="82%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#7c2d12" />
        </linearGradient>
        <linearGradient id={heatGradId} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#ea580c" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={coolGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--accent-cool)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--accent-cool)" stopOpacity="0.34" />
        </linearGradient>
      </defs>

      {/* Subtle architectural grid backdrop */}
      <rect x="8" y="8" width="544" height="254" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" strokeWidth="1" />

      {/* Heat source glow under pot */}
      <ellipse cx="162" cy="236" rx="74" ry="12" fill={`url(#${heatGradId})`} />
      <rect x="104" y="232" width="116" height="8" rx="4" fill="#9a3412" opacity="0.65" />

      {/* Pot still body + dynamic neck + swan neck */}
      <path
        d={`
          M 94 202
          C 94 162, 118 148, ${neckLeft} 136
          L ${neckLeft + 6} ${neckTopY + 12}
          Q 162 ${swanApexY}, ${lyneStartX} ${lyneStartY}
          L ${lyneStartX - 4} ${lyneStartY + 16}
          Q 164 ${neckTopY + 16}, ${neckRight - 4} ${neckTopY + 22}
          L ${neckRight} 136
          C 206 148, 230 162, 230 202
          C 230 225, 206 232, 162 232
          C 118 232, 94 225, 94 202 Z
        `}
        fill={`url(#${copperGradId})`}
        stroke="#7c2d12"
        strokeWidth="1.6"
      />

      {/* Boil-ball / shoulder highlight */}
      <ellipse cx="162" cy="196" rx="48" ry="18" fill="#fef3c7" opacity="0.16" />
      <path d="M 106 204 Q 162 214 218 204" fill="none" stroke="#fef3c7" strokeWidth="1.2" opacity="0.45" strokeDasharray="4 4" />

      {/* Lyne arm pipe */}
      <path
        d={`M ${lyneStartX - 2} ${lyneStartY + 2} L ${lyneEndX} ${lyneEndY} L ${lyneEndX} ${lyneEndY + 13} L ${lyneStartX - 4} ${lyneStartY + 15} Z`}
        fill={`url(#${copperGradId})`}
        stroke="#7c2d12"
        strokeWidth="1.4"
      />

      {/* Rising ethanol vapor streamlines */}
      <g stroke="#fff7ed" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.82">
        <path d={`M 154 188 Q 148 ${(188 + neckTopY) / 2} 157 ${neckTopY + 22}`} strokeDasharray="4 4" />
        <path d={`M 170 188 Q 176 ${(188 + neckTopY) / 2} 167 ${neckTopY + 22}`} strokeDasharray="4 4" />
      </g>

      {/* Reflux droplets falling back along inner copper wall */}
      {dropletOffsets.map((idx) => {
        const y = neckTopY + 28 + idx * ((132 - neckTopY) / Math.max(dropletCount, 1));
        const x = idx % 2 === 0 ? neckLeft + 11 : neckRight - 11;
        return (
          <g key={`drop-${idx}`} opacity={0.45 + reflux / 190}>
            <circle cx={x} cy={y} r="2.6" fill="#fef3c7" />
            <line x1={x} y1={y - 7} x2={x} y2={y - 2} stroke="#fef3c7" strokeWidth="1.2" />
          </g>
        );
      })}

      {/* Connector elbow from lyne arm to condenser */}
      <path
        d={`M ${lyneEndX} ${lyneEndY + 6} L 368 ${lyneEndY + 6} L 368 118`}
        fill="none"
        stroke="#c2410c"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Condenser unit */}
      {condenser === 'shell'
        ? (
            <g>
              {/* Shell-and-tube cylinder */}
              <rect x="344" y="114" width="48" height="106" rx="10" fill={`url(#${coolGradId})`} stroke="var(--accent-cool)" strokeWidth="1.8" />
              {[353, 360, 368, 376, 383].map((tx) => (
                <line key={tx} x1={tx} y1="120" x2={tx} y2="214" stroke="#ea580c" strokeWidth="2.2" opacity="0.88" />
              ))}
              <text x="368" y="236" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--accent-cool)">
                {t('쉘 앤 튜브 (고접촉)', 'Shell & Tube', 'シェル＆チューブ')}
              </text>
            </g>
          )
        : (
            <g>
              {/* Worm tub water tank + thick copper coil */}
              <rect x="336" y="114" width="70" height="106" rx="8" fill={`url(#${coolGradId})`} stroke="var(--accent-cool)" strokeWidth="1.8" />
              <path
                d="M 368 118 C 398 124, 398 138, 368 144 C 340 150, 340 164, 368 170 C 398 176, 398 190, 368 196 C 344 202, 346 212, 372 216"
                fill="none"
                stroke="#c2410c"
                strokeWidth="5.2"
                strokeLinecap="round"
              />
              <text x="371" y="236" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--accent-cool)">
                {t('웜텁 (저접촉)', 'Worm Tub', 'ワームタブ')}
              </text>
            </g>
          )}

      {/* Spirit safe outlet */}
      <path d="M 370 220 L 370 226 L 444 226 L 444 198" fill="none" stroke="var(--edge-stroke)" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="424" y="152" width="112" height="58" rx="8" fill="var(--wash)" stroke="var(--wash-border)" strokeWidth="1.4" />
      <text x="480" y="172" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--ink-strong)">
        {t('스피릿 세이프', 'Spirit Safe', 'スピリットセーフ')}
      </text>
      <text x="480" y="189" textAnchor="middle" fontSize="11" fill="var(--ink)">
        {reflux >= 65
          ? t('가볍고 화사한 주질', 'Light & Floral', '軽快・フローラル')
          : reflux >= 42
            ? t('균형 잡힌 과실·맥아', 'Balanced Malt', 'バランス型')
            : t('오일리·묵직한 질감', 'Oily & Heavy', 'オイリー・重厚')}
      </text>
      <text x="480" y="203" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
        {t(`환류 지수 ${reflux}`, `Reflux ${reflux}/100`, `還流指数 ${reflux}`)}
      </text>

      {/* Annotations */}
      <g fontSize="11" fill="hsl(var(--muted-foreground))">
        <text x="24" y="42" fontWeight="700" fill="var(--ink-strong)">
          {tallNeck ? t('높은 목 · 재증류 증가', 'Tall Neck · High Reflux', '高いネック・高還流') : t('낮은 목 · 증기 신속 통과', 'Short Neck · Low Reflux', '低いネック・低還流')}
        </text>
        <text x="24" y="59">
          {lyneAngle === 'up'
            ? t('상향 라인암 (무거운 유분 회귀)', 'Upward Lyne Arm', '上向きラインアーム')
            : lyneAngle === 'down'
              ? t('하향 라인암 (유분·페놀 통과)', 'Downward Lyne Arm', '下向きラインアーム')
              : t('수평 라인암 (중립 경로)', 'Flat Lyne Arm', '水平ラインアーム')}
        </text>
        <text x="162" y="253" textAnchor="middle" fontWeight="600" fill="var(--ink)">
          {t('구리 내벽 황화합물(DMTS) 촉매 제거', 'Copper walls scrub volatile sulfur', '銅内壁が硫黄化合物を吸着除去')}
        </text>
      </g>
    </svg>
  );
}

export function CutPointTimelineSvg({
  locale,
  tailCutAbv,
  maltPpm,
}: {
  locale: Locale;
  tailCutAbv: number;
  maltPpm: number;
}) {
  const t = translator(locale);

  // Timeline spans 78% ABV (left, x=24) down to 50% ABV (right, x=536)
  const xStart = 24;
  const xEnd = 536;
  const barW = xEnd - xStart;
  const headCutAbv = 72;
  const abvToX = (abv: number) => xStart + ((78 - abv) / (78 - 50)) * barW;

  const headX = abvToX(headCutAbv);
  const tailX = abvToX(tailCutAbv);

  // Late tail cut captures significantly more late-boiling phenols
  const cutCaptureRatio = 0.22 + ((66 - tailCutAbv) / 10) * 0.26; // 0.22 at 66% -> 0.48 at 56%
  const washPpm = Math.round(maltPpm * 0.62);
  const newMakePpm = Math.round(maltPpm * cutCaptureRatio);
  const bottledPpm = Math.round(newMakePpm * 0.72);

  return (
    <svg
      viewBox="0 0 560 198"
      role="img"
      aria-label={t('증류 컷 포인트와 페놀 감쇠 경로', 'Distillation cut points and phenol attenuation path', '蒸留カットポイントとフェノール推移')}
    >
      <rect x="8" y="6" width="544" height="186" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" strokeWidth="1" />

      {/* Title strip */}
      <text x="24" y="26" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
        {t('2차 증류 컷 포인트 (78% → 50% ABV)', 'Spirit Run Cut Timeline (78% → 50% ABV)', '再留カットポイント（78% → 50% ABV）')}
      </text>
      <text x="536" y="26" textAnchor="end" fontSize="11" fontWeight="600" fill="var(--accent-warm)">
        {t(`후류 컷: ${tailCutAbv}% ABV`, `Tail cut: ${tailCutAbv}% ABV`, `後留カット：${tailCutAbv}% ABV`)}
      </text>

      {/* Three zones bar */}
      <rect x={xStart} y="38" width={headX - xStart} height="34" rx="5" fill="var(--surface-strong)" stroke="var(--node-stroke)" />
      <rect x={headX} y="38" width={tailX - headX} height="34" fill="var(--wash)" stroke="var(--ink)" strokeWidth="1.6" />
      <rect x={tailX} y="38" width={xEnd - tailX} height="34" rx="5" fill="var(--accent-warm-soft)" stroke="var(--accent-warm)" strokeDasharray="3 2" />

      {/* Phenol curve rising sharply toward late feints */}
      <path
        d={`M ${xStart} 70 C 210 69, 315 64, 388 50 C 446 40, 495 39, ${xEnd} 39`}
        fill="none"
        stroke="#c2410c"
        strokeWidth="2.2"
      />
      <circle cx={tailX} cy={Math.max(40, 70 - ((tailX - xStart) / barW) ** 2.4 * 34)} r="4.5" fill="#ea580c" stroke="var(--node-bg)" strokeWidth="1.5" />

      {/* Zone labels */}
      <text x={(xStart + headX) / 2} y="59" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="hsl(var(--muted-foreground))">
        {t('초류', 'Heads', '初留')}
      </text>
      <text x={(headX + tailX) / 2} y="59" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
        {t('본류 (Heart · 숙성 채취)', 'Heart (Maturation Cut)', '中留（ハート・熟成用）')}
      </text>
      <text x={(tailX + xEnd) / 2} y="59" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--accent-warm)">
        {t('후류', 'Feints', '後留')}
      </text>

      {/* Cut markers */}
      <line x1={headX} y1="34" x2={headX} y2="82" stroke="var(--edge-stroke)" strokeDasharray="2 2" />
      <line x1={tailX} y1="34" x2={tailX} y2="86" stroke="var(--ink)" strokeWidth="2" />
      <text x={headX} y="94" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">72%</text>
      <text x={tailX} y="97" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--ink)">
        {tailCutAbv}
        %
      </text>
      <text x={xEnd} y="94" textAnchor="end" fontSize="10" fill="hsl(var(--muted-foreground))">
        {t('페놀 농도 곡선 ↑', 'Phenol curve ↑', 'フェノール曲線 ↑')}
      </text>

      {/* 4-stage ppm attenuation flow */}
      <line x1="24" y1="112" x2="536" y2="112" stroke="var(--node-stroke)" />
      {[
        { x: 24, label: t('건조 맥아', 'Kilned Malt', '乾燥麦芽'), val: `${maltPpm} ppm`, sub: t('원점 측정', 'Baseline', '起点測定'), active: false },
        { x: 156, label: t('당화·발효 후', 'Post-Mash', '糖化・発酵後'), val: `~${washPpm} ppm`, sub: t('드래프 잔류', 'Draff loss', '粕に残留'), active: false },
        { x: 288, label: t('뉴메이크', 'New Make', 'ニューメイク'), val: `~${newMakePpm} ppm`, sub: t('후류 컷 결정', 'Cut capture', 'カット依存'), active: true },
        { x: 420, label: t('병입 잔존', 'In Bottle', '瓶詰め残存'), val: `~${bottledPpm} ppm`, sub: t('숯 흡착·산화', 'Char & age', '炭吸着・酸化'), active: false },
      ].map((step, i) => (
        <g key={step.label}>
          <rect
            x={step.x}
            y="124"
            width="116"
            height="54"
            rx="8"
            fill={step.active ? 'var(--wash)' : 'var(--surface)'}
            stroke={step.active ? 'var(--ink)' : 'var(--node-stroke)'}
            strokeWidth={step.active ? 1.5 : 1}
          />
          <text x={step.x + 58} y="140" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">{step.label}</text>
          <text x={step.x + 58} y="157" textAnchor="middle" fontSize="13" fontWeight="700" fill={step.active ? 'var(--ink-strong)' : 'var(--ink)'}>{step.val}</text>
          <text x={step.x + 58} y="171" textAnchor="middle" fontSize="9.5" fill="hsl(var(--muted-foreground))">{step.sub}</text>
          {i < 3 && (
            <path d={`M ${step.x + 119} 151 L ${step.x + 129} 151`} stroke="var(--edge-stroke)" strokeWidth="1.6" />
          )}
          {i < 3 && (
            <polygon points={`${step.x + 127},147 ${step.x + 133},151 ${step.x + 127},155`} fill="var(--edge-stroke)" />
          )}
        </g>
      ))}
    </svg>
  );
}

export function CaskBlendSvg({
  locale,
  sameDistillery,
  isGrainB,
  percentB,
  categoryName,
  legalAge,
}: {
  locale: Locale;
  sameDistillery: boolean;
  isGrainB: boolean;
  percentB: number;
  categoryName: string;
  legalAge: number;
}) {
  const t = translator(locale);
  const percentA = 100 - percentB;
  const barX = 48;
  const barW = 464;
  const wA = (barW * percentA) / 100;
  const wB = barW - wA;
  const activeA = percentA > 0;
  const activeB = percentB > 0;

  return (
    <svg
      viewBox="0 0 560 190"
      role="img"
      aria-label={t('오크통 배합 비율 및 스카치 법정 분류 도식', 'Cask blending proportion and legal Scotch category diagram', '樽ブレンド比率とスコッチ法定分類図')}
    >
      <rect x="8" y="8" width="544" height="174" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" />

      {/* Cask A card */}
      <g opacity={activeA ? 1 : 0.42}>
        <rect x="28" y="22" width="210" height="66" rx="9" fill="var(--wash)" stroke="var(--ink)" strokeWidth={activeA ? 1.5 : 1} />
        {/* Stylized oak barrel icon */}
        <ellipse cx="56" cy="55" rx="16" ry="21" fill="#b45309" opacity="0.22" stroke="#9a3412" strokeWidth="1.5" />
        <line x1="42" y1="45" x2="70" y2="45" stroke="#9a3412" strokeWidth="1.4" />
        <line x1="42" y1="65" x2="70" y2="65" stroke="#9a3412" strokeWidth="1.4" />
        <text x="84" y="42" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
          {t('캐스크 A · 증류소 1', 'Cask A · Distillery 1', '樽A・蒸留所1')}
        </text>
        <text x="84" y="59" fontSize="11" fill="var(--ink)">
          {t('12년 싱글 몰트', '12 yr Single Malt', '12年 シングルモルト')}
        </text>
        <text x="84" y="75" fontSize="12" fontWeight="700" fill="var(--ink-strong)">
          {percentA}
          %
        </text>
      </g>

      {/* Plus badge */}
      <circle cx="280" cy="55" r="14" fill="var(--surface-strong)" stroke="var(--node-stroke)" />
      <text x="280" y="60" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--ink)">+</text>

      {/* Cask B card */}
      <g opacity={activeB ? 1 : 0.42}>
        <rect
          x="322"
          y="22"
          width="210"
          height="66"
          rx="9"
          fill={isGrainB ? 'var(--accent-cool-soft)' : 'var(--accent-warm-soft)'}
          stroke={isGrainB ? 'var(--accent-cool)' : 'var(--accent-warm)'}
          strokeWidth={activeB ? 1.5 : 1}
        />
        <ellipse
          cx="350"
          cy="55"
          rx="16"
          ry="21"
          fill={isGrainB ? 'var(--accent-cool)' : '#d97706'}
          opacity="0.22"
          stroke={isGrainB ? 'var(--accent-cool)' : '#b45309'}
          strokeWidth="1.5"
        />
        <line x1="336" y1="45" x2="364" y2="45" stroke={isGrainB ? 'var(--accent-cool)' : '#b45309'} strokeWidth="1.4" />
        <line x1="336" y1="65" x2="364" y2="65" stroke={isGrainB ? 'var(--accent-cool)' : '#b45309'} strokeWidth="1.4" />
        <text x="378" y="42" fontSize="11.5" fontWeight="700" fill={isGrainB ? 'var(--accent-cool)' : 'var(--ink-strong)'}>
          {sameDistillery
            ? t('캐스크 B · 증류소 1 (동일)', 'Cask B · Same Distillery', '樽B・同じ蒸留所')
            : t('캐스크 B · 증류소 2 (별도)', 'Cask B · Distillery 2', '樽B・別の蒸留所')}
        </text>
        <text x="378" y="59" fontSize="11" fill="hsl(var(--muted-foreground))">
          {isGrainB
            ? t('18년 싱글 그레인', '18 yr Single Grain', '18年 シングルグレーン')
            : t('18년 싱글 몰트', '18 yr Single Malt', '18年 シングルモルト')}
        </text>
        <text x="378" y="75" fontSize="12" fontWeight="700" fill={isGrainB ? 'var(--accent-cool)' : 'var(--accent-warm)'}>
          {percentB}
          %
        </text>
      </g>

      {/* Vatting bar */}
      <rect x={barX} y="106" width={barW} height="24" rx="6" fill="var(--surface-strong)" />
      {wA > 0 && (
        <rect
          x={barX}
          y="106"
          width={wA}
          height="24"
          rx={wB === 0 ? 6 : 4}
          fill="#c2410c"
          opacity="0.86"
        />
      )}
      {wB > 0 && (
        <rect
          x={barX + wA}
          y="106"
          width={wB}
          height="24"
          rx={wA === 0 ? 6 : 4}
          fill={isGrainB ? 'var(--accent-cool)' : '#d97706'}
          opacity="0.86"
        />
      )}
      {wA > 54 && (
        <text x={barX + wA / 2} y="122" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
          {t(`12년 ${percentA}%`, `12yr ${percentA}%`, `12年 ${percentA}%`)}
        </text>
      )}
      {wB > 54 && (
        <text x={barX + wA + wB / 2} y="122" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
          {t(`18년 ${percentB}%`, `18yr ${percentB}%`, `18年 ${percentB}%`)}
        </text>
      )}

      {/* Statutory classification footer strip */}
      <rect x="48" y="140" width="464" height="30" rx="7" fill="var(--surface)" stroke="var(--node-stroke)" />
      <text x="64" y="159" fontSize="11" fontWeight="600" fill="hsl(var(--muted-foreground))">
        SWR 2009
      </text>
      <text x="280" y="159" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--ink-strong)">
        {categoryName}
        {' · '}
        {legalAge}
        {t('년', ' Years Old', '年')}
      </text>
      <text x="498" y="159" textAnchor="end" fontSize="10.5" fill="var(--ink)">
        {percentA > 0 && percentB > 0
          ? t('최소 연수 원칙', 'Youngest-cask rule', '最年少原酒基準')
          : t('단일 통 원액', 'Single cask', '単一樽原酒')}
      </text>
    </svg>
  );
}

export function OakStaveCrossSectionSvg({
  locale,
  species,
  charLevel,
  history,
}: {
  locale: Locale;
  species: OakSpecies;
  charLevel: number;
  history: CaskHistory;
}) {
  const uid = useId().replace(/:/g, '');
  const t = translator(locale);

  const charW = 14 + charLevel * 10; // Char #1 -> 24px ... Char #4 -> 54px
  const redW = 24 + charLevel * 8;
  const toastW = 68;
  const startX = 136;
  const charEnd = startX + charW;
  const redEnd = charEnd + redW;
  const toastEnd = redEnd + toastW;
  const rawEnd = 532;

  const spiritTint = history === 'px'
    ? '#7c2d12'
    : history === 'oloroso'
      ? '#9a3412'
      : history === 'bourbon'
        ? '#d97706'
        : '#f59e0b';

  const spiritOpacity = history === 'refill' ? 0.28 : 0.62;
  const poreCount = species === 'mizunara' ? 9 : species === 'european' ? 6 : 3;
  const poreRows = Array.from({ length: poreCount }, (_, i) => i);
  const liquidGradId = `liq-${uid}`;
  const redGradId = `red-${uid}`;

  return (
    <svg
      viewBox="0 0 560 198"
      role="img"
      aria-label={t('오크 통판 단면과 열처리 층위 도식', 'Oak stave cross-section showing char, red, and toast layers', 'オーク樽材の断面と熱処理層図')}
    >
      <defs>
        <linearGradient id={liquidGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={spiritTint} stopOpacity={spiritOpacity * 0.65} />
          <stop offset="100%" stopColor={spiritTint} stopOpacity={spiritOpacity} />
        </linearGradient>
        <linearGradient id={redGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#991b1b" />
          <stop offset="55%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>

      <rect x="8" y="8" width="544" height="182" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" />

      {/* Whisky liquid side (left) */}
      <rect x="24" y="36" width="112" height="104" rx="6" fill={`url(#${liquidGradId})`} stroke="var(--wash-border)" />
      <text x="80" y="76" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
        {t('숙성 원액', 'Maturing Spirit', '熟成原酒')}
      </text>
      <text x="80" y="95" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
        {history === 'bourbon'
          ? 'Ex-Bourbon'
          : history === 'oloroso'
            ? 'Oloroso Sherry'
            : history === 'px'
              ? 'PX Sherry'
              : t('Refill (재사용)', 'Refill Cask', 'リフィル樽')}
      </text>
      <text x="80" y="114" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--ink)">
        {t('← 추출 · 흡착 →', '← Extract · Filter →', '← 抽出・吸着 →')}
      </text>

      {/* Char layer (activated charcoal) */}
      <rect x={startX} y="36" width={charW} height="104" fill="#1c1917" />
      {/* Alligator char cracks */}
      {[52, 74, 96, 118].map((cy) => (
        <path
          key={cy}
          d={`M ${startX + 2} ${cy} L ${startX + charW * 0.65} ${cy + (charLevel >= 3 ? 5 : 2)} L ${charEnd - 2} ${cy - 2}`}
          fill="none"
          stroke="#57534e"
          strokeWidth={charLevel >= 3 ? 1.4 : 0.9}
        />
      ))}

      {/* Red Layer (caramelized wood sugars) */}
      <rect x={charEnd} y="36" width={redW} height="104" fill={`url(#${redGradId})`} />

      {/* Sherry soaking penetration tint if sherry seasoned */}
      {(history === 'oloroso' || history === 'px') && (
        <rect
          x={charEnd}
          y="36"
          width={redW + (history === 'px' ? 32 : 20)}
          height="104"
          fill="#7f1d1d"
          opacity={history === 'px' ? 0.32 : 0.2}
        />
      )}

      {/* Toasted layer (vanillin & lactones) */}
      <rect x={redEnd} y="36" width={toastW} height="104" fill="#d97706" opacity="0.52" />

      {/* Raw oak heartwood */}
      <rect x={toastEnd} y="36" width={rawEnd - toastEnd} height="104" rx="4" fill="#b45309" opacity="0.22" stroke="var(--node-stroke)" />

      {/* Wood grain / porosity lines */}
      {poreRows.map((idx) => {
        const y = 46 + (idx * 84) / Math.max(poreCount - 1, 1);
        return (
          <line
            key={`pore-${idx}`}
            x1={toastEnd + 6}
            y1={y}
            x2={rawEnd - 8}
            y2={y}
            stroke="#92400e"
            strokeWidth={species === 'mizunara' ? 1.6 : 1}
            strokeDasharray={species === 'american' ? '14 4' : species === 'european' ? '7 5' : '4 5'}
            opacity="0.55"
          />
        );
      })}

      {/* Outer stave border */}
      <rect x={startX} y="36" width={rawEnd - startX} height="104" rx="4" fill="none" stroke="var(--node-stroke)" strokeWidth="1.4" />

      {/* Layer labels below */}
      <g fontSize="10.5" textAnchor="middle">
        <text x={startX + charW / 2} y="158" fontWeight="700" fill="var(--ink-strong)">
          {`Char #${charLevel}`}
        </text>
        <text x={startX + charW / 2} y="173" fontSize="9.5" fill="hsl(var(--muted-foreground))">
          {t('숯 정제', 'Charcoal', '炭化層')}
        </text>

        <text x={charEnd + redW / 2} y="158" fontWeight="700" fill="#c2410c">
          {t('레드 레이어', 'Red Layer', 'レッド層')}
        </text>
        <text x={charEnd + redW / 2} y="173" fontSize="9.5" fill="hsl(var(--muted-foreground))">
          {t('캐러멜·색', 'Caramel', 'カラメル')}
        </text>

        <text x={redEnd + toastW / 2} y="158" fontWeight="700" fill="var(--accent-warm)">
          {t('토스트층', 'Toast', 'トースト層')}
        </text>
        <text x={redEnd + toastW / 2} y="173" fontSize="9.5" fill="hsl(var(--muted-foreground))">
          {t('바닐린·락톤', 'Vanillin', 'バニリン')}
        </text>

        <text x={(toastEnd + rawEnd) / 2} y="158" fontWeight="700" fill="var(--ink)">
          {species === 'american'
            ? t('아메리칸 오크 (치밀)', 'Q. alba (Tight)', 'アメリカン（緻密）')
            : species === 'european'
              ? t('유러피언 오크 (다공)', 'Q. robur (Porous)', 'ヨーロピアン（多孔）')
              : t('미즈나라 (매우 다공)', 'Q. mongolica (Open)', 'ミズナラ（極多孔）')}
        </text>
        <text x={(toastEnd + rawEnd) / 2} y="173" fontSize="9.5" fill="hsl(var(--muted-foreground))">
          {species === 'american'
            ? t('바닐린 · 시스-락톤', 'Vanillin · cis-lactone', 'バニリン・シスラクトン')
            : species === 'european'
              ? t('엘라지탄닌 · 스파이스', 'Ellagitannins · Spice', 'エラジタンニン')
              : t('트랜스-락톤 · 백단향', 'trans-lactone · Incense', 'トランスラクトン・白檀')}
        </text>
      </g>

      {/* Top micro header */}
      <text x="24" y="25" fontSize="11" fontWeight="700" fill="var(--ink-strong)">
        {t('오크 통판(Stave) 내부 단면 구조', 'Oak Stave Cross-Section', 'オーク樽材の内部断面')}
      </text>
      <text x="532" y="25" textAnchor="end" fontSize="10.5" fill="hsl(var(--muted-foreground))">
        {t(`직화 차링 ${charLevel === 1 ? '15초' : charLevel === 2 ? '30초' : charLevel === 3 ? '35초' : '55초'}`, `Flame char ${charLevel === 1 ? '15s' : charLevel === 2 ? '30s' : charLevel === 3 ? '35s' : '55s'}`, `直火チャー ${charLevel === 1 ? '15秒' : charLevel === 2 ? '30秒' : charLevel === 3 ? '35秒' : '55秒'}`)}
      </text>
    </svg>
  );
}

export function AngelsShareClimateSvg({
  locale,
  climate,
}: {
  locale: Locale;
  climate: ClimateZone;
}) {
  const t = translator(locale);
  const config = {
    scotland: {
      evap: t('연 ~2%', '~2%/yr', '年 約2%'),
      abvStart: '63.5%',
      abvEnd: '~52%',
      trend: 'down' as const,
      ethanolArrow: 44,
      waterArrow: 18,
      remainingLevel: 76,
      note: t('높은 습도가 수분 증발 억제 → 에탄올 우선 증발 → 도수 하락', 'High humidity retains water → ethanol escapes faster → ABV drops', '高湿が水分蒸発を抑制 → エタノール優先蒸発 → 度数低下'),
    },
    kentucky: {
      evap: t('연 4~7%', '4–7%/yr', '年 4〜7%'),
      abvStart: '62.5%',
      abvEnd: '~68%',
      trend: 'up' as const,
      ethanolArrow: 22,
      waterArrow: 48,
      remainingLevel: 60,
      note: t('고온·건조한 상층 릭하우스 → 수분 우선 증발 → 원액 농축·도수 상승', 'Hot, dry upper rickhouse → water escapes faster → ABV climbs', '高温乾燥の熟成庫上段 → 水分優先蒸発 → 濃縮・度数上昇'),
    },
    taiwan: {
      evap: t('연 8~12%+', '8–12%+/yr', '年 8〜12%以上'),
      abvStart: '63.5%',
      abvEnd: '~58–62%',
      trend: 'fast' as const,
      ethanolArrow: 46,
      waterArrow: 50,
      remainingLevel: 44,
      note: t('아열대 고온으로 수분·알코올 동시 고속 증발 → 단기 고밀도 추출', 'Subtropical heat drives rapid evaporation & fast wood extraction', '亜熱帯高温で水分・アルコール同時高速蒸発 → 短期濃密熟成'),
    },
  }[climate];

  const barrelFillH = config.remainingLevel;
  const barrelFillY = 128 - barrelFillH;

  return (
    <svg
      viewBox="0 0 560 162"
      role="img"
      aria-label={t('기후대별 엔젤스 셰어와 도수 변화 비교', 'Angel share evaporation and ABV shift by warehouse climate', '気候帯別エンジェルズシェアと度数推移')}
    >
      <rect x="8" y="6" width="544" height="150" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" />

      {/* Left: Barrel cross-section with evaporation plumes */}
      <rect x="34" y="54" width="120" height="76" rx="14" fill="var(--surface)" stroke="#9a3412" strokeWidth="1.8" />
      <rect x="36" y={barrelFillY} width="116" height={barrelFillH} rx="10" fill="#d97706" opacity="0.52" />

      {/* Ethanol evaporation arrow (copper) */}
      <line x1="72" y1="54" x2="72" y2={54 - config.ethanolArrow} stroke="#ea580c" strokeWidth="3.2" strokeLinecap="round" />
      <polygon points={`66,${56 - config.ethanolArrow} 72,${46 - config.ethanolArrow} 78,${56 - config.ethanolArrow}`} fill="#ea580c" />
      <text x="58" y="42" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#ea580c">EtOH</text>

      {/* Water evaporation arrow (teal) */}
      <line x1="116" y1="54" x2="116" y2={54 - config.waterArrow} stroke="var(--accent-cool)" strokeWidth="3.2" strokeLinecap="round" />
      <polygon points={`110,${56 - config.waterArrow} 116,${46 - config.waterArrow} 122,${56 - config.waterArrow}`} fill="var(--accent-cool)" />
      <text x="130" y="42" textAnchor="start" fontSize="9.5" fontWeight="700" fill="var(--accent-cool)">H₂O</text>

      <text x="94" y="144" textAnchor="middle" fontSize="10" fontWeight="600" fill="hsl(var(--muted-foreground))">
        {t(`증발률 ${config.evap}`, `Loss ${config.evap}`, `蒸発率 ${config.evap}`)}
      </text>

      {/* Right: Metrics & ABV trajectory */}
      <rect x="184" y="20" width="348" height="118" rx="9" fill="var(--surface)" stroke="var(--node-stroke)" />
      <text x="200" y="42" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
        {t('입통 도수 → 숙성 후 도수 추이', 'Entry ABV → Matured ABV Trajectory', '樽詰め度数 → 熟成後度数推移')}
      </text>

      <rect x="200" y="54" width="118" height="36" rx="7" fill="var(--node-bg)" stroke="var(--node-stroke)" />
      <text x="259" y="69" textAnchor="middle" fontSize="9.5" fill="hsl(var(--muted-foreground))">{t('입통 기준', 'Entry', '樽詰め')}</text>
      <text x="259" y="84" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">{config.abvStart}</text>

      <line x1="326" y1="72" x2="380" y2="72" stroke="var(--ink)" strokeWidth="2" />
      <polygon points="378,67 386,72 378,77" fill="var(--ink)" />

      <rect x="392" y="54" width="124" height="36" rx="7" fill="var(--wash)" stroke="var(--ink)" strokeWidth="1.4" />
      <text x="454" y="69" textAnchor="middle" fontSize="9.5" fill="hsl(var(--muted-foreground))">
        {config.trend === 'down'
          ? t('도수 하락', 'ABV Declines', '度数低下')
          : config.trend === 'up'
            ? t('도수 상승', 'ABV Climbs', '度数上昇')
            : t('고속 숙성', 'Rapid Maturity', '高速熟成')}
      </text>
      <text x="454" y="84" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink-strong)">{config.abvEnd}</text>

      <text x="200" y="114" fontSize="10.5" fill="hsl(var(--muted-foreground))">
        {config.note}
      </text>
    </svg>
  );
}

const GUAIACOL_SEEDS = [
  { id: 'g1', x: 30, bulkY: 162, surfaceY: 78 },
  { id: 'g2', x: 58, bulkY: 196, surfaceY: 82 },
  { id: 'g3', x: 88, bulkY: 148, surfaceY: 76 },
  { id: 'g4', x: 118, bulkY: 184, surfaceY: 81 },
  { id: 'g5', x: 148, bulkY: 168, surfaceY: 77 },
  { id: 'g6', x: 178, bulkY: 204, surfaceY: 83 },
  { id: 'g7', x: 206, bulkY: 152, surfaceY: 78 },
  { id: 'g8', x: 236, bulkY: 188, surfaceY: 80 },
  { id: 'g9', x: 266, bulkY: 166, surfaceY: 76 },
  { id: 'g10', x: 292, bulkY: 198, surfaceY: 82 },
] as const;

const ETHANOL_CLUSTERS = [
  { id: 'e1', cx: 64, cy: 176, r: 22 },
  { id: 'e2', cx: 138, cy: 170, r: 24 },
  { id: 'e3', cx: 214, cy: 174, r: 22 },
  { id: 'e4', cx: 278, cy: 182, r: 20 },
] as const;

export function DilutionMolecularSvg({
  locale,
  waterMl,
  abv,
  surfaceIndex,
}: {
  locale: Locale;
  waterMl: number;
  abv: number;
  surfaceIndex: number;
}) {
  const uid = useId().replace(/:/g, '');
  const t = translator(locale);

  // Migration fraction 0..1 driven directly by guaiacolSurfaceIndex (18..94)
  const migration = Math.max(0, Math.min(1, (surfaceIndex - 18) / (94 - 18)));
  const liquidLevelFrac = Math.min(0.88, 0.38 + (waterMl / 10) * 0.44);
  const liquidTopY = 198 - liquidLevelFrac * 86;
  const amberAlpha = Math.max(0.32, 0.88 - (waterMl / 10) * 0.42);
  const glassClipId = `glencairn-clip-${uid}`;
  const amberGradId = `amber-${uid}`;
  const waterGradId = `water-${uid}`;

  return (
    <svg
      viewBox="0 0 560 246"
      role="img"
      aria-label={t('글렌캐런 잔 희석과 구아이아콜 액면 계면 이동 분자 시뮬레이터', 'Glencairn dilution and guaiacol liquid-air interface molecular simulator', 'グレンケアン希釈とグアイアコール気液界面移動シミュレーター')}
    >
      <defs>
        <clipPath id={glassClipId}>
          <path d="M 76 44 C 78 78, 52 110, 52 152 C 52 184, 72 198, 102 198 C 132 198, 152 184, 152 152 C 152 110, 126 78, 128 44 Z" />
        </clipPath>
        <linearGradient id={amberGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity={amberAlpha * 0.85} />
          <stop offset="100%" stopColor="#9a3412" stopOpacity={amberAlpha} />
        </linearGradient>
        <linearGradient id={waterGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--accent-cool)" stopOpacity="0.08" />
          <stop offset="100%" stopColor="var(--accent-cool)" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* Left panel: Glencairn glass */}
      <rect x="8" y="8" width="188" height="230" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" />
      <text x="102" y="28" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink-strong)">
        {t('글렌캐런 잔', 'Glencairn Glass', 'グレンケアングラス')}
      </text>

      {/* Aroma vapor waves rising out of tulip rim */}
      {[88, 102, 116].map((vx, idx) => (
        <path
          key={vx}
          d={`M ${vx} ${liquidTopY - 6} Q ${vx + (idx % 2 === 0 ? -7 : 7)} ${(liquidTopY + 34) / 2} ${vx} 38`}
          fill="none"
          stroke="#ea580c"
          strokeWidth={1.2 + migration * 1.3}
          strokeDasharray="4 4"
          opacity={0.18 + migration * 0.72}
        />
      ))}

      {/* Liquid inside clipped Glencairn bowl */}
      <g clipPath={`url(#${glassClipId})`}>
        <rect x="44" y={liquidTopY} width="116" height={204 - liquidTopY} fill={`url(#${amberGradId})`} />
        <ellipse cx="102" cy={liquidTopY} rx="46" ry="5" fill="#fef3c7" opacity="0.45" />
      </g>

      {/* Glencairn glass outline & thick base */}
      <path
        d="M 76 44 C 78 78, 52 110, 52 152 C 52 184, 72 198, 102 198 C 132 198, 152 184, 152 152 C 152 110, 126 78, 128 44"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.65"
      />
      <ellipse cx="102" cy="44" rx="26" ry="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" opacity="0.55" />
      <path d="M 86 198 L 78 214 L 126 214 L 118 198 Z" fill="var(--surface-strong)" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
      <path d="M 66 124 Q 60 156 74 182" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" opacity="0.32" />

      <text x="102" y="230" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
        {abv.toFixed(1)}
        % ABV ·
        {' '}
        {(10 + waterMl).toFixed(1)}
        {' '}
        mL
      </text>

      {/* Right panel: Molecular interface simulation */}
      <rect x="208" y="8" width="344" height="230" rx="10" fill="var(--node-bg)" stroke="var(--node-stroke)" />
      <text x="222" y="28" fontSize="11" fontWeight="700" fill="var(--ink-strong)">
        {t('액체-공기 계면 구아이아콜 분자 분포', 'Liquid–Air Interface · Guaiacol Distribution', '気液界面・グアイアコール分子分布')}
      </text>

      {/* Headspace (Air) */}
      <rect x="220" y="38" width="320" height="42" rx="6" fill="var(--surface)" />
      <text x="532" y="53" textAnchor="end" fontSize="9.5" fill="hsl(var(--muted-foreground))">
        {t('헤드스페이스 (공기)', 'Headspace (Air)', 'ヘッドスペース（空気）')}
      </text>

      {/* Bulk liquid */}
      <rect x="220" y="80" width="320" height="134" rx="6" fill={`url(#${waterGradId})`} />
      <line x1="220" y1="80" x2="540" y2="80" stroke="var(--accent-cool)" strokeWidth="1.8" strokeDasharray="5 3" />
      <text x="532" y="206" textAnchor="end" fontSize="9.5" fill="hsl(var(--muted-foreground))">
        {t('액체 내부 (Bulk)', 'Bulk Liquid', '液中（バルク）')}
      </text>

      {/* Bulk ethanol clusters (prominent at high ABV, dissolving as water increases) */}
      {ETHANOL_CLUSTERS.map((cl) => (
        <circle
          key={cl.id}
          cx={220 + cl.cx}
          cy={cl.cy}
          r={cl.r * (1.05 - migration * 0.35)}
          fill="var(--accent-cool)"
          opacity={0.28 * (1 - migration * 0.72)}
          stroke="var(--accent-cool)"
          strokeWidth="1"
          strokeDasharray="3 2"
        />
      ))}

      {/* Aroma release arrows into headspace */}
      {[252, 304, 356, 408, 460, 504].map((ax) => {
        const arrowLen = 10 + migration * 22;
        return (
          <g key={ax} opacity={0.14 + migration * 0.84}>
            <line x1={ax} y1="76" x2={ax} y2={76 - arrowLen} stroke="#ea580c" strokeWidth={1.3 + migration * 1.1} strokeLinecap="round" />
            <polygon points={`${ax - 3.5},${78 - arrowLen} ${ax},${72 - arrowLen} ${ax + 3.5},${78 - arrowLen}`} fill="#ea580c" />
          </g>
        );
      })}

      {/* Amphipathic Guaiacol molecules migrating from bulk -> interface */}
      {GUAIACOL_SEEDS.map((m, idx) => {
        const stagger = ((idx % 3) - 1) * 0.08;
        const localM = Math.max(0, Math.min(1, migration + stagger * (1 - Math.abs(migration - 0.5) * 2)));
        const cy = m.bulkY - (m.bulkY - m.surfaceY) * localM;
        const cx = 220 + m.x;
        return (
          <g key={m.id}>
            {/* Hydrophobic tail / ethanol association halo */}
            <circle cx={cx} cy={cy} r="7.5" fill="#fb923c" opacity={0.2 + localM * 0.25} />
            {/* Aromatic guaiacol core */}
            <circle cx={cx} cy={cy} r="4.4" fill="#ea580c" stroke="#fff7ed" strokeWidth="1.1" />
          </g>
        );
      })}

      {/* Legend */}
      <g fontSize="9.5" fill="hsl(var(--muted-foreground))">
        <circle cx="228" cy="227" r="4" fill="#ea580c" />
        <text x="236" y="230">{t('구아이아콜(스모크)', 'Guaiacol', 'グアイアコール')}</text>

        <circle cx="342" cy="227" r="4.5" fill="var(--accent-cool)" opacity="0.45" stroke="var(--accent-cool)" strokeWidth="1" />
        <text x="351" y="230">{t('에탄올 클러스터', 'Ethanol cluster', 'エタノール集団')}</text>

        <text x="538" y="230" textAnchor="end" fontWeight="700" fill="var(--ink)">
          {t(`계면 지수 ${surfaceIndex}/100`, `Surface ${surfaceIndex}/100`, `界面指数 ${surfaceIndex}/100`)}
        </text>
      </g>
    </svg>
  );
}
