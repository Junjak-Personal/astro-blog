import type { ScaleStep, ScaleSwatch } from './colorEngine';
import { AlertCircle } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { evaluateContrast, hexToSrgb } from './colorEngine';

type SpecimenPreviewProps = {
  swatches: ScaleSwatch[];
  tokenName: string;
};

type SurfaceSpec = {
  id: 'light' | 'dark';
  label: string;
  bg: string;
  cardBg: string;
  border: string;
  textPrimary: string;
  textMuted: string;
  btnBg: string;
  btnFg: string;
  secondaryBg: string;
  secondaryFg: string;
  secondaryBorder: string;
  noticeBg: string;
  noticeBorder: string;
  noticeTitle: string;
  noticeBody: string;
  inputBg: string;
  inputBorder: string;
  inputFocus: string;
};

function getByStep(map: Map<ScaleStep, ScaleSwatch>, step: ScaleStep): ScaleSwatch {
  return map.get(step) ?? [...map.values()][0];
}

export function SpecimenPreview({ swatches, tokenName }: SpecimenPreviewProps) {
  const [sampleInput, setSampleInput] = useState('oklch(62% 0.16 250)');
  const lightInputId = useId();
  const darkInputId = useId();

  const surfaces = useMemo<SurfaceSpec[]>(() => {
    const map = new Map<ScaleStep, ScaleSwatch>();
    for (const s of swatches)
      map.set(s.step, s);

    const s50 = getByStep(map, 50);
    const s100 = getByStep(map, 100);
    const s200 = getByStep(map, 200);
    const s300 = getByStep(map, 300);
    const s400 = getByStep(map, 400);
    const s600 = getByStep(map, 600);
    const s700 = getByStep(map, 700);
    const s800 = getByStep(map, 800);
    const s900 = getByStep(map, 900);
    const s950 = getByStep(map, 950);

    return [
      {
        id: 'light',
        label: 'Light Surface',
        bg: '#ffffff',
        cardBg: s50.hex,
        border: s200.hex,
        textPrimary: s950.hex,
        textMuted: s700.hex,
        btnBg: s600.hex,
        btnFg: s600.autoForeground,
        secondaryBg: s100.hex,
        secondaryFg: s900.hex,
        secondaryBorder: s300.hex,
        noticeBg: s50.hex,
        noticeBorder: s300.hex,
        noticeTitle: s900.hex,
        noticeBody: s800.hex,
        inputBg: '#ffffff',
        inputBorder: s300.hex,
        inputFocus: s600.hex,
      },
      {
        id: 'dark',
        label: 'Dark Surface',
        bg: '#09090b',
        cardBg: s950.hex,
        border: s800.hex,
        textPrimary: s50.hex,
        textMuted: s300.hex,
        btnBg: s400.hex,
        btnFg: s400.autoForeground,
        secondaryBg: s900.hex,
        secondaryFg: s100.hex,
        secondaryBorder: s700.hex,
        noticeBg: s950.hex,
        noticeBorder: s700.hex,
        noticeTitle: s100.hex,
        noticeBody: s200.hex,
        inputBg: '#121216',
        inputBorder: s700.hex,
        inputFocus: s400.hex,
      },
    ];
  }, [swatches]);

  return (
    <section
      aria-label="UI specimen preview"
      data-testid="specimen-preview"
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          UI 스페시멘
        </h2>
        <span className="font-mono text-[11px] text-muted-foreground">
          --color-
          {tokenName}
          -*
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {surfaces.map((surface) => {
          const btnContrast = evaluateContrast(
            hexToSrgb(surface.btnFg) ?? { r: 1, g: 1, b: 1 },
            hexToSrgb(surface.btnBg) ?? { r: 0, g: 0, b: 0 },
          );
          const inputId = surface.id === 'light' ? lightInputId : darkInputId;

          return (
            <div
              key={surface.id}
              data-testid={`specimen-${surface.id}`}
              style={{
                backgroundColor: surface.bg,
                color: surface.textPrimary,
                borderColor: surface.border,
              }}
              className="oklch-lab-swatch flex flex-col gap-3 rounded-lg border p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wide">
                  {surface.label}
                </span>
                <span
                  style={{ color: surface.textMuted }}
                  className="font-mono text-[10px] tabular-nums"
                >
                  Btn
                  {' '}
                  {btnContrast.wcag.toFixed(1)}
                  :1 · Lc
                  {' '}
                  {Math.round(Math.abs(btnContrast.apca))}
                </span>
              </div>

              {/* Typography hierarchy */}
              <div className="flex flex-col gap-0.5">
                <div className="text-sm font-semibold leading-snug">
                  색상 계층 제목 (950 / 50)
                </div>
                <div style={{ color: surface.textMuted }} className="text-xs leading-snug">
                  본문 보조 텍스트 대비 검증 샘플 (700 / 300)
                </div>
              </div>

              {/* Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  style={{
                    backgroundColor: surface.btnBg,
                    color: surface.btnFg,
                  }}
                  className="inline-flex min-h-[40px] touch-manipulation items-center justify-center rounded-md px-3 text-xs font-medium sm:h-8 sm:min-h-0"
                >
                  Primary
                </button>
                <button
                  type="button"
                  style={{
                    backgroundColor: surface.secondaryBg,
                    color: surface.secondaryFg,
                    borderColor: surface.secondaryBorder,
                  }}
                  className="inline-flex min-h-[40px] touch-manipulation items-center justify-center rounded-md border px-3 text-xs font-medium sm:h-8 sm:min-h-0"
                >
                  Secondary
                </button>
              </div>

              {/* Input */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor={inputId}
                  style={{ color: surface.textMuted }}
                  className="text-[11px] font-medium"
                >
                  Token Input
                </label>
                <input
                  id={inputId}
                  type="text"
                  value={sampleInput}
                  onChange={(e) => setSampleInput(e.currentTarget.value)}
                  style={{
                    backgroundColor: surface.inputBg,
                    color: surface.textPrimary,
                    borderColor: surface.inputBorder,
                    outlineColor: surface.inputFocus,
                  }}
                  className="h-10 w-full rounded-md border px-2.5 font-mono text-base focus-visible:outline-2 focus-visible:outline-offset-1 sm:h-8 sm:text-xs"
                />
              </div>

              {/* Notice / Callout card */}
              <div
                style={{
                  backgroundColor: surface.noticeBg,
                  borderColor: surface.noticeBorder,
                  color: surface.noticeTitle,
                }}
                className="flex items-start gap-2 rounded-md border p-2.5 text-xs"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-medium leading-tight">안내 카드</div>
                  <div
                    style={{ color: surface.noticeBody }}
                    className="mt-0.5 text-[11px] leading-snug"
                  >
                    경계(300/700)와 텍스트(800/200) 대비 확인
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
