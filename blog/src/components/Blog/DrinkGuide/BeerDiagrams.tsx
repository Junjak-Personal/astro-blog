import type { Locale } from '../../../i18n/types';
import { useId } from 'react';
import { translator } from './translate';

export type GlassStyle = 'weizen' | 'tulip' | 'pilsner' | 'pint' | 'ipa';

export function MashingCurveSvg({
  temp,
  betaAt,
  alphaAt,
  locale,
}: {
  temp: number;
  betaAt: (c: number) => number;
  alphaAt: (c: number) => number;
  locale: Locale;
}) {
  const t = translator(locale);
  const svgId = useId();
  const minT = 55;
  const maxT = 76;
  const x0 = 48;
  const x1 = 508;
  const yTop = 58;
  const yBottom = 186;

  const toX = (c: number) => x0 + ((c - minT) / (maxT - minT)) * (x1 - x0);
  const toY = (pct: number) => yBottom - (pct / 100) * (yBottom - yTop);

  const temps = Array.from({ length: 43 }, (_, idx) => minT + idx * 0.5);
  const betaPts = temps.map((c) => `${toX(c).toFixed(1)},${toY(betaAt(c)).toFixed(1)}`).join(' ');
  const alphaPts = temps.map((c) => `${toX(c).toFixed(1)},${toY(alphaAt(c)).toFixed(1)}`).join(' ');

  const betaArea = `M${toX(minT).toFixed(1)},${yBottom} L${temps.map((c) => `${toX(c).toFixed(1)},${toY(betaAt(c)).toFixed(1)}`).join(' L')} L${toX(maxT).toFixed(1)},${yBottom} Z`;
  const alphaArea = `M${toX(minT).toFixed(1)},${yBottom} L${temps.map((c) => `${toX(c).toFixed(1)},${toY(alphaAt(c)).toFixed(1)}`).join(' L')} L${toX(maxT).toFixed(1)},${yBottom} Z`;

  const curX = toX(temp);
  const curBeta = betaAt(temp);
  const curAlpha = alphaAt(temp);

  const flowSteps = [
    t('제맥', 'Malting', '製麦'),
    t('분쇄', 'Milling', '粉砕'),
    t('당화 60–72℃', 'Mashing 60–72°C', '糖化 60–72℃'),
    t('자비·홉 100℃', 'Boil 100°C', '煮沸 100℃'),
    t('발효·숙성', 'Ferment', '発酵・熟成'),
  ];

  const ticks = [55, 60, 65, 70, 75];

  return (
    <svg viewBox="0 0 540 226" role="img" aria-label={t('당화 온도별 효소 활성 곡선', 'Mashing enzyme activity curves by temperature', '糖化温度別の酵素活性曲線')}>
      <defs>
        <linearGradient id={`${svgId}-beta`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-cool)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--accent-cool)" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient id={`${svgId}-alpha`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-warm)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--accent-warm)" stopOpacity="0.03" />
        </linearGradient>
      </defs>

      {/* Compact brewing flow header */}
      <g>
        {flowSteps.map((label, idx) => {
          const w = 94;
          const gap = 10;
          const sx = 16 + idx * (w + gap);
          const active = idx === 2;
          return (
            <g key={label}>
              <rect
                x={sx}
                y="8"
                width={w}
                height="24"
                rx="7"
                fill={active ? 'var(--wash)' : 'var(--node-bg)'}
                stroke={active ? 'var(--ink)' : 'var(--node-stroke)'}
                strokeWidth={active ? '1.6' : '1'}
              />
              <text
                x={sx + w / 2}
                y="24"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight={active ? '700' : '500'}
                fill={active ? 'var(--ink-strong)' : 'currentColor'}
                opacity={active ? '1' : '0.78'}
              >
                {label}
              </text>
              {idx < flowSteps.length - 1 && (
                <path
                  d={`M${sx + w + 2} 20 H${sx + w + gap - 2}`}
                  stroke="var(--edge-stroke)"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              )}
            </g>
          );
        })}
      </g>

      {/* Optimal zone backdrops */}
      <rect x={toX(60)} y={yTop} width={toX(65) - toX(60)} height={yBottom - yTop} fill="var(--accent-cool)" opacity="0.07" rx="4" />
      <rect x={toX(68)} y={yTop} width={toX(72) - toX(68)} height={yBottom - yTop} fill="var(--accent-warm)" opacity="0.07" rx="4" />
      <rect x={toX(74)} y={yTop} width={toX(76) - toX(74)} height={yBottom - yTop} fill="var(--edge-stroke)" opacity="0.14" rx="3" />

      {/* Horizontal gridlines */}
      {[25, 50, 75, 100].map((pct) => (
        <g key={pct}>
          <line x1={x0} y1={toY(pct)} x2={x1} y2={toY(pct)} stroke="var(--node-stroke)" strokeDasharray="3 4" strokeWidth="1" />
          <text x={x0 - 8} y={toY(pct) + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.55">
            {pct}
            %
          </text>
        </g>
      ))}

      {/* Zone top labels */}
      <text x={toX(62.5)} y={yTop - 6} textAnchor="middle" fontSize="10.5" fontWeight="650" fill="var(--accent-cool)">
        {t('β-아밀라아제 (60–65℃)', 'β-Amylase (60–65°C)', 'β-アミラーゼ (60–65℃)')}
      </text>
      <text x={toX(70)} y={yTop - 6} textAnchor="middle" fontSize="10.5" fontWeight="650" fill="var(--accent-warm)">
        {t('α-아밀라아제 (68–72℃)', 'α-Amylase (68–72°C)', 'α-アミラーゼ (68–72℃)')}
      </text>
      <text x={toX(75)} y={yTop + 14} textAnchor="middle" fontSize="9" fontWeight="600" fill="currentColor" opacity="0.6">
        {t('매시아웃', 'Mash-out', '停止')}
      </text>

      {/* Area fills & curves */}
      <path d={betaArea} fill={`url(#${svgId}-beta)`} />
      <path d={alphaArea} fill={`url(#${svgId}-alpha)`} />
      <polyline fill="none" stroke="var(--accent-cool)" strokeWidth="2.6" strokeLinejoin="round" points={betaPts} />
      <polyline fill="none" stroke="var(--accent-warm)" strokeWidth="2.6" strokeLinejoin="round" points={alphaPts} />

      {/* X-axis */}
      <line x1={x0} y1={yBottom} x2={x1} y2={yBottom} stroke="var(--edge-stroke)" strokeWidth="1.2" />
      {ticks.map((c) => (
        <g key={c}>
          <line x1={toX(c)} y1={yBottom} x2={toX(c)} y2={yBottom + 5} stroke="var(--edge-stroke)" strokeWidth="1.2" />
          <text x={toX(c)} y={yBottom + 18} textAnchor="middle" fontSize="10.5" fill="currentColor" opacity="0.72">
            {c}
            ℃
          </text>
        </g>
      ))}

      {/* Active temperature cursor */}
      <line x1={curX} y1={yTop - 2} x2={curX} y2={yBottom} stroke="var(--ink)" strokeWidth="1.8" strokeDasharray="4 3" />
      <circle cx={curX} cy={toY(curBeta)} r="5.5" fill="var(--node-bg)" stroke="var(--accent-cool)" strokeWidth="2.6" />
      <circle cx={curX} cy={toY(curAlpha)} r="5.5" fill="var(--node-bg)" stroke="var(--accent-warm)" strokeWidth="2.6" />

      {/* Temperature pill on axis */}
      <rect
        x={Math.max(x0, Math.min(x1 - 46, curX - 23))}
        y={yBottom + 21}
        width="46"
        height="18"
        rx="9"
        fill="var(--wash)"
        stroke="var(--ink)"
        strokeWidth="1.2"
      />
      <text
        x={Math.max(x0 + 23, Math.min(x1 - 23, curX))}
        y={yBottom + 33.5}
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="700"
        fill="var(--ink-strong)"
      >
        {temp}
        ℃
      </text>
    </svg>
  );
}

export function BeerGlassSvg({
  style,
  colorTop,
  colorBottom,
  foamColor = '#fbf4e2',
  hazy = false,
  nitro = false,
  size = 'md',
}: {
  style: GlassStyle;
  colorTop: string;
  colorBottom: string;
  foamColor?: string;
  hazy?: boolean;
  nitro?: boolean;
  size?: 'sm' | 'md';
}) {
  const svgId = useId();
  const width = size === 'sm' ? 62 : 84;
  const height = size === 'sm' ? 86 : 116;

  const shapes: Record<GlassStyle, { outline: string; clip: string; foamY: number; foamH: number; liquidTop: number }> = {
    weizen: {
      outline: 'M26 10 C23 26 24 44 33 66 C36 74 33 96 29 112 L61 112 C57 96 54 74 57 66 C66 44 67 26 64 10 Z',
      clip: 'M28 13 C25 27 26 44 35 66 C38 74 35 95 31 109 L59 109 C55 95 52 74 55 66 C64 44 65 27 62 13 Z',
      foamY: 10,
      foamH: 19,
      liquidTop: 26,
    },
    tulip: {
      outline: 'M25 12 C28 18 28 24 23 36 C17 52 24 72 41 78 L41 103 L28 110 L62 110 L49 103 L49 78 C66 72 73 52 67 36 C62 24 62 18 65 12 Z',
      clip: 'M27 14 C29 19 30 24 25 36 C19 51 26 69 43 75 L47 75 C64 69 71 51 65 36 C60 24 61 19 63 14 Z',
      foamY: 12,
      foamH: 14,
      liquidTop: 24,
    },
    pilsner: {
      outline: 'M24 10 L35 104 Q36 111 45 111 Q54 111 55 104 L66 10 Z',
      clip: 'M26 13 L37 103 Q38 108 45 108 Q52 108 53 103 L64 13 Z',
      foamY: 11,
      foamH: 14,
      liquidTop: 23,
    },
    pint: {
      outline: 'M22 10 L21 26 C21 31 24 34 25 39 L30 110 L60 110 L65 39 C66 34 69 31 69 26 L68 10 Z',
      clip: 'M24 13 L23 26 C23 30 26 34 27 39 L32 107 L58 107 L63 39 C64 34 67 30 67 26 L66 13 Z',
      foamY: 11,
      foamH: nitro ? 18 : 13,
      liquidTop: nitro ? 27 : 22,
    },
    ipa: {
      outline: 'M25 10 C20 34 21 56 34 72 C36 77 33 83 36 89 C33 95 36 103 33 111 L57 111 C54 103 57 95 54 89 C57 83 54 77 56 72 C69 56 70 34 65 10 Z',
      clip: 'M27 13 C22 34 23 55 36 71 C38 77 35 83 38 89 C35 95 38 102 35 108 L55 108 C52 102 55 95 52 89 C55 83 52 77 54 71 C67 55 68 34 63 13 Z',
      foamY: 11,
      foamH: 14,
      liquidTop: 23,
    },
  };

  const s = shapes[style];
  const bubbles = [
    { cx: 38, cy: 46, r: 1.5 },
    { cx: 51, cy: 58, r: 1.2 },
    { cx: 43, cy: 70, r: 1.8 },
    { cx: 49, cy: 40, r: 1.1 },
    { cx: 41, cy: 84, r: 1.4 },
    { cx: 47, cy: 92, r: 1.1 },
  ];

  return (
    <svg width={width} height={height} viewBox="0 0 90 120" aria-hidden="true">
      <defs>
        <linearGradient id={`${svgId}-liq`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colorTop} />
          <stop offset="100%" stopColor={colorBottom} />
        </linearGradient>
        <linearGradient id={`${svgId}-shine`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${svgId}-clip`}>
          <path d={s.clip} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${svgId}-clip)`}>
        <rect x="14" y={s.liquidTop} width="62" height="92" fill={`url(#${svgId}-liq)`} />
        {hazy && (
          <rect x="14" y={s.liquidTop} width="62" height="92" fill="#fff7d6" opacity="0.24" />
        )}
        <rect x="14" y={s.foamY} width="62" height={s.foamH} fill={foamColor} />
        <ellipse cx="45" cy={s.foamY + s.foamH} rx="26" ry="3.2" fill={foamColor} opacity="0.88" />
        {nitro && (
          <>
            <line x1="29" y1="36" x2="31" y2="86" stroke="#e8cfa0" strokeWidth="1.2" strokeDasharray="2 4" opacity="0.45" />
            <line x1="61" y1="36" x2="59" y2="86" stroke="#e8cfa0" strokeWidth="1.2" strokeDasharray="2 4" opacity="0.45" />
          </>
        )}
        {!nitro && bubbles.map((b) => (
          <circle key={`${b.cx}-${b.cy}`} cx={b.cx} cy={b.cy} r={b.r} fill="#ffffff" opacity={hazy ? '0.26' : '0.5'} />
        ))}
        <rect x="27" y="18" width="9" height="84" rx="4" fill={`url(#${svgId}-shine)`} />
      </g>

      <path d={s.outline} fill="none" stroke="currentColor" strokeWidth="1.9" opacity="0.62" strokeLinejoin="round" />
    </svg>
  );
}

export function HydrometerSvg({
  ogPoints,
  fgPoints,
  abv,
  aa,
  locale,
}: {
  ogPoints: number;
  fgPoints: number;
  abv: number;
  aa: number;
  locale: Locale;
}) {
  const t = translator(locale);
  const svgId = useId();
  const liquidTop = 70;
  const jarBottom = 188;

  // Higher gravity = denser wort = hydrometer floats HIGHER (smaller Y)
  const stemYOffset = (pts: number) => {
    const ratio = (pts - 0) / 115; // 0..1
    return 24 - ratio * 52; // floats higher as pts increases
  };

  const renderJar = (cx: number, pts: number, label: string, sub: string, liquidGradId: string, showBubbles: boolean) => {
    const shift = stemYOffset(pts);
    const sgText = (1 + pts / 1000).toFixed(3);
    const plato = (pts / 4).toFixed(1);
    return (
      <g transform={`translate(${cx}, 0)`}>
        <text x="64" y="17" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink-strong)">
          {label}
        </text>
        <text x="64" y="31" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.66">
          {sub}
        </text>

        {/* Graduated cylinder liquid */}
        <rect x="28" y={liquidTop} width="72" height={jarBottom - liquidTop} rx="4" fill={`url(#${liquidGradId})`} />
        <ellipse cx="64" cy={liquidTop} rx="36" ry="3.5" fill="var(--ink)" opacity="0.22" />

        {/* Subtle bubbles in FG jar */}
        {showBubbles && [40, 52, 76, 86, 46, 80].map((bx, idx) => (
          <circle key={bx} cx={bx} cy={88 + idx * 14} r={1.3 + (idx % 2) * 0.6} fill="#ffffff" opacity="0.5" />
        ))}

        {/* Floating hydrometer */}
        <g style={{ transform: `translateY(${shift.toFixed(1)}px)`, transition: 'transform 200ms ease' }}>
          {/* Paper calibrated stem */}
          <rect x="59.5" y="42" width="9" height="62" rx="4" fill="var(--node-bg)" stroke="var(--ink-strong)" strokeWidth="1.3" />
          {[50, 58, 66, 74, 82, 90, 98].map((ty) => (
            <line key={ty} x1="60.5" y1={ty} x2={ty % 16 === 2 ? 67.5 : 65} y2={ty} stroke="var(--ink-strong)" strokeWidth="1" opacity="0.7" />
          ))}
          {/* Float chamber */}
          <path d="M59.5 102 C53 108 53 128 57 136 L71 136 C75 128 75 108 68.5 102 Z" fill="var(--node-bg)" stroke="var(--ink-strong)" strokeWidth="1.4" opacity="0.95" />
          {/* Weighted shot bulb */}
          <path d="M57 136 C57 146 60 151 64 151 C68 151 71 146 71 136 Z" fill="var(--ink-strong)" />
        </g>

        {/* Meniscus reading line */}
        <line x1="22" y1={liquidTop} x2="108" y2={liquidTop} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 2" />
        <rect x="106" y={liquidTop - 10} width="46" height="20" rx="6" fill="var(--wash)" stroke="var(--ink)" strokeWidth="1.2" />
        <text x="129" y={liquidTop + 4} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--ink-strong)">
          {sgText}
        </text>

        {/* Cylinder glass outline & base */}
        <path d="M26 42 L26 186 Q26 191 32 191 L96 191 Q102 191 102 186 L102 42" fill="none" stroke="currentColor" strokeWidth="1.8" opacity="0.6" />
        <rect x="18" y="191" width="92" height="5" rx="2.5" fill="currentColor" opacity="0.28" />
        <text x="64" y="210" textAnchor="middle" fontSize="10.5" fill="currentColor" opacity="0.72">
          ≈
          {' '}
          {plato}
          °P
        </text>
      </g>
    );
  };

  return (
    <svg viewBox="0 0 540 218" role="img" aria-label={t('초기 비중과 최종 비중 부력 비중계 비교', 'Hydrometer buoyancy comparison between OG and FG', '初期比重と最終比重の浮力比重計比較')}>
      <defs>
        <linearGradient id={`${svgId}-og`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d97706" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#92400e" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id={`${svgId}-fg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#b45309" stopOpacity="0.48" />
        </linearGradient>
      </defs>

      {renderJar(20, ogPoints, t('발효 전 · OG', 'Before · OG', '発酵前 · OG'), t('고밀도 당 맥즙 (높게 부양)', 'Dense wort (floats high)', '高密度麦汁（高く浮く）'), `${svgId}-og`, false)}

      {/* Center conversion indicator */}
      <g transform="translate(216, 76)">
        <rect x="0" y="0" width="108" height="82" rx="11" fill="var(--node-bg)" stroke="var(--wash-border)" strokeWidth="1.4" />
        <text x="54" y="22" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor" opacity="0.68">
          {t('효모 당 소비', 'Fermentation', '酵母の糖消費')}
        </text>
        <text x="54" y="45" textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--ink-strong)">
          {abv.toFixed(1)}
          %
        </text>
        <text x="54" y="61" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--accent-cool)">
          AA
          {' '}
          {aa.toFixed(1)}
          %
        </text>
        <text x="54" y="75" textAnchor="middle" fontSize="9.5" fill="currentColor" opacity="0.64">
          ΔSG −
          {((ogPoints - fgPoints) / 1000).toFixed(3)}
        </text>
      </g>

      {renderJar(348, fgPoints, t('발효 후 · FG', 'After · FG', '発酵後 · FG'), t('에탄올 생성 (깊게 가라앉음)', 'Ethanol lowers density', 'エタノール生成（沈む）'), `${svgId}-fg`, true)}
    </svg>
  );
}

export function HopTimingCurveSvg({
  pos,
  utilAt,
  aromaAt,
  locale,
}: {
  pos: number;
  utilAt: (p: number) => number;
  aromaAt: (p: number) => number;
  locale: Locale;
}) {
  const t = translator(locale);
  const svgId = useId();
  const x0 = 46;
  const x1 = 510;
  const yTop = 34;
  const yBottom = 166;

  const toX = (p: number) => x0 + (p / 100) * (x1 - x0);
  const toYAroma = (pct: number) => yBottom - (pct / 100) * (yBottom - yTop);
  const toYBit = (utilPct: number) => {
    const scaled = Math.min(100, (utilPct / 28) * 100);
    return yBottom - (scaled / 100) * (yBottom - yTop);
  };

  const samples = Array.from({ length: 51 }, (_, idx) => idx * 2);
  const bitPts = samples.map((p) => `${toX(p).toFixed(1)},${toYBit(utilAt(p)).toFixed(1)}`).join(' ');
  const aromaPts = samples.map((p) => `${toX(p).toFixed(1)},${toYAroma(aromaAt(p)).toFixed(1)}`).join(' ');
  const bitArea = `M${toX(0)},${yBottom} L${samples.map((p) => `${toX(p).toFixed(1)},${toYBit(utilAt(p)).toFixed(1)}`).join(' L')} L${toX(100)},${yBottom} Z`;
  const aromaArea = `M${toX(0)},${yBottom} L${samples.map((p) => `${toX(p).toFixed(1)},${toYAroma(aromaAt(p)).toFixed(1)}`).join(' L')} L${toX(100)},${yBottom} Z`;

  const curX = toX(pos);
  const curBitY = toYBit(utilAt(pos));
  const curAromaY = toYAroma(aromaAt(pos));

  const markers = [
    { p: 0, label: t('60분', '60m', '60分') },
    { p: 30, label: t('30분', '30m', '30分') },
    { p: 45, label: t('15분', '15m', '15分') },
    { p: 60, label: t('0분', '0m', '0分') },
    { p: 80, label: t('월풀 78℃', 'Whirlpool', 'ワールプール') },
    { p: 100, label: t('드라이홉', 'Dry Hop', 'ドライホップ') },
  ];

  return (
    <svg viewBox="0 0 540 202" role="img" aria-label={t('홉 투입 시점별 쓴맛 이용률과 아로마 잔존율 곡선', 'Hop bitterness utilization vs volatile aroma retention curve', 'ホップ投入時期別の苦味利用率と香り残存率曲線')}>
      <defs>
        <linearGradient id={`${svgId}-bit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-warm)" stopOpacity="0.30" />
          <stop offset="100%" stopColor="var(--accent-warm)" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={`${svgId}-aro`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-cool)" stopOpacity="0.30" />
          <stop offset="100%" stopColor="var(--accent-cool)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Cold-side shading */}
      <rect x={toX(60)} y={yTop} width={toX(80) - toX(60)} height={yBottom - yTop} fill="var(--accent-warm)" opacity="0.05" />
      <rect x={toX(80)} y={yTop} width={toX(100) - toX(80)} height={yBottom - yTop} fill="var(--accent-cool)" opacity="0.07" />

      {/* Gridlines */}
      {[25, 50, 75, 100].map((pct) => (
        <line key={pct} x1={x0} y1={toYAroma(pct)} x2={x1} y2={toYAroma(pct)} stroke="var(--node-stroke)" strokeDasharray="3 4" strokeWidth="1" />
      ))}

      {/* Legend */}
      <g transform="translate(48, 16)">
        <line x1="0" y1="0" x2="18" y2="0" stroke="var(--accent-warm)" strokeWidth="2.8" />
        <text x="24" y="4" fontSize="10.5" fontWeight="650" fill="var(--accent-warm)">
          {t('이소알파산 이용률 (쓴맛)', 'Iso-alpha Utilization (Bitter)', 'イソα酸利用率（苦味）')}
        </text>
        <line x1="215" y1="0" x2="233" y2="0" stroke="var(--accent-cool)" strokeWidth="2.8" />
        <text x="239" y="4" fontSize="10.5" fontWeight="650" fill="var(--accent-cool)">
          {t('휘발성 아로마 잔존율', 'Volatile Aroma Retention', '揮発性アロマ残存率')}
        </text>
      </g>

      {/* Curves */}
      <path d={bitArea} fill={`url(#${svgId}-bit)`} />
      <path d={aromaArea} fill={`url(#${svgId}-aro)`} />
      <polyline fill="none" stroke="var(--accent-warm)" strokeWidth="2.6" strokeLinejoin="round" points={bitPts} />
      <polyline fill="none" stroke="var(--accent-cool)" strokeWidth="2.6" strokeLinejoin="round" points={aromaPts} />

      {/* Divider at flameout (0 min) */}
      <line x1={toX(60)} y1={yTop} x2={toX(60)} y2={yBottom} stroke="var(--edge-stroke)" strokeDasharray="2 3" strokeWidth="1.1" />

      {/* X-axis */}
      <line x1={x0} y1={yBottom} x2={x1} y2={yBottom} stroke="var(--edge-stroke)" strokeWidth="1.2" />
      {markers.map((m) => (
        <g key={m.label}>
          <line x1={toX(m.p)} y1={yBottom} x2={toX(m.p)} y2={yBottom + 5} stroke="var(--edge-stroke)" strokeWidth="1.2" />
          <text
            x={m.p === 100 ? toX(m.p) - 6 : toX(m.p)}
            y={yBottom + 19}
            textAnchor={m.p === 100 ? 'end' : 'middle'}
            fontSize="10"
            fill="currentColor"
            opacity="0.74"
          >
            {m.label}
          </text>
        </g>
      ))}

      {/* Active position cursor */}
      <line x1={curX} y1={yTop - 2} x2={curX} y2={yBottom} stroke="var(--ink)" strokeWidth="1.8" strokeDasharray="4 3" />
      <circle cx={curX} cy={curBitY} r="5.5" fill="var(--node-bg)" stroke="var(--accent-warm)" strokeWidth="2.6" />
      <circle cx={curX} cy={curAromaY} r="5.5" fill="var(--node-bg)" stroke="var(--accent-cool)" strokeWidth="2.6" />
    </svg>
  );
}

export function WaterBuGuSvg({
  so4,
  cl,
  buGu,
  locale,
}: {
  so4: number;
  cl: number;
  buGu: number;
  locale: Locale;
}) {
  const t = translator(locale);
  const total = Math.max(1, so4 + cl);
  const so4Share = Math.min(92, Math.max(8, (so4 / total) * 100));
  const buClamped = Math.max(0.2, Math.min(1.2, buGu));
  const needleX = 24 + ((buClamped - 0.2) / 1.0) * 492;

  return (
    <svg viewBox="0 0 540 124" role="img" aria-label={t('수질 이온 비율과 BU:GU 균형 게이지', 'Water ion balance and BU:GU gauge', '醸造水イオン比とBU:GUバランスゲージ')}>
      {/* Ion balance bar */}
      <text x="24" y="16" fontSize="10.5" fontWeight="650" fill="var(--accent-warm)">
        SO₄²⁻
        {' '}
        {so4}
        {' '}
        ppm ·
        {' '}
        {t('선명한 홉 쓴맛', 'Crisp Hop Bite', 'シャープな苦味')}
      </text>
      <text x="516" y="16" textAnchor="end" fontSize="10.5" fontWeight="650" fill="var(--accent-cool)">
        {t('부드러운 몰트 질감', 'Soft Malty Body', '柔らかな麦芽質感')}
        {' '}
        · Cl⁻
        {' '}
        {cl}
        {' '}
        ppm
      </text>

      <rect x="24" y="24" width="492" height="14" rx="7" fill="var(--accent-cool)" opacity="0.72" />
      <rect x="24" y="24" width={(492 * so4Share) / 100} height="14" rx="7" fill="var(--accent-warm)" opacity="0.82" />
      <line x1={24 + (492 * so4Share) / 100} y1="22" x2={24 + (492 * so4Share) / 100} y2="40" stroke="var(--node-bg)" strokeWidth="2.5" />

      {/* BU:GU Gauge */}
      <text x="24" y="64" fontSize="10.5" fontWeight="650" fill="currentColor" opacity="0.82">
        {t('BU:GU 쓴맛–맥아 균형 지수', 'BU:GU Bitterness-to-Gravity Balance', 'BU:GU 苦味・麦芽バランス指数')}
      </text>
      <text x="516" y="64" textAnchor="end" fontSize="11.5" fontWeight="750" fill="var(--ink-strong)">
        BU:GU
        {' '}
        {buGu.toFixed(2)}
      </text>

      {/* Three zones */}
      <rect x="24" y="74" width="148" height="12" rx="6" fill="var(--ink)" opacity="0.22" />
      <rect x="174" y="74" width="148" height="12" rx="2" fill="var(--accent-cool)" opacity="0.28" />
      <rect x="324" y="74" width="192" height="12" rx="6" fill="var(--accent-warm)" opacity="0.34" />

      <text x="98" y="102" textAnchor="middle" fontSize="9.5" fill="currentColor" opacity="0.7">
        0.30–0.50 ·
        {' '}
        {t('맥아 우세', 'Malt-led', '麦芽優位')}
      </text>
      <text x="248" y="102" textAnchor="middle" fontSize="9.5" fill="currentColor" opacity="0.7">
        0.50–0.75 ·
        {' '}
        {t('균형', 'Balanced', '均衡')}
      </text>
      <text x="420" y="102" textAnchor="middle" fontSize="9.5" fill="currentColor" opacity="0.7">
        0.80–1.20+ ·
        {' '}
        {t('홉 우세', 'Hop-forward', 'ホップ優位')}
      </text>

      {/* Needle */}
      <circle cx={needleX} cy="80" r="7" fill="var(--node-bg)" stroke="var(--ink-strong)" strokeWidth="2.8" />
    </svg>
  );
}
