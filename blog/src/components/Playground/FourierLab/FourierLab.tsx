import type { ReactNode } from 'react';
import type { LabLocale, LabMode, Point, ShapeSource, WaveKind } from './types';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EpicycleStage } from './EpicycleStage';
import {
  analyzePath,
  gibbsLimit,
  highestHarmonic,
  measureOvershoot,
  reconstructPath,
  rmsErrorSpectral,
  selectActiveTerms,
  toSvgPath,
} from './fourier';
import { useReducedMotion } from './hooks';
import { LAB_COPY } from './i18n';
import { buildPresetPoints, getPreset, SHAPE_PRESETS } from './presets';
import { SpectrumChart } from './SpectrumChart';
import { WaveStage } from './WaveStage';
import './fourier-lab.css';

const SAMPLE_OPTIONS = [64, 128, 256, 512, 1024] as const;
const DEFAULT_SAMPLES = 512;
const CUSTOM_TERMS = 28;
const WAVE_MAX_TERMS = 80;
const WAVE_KINDS: readonly WaveKind[] = ['square', 'sawtooth', 'triangle'];
const SVG_WIDTH = 400;
const SVG_HEIGHT = 300;
const SVG_POINTS = 240;
const EMPTY_OVERRIDES: ReadonlyMap<number, boolean> = new Map();

interface FourierLabProps {
  locale?: LabLocale;
}

/** Slider positions for K: single steps while it matters, coarser as the count grows. */
function buildTermLadder(max: number): number[] {
  const out: number[] = [];
  let value = 1;
  while (value < max) {
    out.push(value);
    value += value < 32 ? 1 : value < 64 ? 2 : value < 128 ? 4 : value < 256 ? 8 : value < 512 ? 16 : 32;
  }
  out.push(max);
  return out;
}

function nearestIndex(ladder: readonly number[], k: number): number {
  let best = 0;
  for (let i = 0; i < ladder.length; i += 1) {
    if (Math.abs(ladder[i] - k) < Math.abs(ladder[best] - k))
      best = i;
  }
  return best;
}

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  }
  finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

interface ToggleProps {
  pressed: boolean;
  onChange: (next: boolean) => void;
  testId: string;
  children: ReactNode;
}

function Toggle({ pressed, onChange, testId, children }: ToggleProps) {
  return (
    <button
      type="button"
      className="fl-btn fl-toggle"
      aria-pressed={pressed}
      data-testid={testId}
      onClick={() => onChange(!pressed)}
    >
      {children}
    </button>
  );
}

interface SliderProps {
  id: string;
  label: string;
  display: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  testId: string;
  onChange: (value: number) => void;
}

function Slider({ id, label, display, value, min, max, step = 1, testId, onChange }: SliderProps) {
  return (
    <div className="fl-field">
      <div className="fl-field-head">
        <label htmlFor={id}>{label}</label>
        <span className="fl-value" data-testid={`${testId}-value`}>{display}</span>
      </div>
      <input
        id={id}
        type="range"
        className="fl-range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        data-testid={testId}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function Stat({ label, value, note, testId }: { label: string; value: string; note?: string; testId: string }) {
  return (
    <div className="fl-stat">
      <span className="fl-stat-label">{label}</span>
      <span className="fl-value" data-testid={testId}>
        {value}
        {note && <span className="fl-stat-note">{note}</span>}
      </span>
    </div>
  );
}

export function FourierLab({ locale = 'ko' }: FourierLabProps) {
  const copy = LAB_COPY[locale];
  const baseId = useId();
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState<LabMode>('2d');
  const [speed, setSpeed] = useState(1);
  const [showCircles, setShowCircles] = useState(true);

  // 2D drawing
  const [source, setSource] = useState<ShapeSource>('heart');
  const [customPoints, setCustomPoints] = useState<Point[] | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [sampleCount, setSampleCount] = useState(DEFAULT_SAMPLES);
  const [termCount, setTermCount] = useState(() => getPreset('heart').defaultK);
  const [overrides, setOverrides] = useState<ReadonlyMap<number, boolean>>(EMPTY_OVERRIDES);
  const [shapeVersion, setShapeVersion] = useState(0);
  const [showTrail, setShowTrail] = useState(true);
  const [showOriginal, setShowOriginal] = useState(false);
  const [logScale, setLogScale] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  // 1D waveform
  const [waveKind, setWaveKind] = useState<WaveKind>('square');
  const [waveCount, setWaveCount] = useState(7);
  const [showIdeal, setShowIdeal] = useState(true);
  const [showGibbs, setShowGibbs] = useState(true);

  const sourcePoints = useMemo(
    () => (source === 'custom' && customPoints ? customPoints : buildPresetPoints(source === 'custom' ? 'heart' : source)),
    [source, customPoints],
  );
  const analysis = useMemo(() => analyzePath(sourcePoints, sampleCount), [sourcePoints, sampleCount]);
  const activeTerms = useMemo(
    () => selectActiveTerms(analysis.terms, termCount, overrides),
    [analysis, termCount, overrides],
  );
  const activeFreqs = useMemo(() => new Set(activeTerms.map((term) => term.freq)), [activeTerms]);
  const rms = useMemo(() => rmsErrorSpectral(analysis.terms, activeTerms), [analysis, activeTerms]);
  const relative = analysis.rmsRadius > 0 ? rms / analysis.rmsRadius : 0;
  const termLadder = useMemo(() => buildTermLadder(sampleCount), [sampleCount]);

  const overshoot = useMemo(() => measureOvershoot(waveKind, waveCount), [waveKind, waveCount]);
  const limit = useMemo(() => gibbsLimit(), []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null)
        window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  function resetSelection() {
    setOverrides(EMPTY_OVERRIDES);
  }

  function selectPreset(id: (typeof SHAPE_PRESETS)[number]['id']) {
    setSource(id);
    setTermCount(Math.min(getPreset(id).defaultK, sampleCount));
    resetSelection();
    setShapeVersion((v) => v + 1);
  }

  function handleStroke(points: Point[]) {
    setCustomPoints(points);
    setSource('custom');
    setHasDrawn(true);
    setTermCount(Math.min(CUSTOM_TERMS, sampleCount));
    resetSelection();
    setShapeVersion((v) => v + 1);
  }

  function handleSampleCount(next: number) {
    setSampleCount(next);
    setTermCount((k) => Math.min(k, next));
    resetSelection();
  }

  function handleToggleTerm(freq: number, nextActive: boolean) {
    const rank = analysis.terms.findIndex((term) => term.freq === freq);
    if (rank < 0)
      return;
    const automatic = rank < termCount;
    setOverrides((prev) => {
      const next = new Map(prev);
      if (nextActive === automatic)
        next.delete(freq);
      else
        next.set(freq, nextActive);
      return next;
    });
  }

  async function handleCopyPath() {
    const rebuilt = reconstructPath(activeTerms, SVG_POINTS).map((p) => ({
      x: SVG_WIDTH / 2 + (p.x + analysis.center.x) * (SVG_HEIGHT / 2),
      y: SVG_HEIGHT / 2 + (p.y + analysis.center.y) * (SVG_HEIGHT / 2),
    }));
    const text = toSvgPath(rebuilt, 1);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    }
    catch {
      ok = false;
    }
    if (!ok)
      ok = legacyCopyText(text);
    setCopyStatus(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null)
      window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(setCopyStatus, 1800, 'idle');
  }

  const kIndex = nearestIndex(termLadder, termCount);
  const copyLabel = copyStatus === 'copied' ? copy.copied : copyStatus === 'failed' ? copy.copyFailed : copy.copyPath;

  return (
    <section
      className="fl-lab my-4 overflow-hidden rounded-lg border border-border bg-card text-foreground"
      aria-label={copy.labAria}
      data-testid="fourier-lab"
      data-mode={mode}
      data-source={source}
    >
      <Tabs value={mode} onValueChange={(value) => setMode(value as LabMode)}>
        <div className="fl-head">
          <TabsList aria-label={copy.tabsAria} className="fl-tabs">
            <TabsTrigger value="2d" data-testid="tab-2d" className="fl-tab">{copy.tab2d}</TabsTrigger>
            <TabsTrigger value="1d" data-testid="tab-1d" className="fl-tab">{copy.tab1d}</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="2d" className="fl-panel">
          <div className="fl-row" role="group" aria-label={copy.presets}>
            {SHAPE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="fl-btn fl-chip"
                aria-pressed={source === preset.id}
                data-testid={`preset-${preset.id}`}
                onClick={() => selectPreset(preset.id)}
              >
                {copy.shapes[preset.id]}
              </button>
            ))}
            {source === 'custom' && (
              <span className="fl-btn fl-chip fl-chip-static" data-testid="custom-badge" aria-current="true">
                {copy.custom}
              </span>
            )}
          </div>

          <div className="fl-grid">
            <div className="fl-grid-stage">
              <EpicycleStage
                copy={copy}
                center={analysis.center}
                original={sourcePoints}
                active={activeTerms}
                shapeVersion={shapeVersion}
                showCircles={showCircles}
                showTrail={showTrail}
                showOriginal={showOriginal}
                speed={speed}
                reducedMotion={reducedMotion}
                showHint={!hasDrawn}
                onStroke={handleStroke}
              />
              <div className="fl-row">
                <Toggle pressed={showCircles} onChange={setShowCircles} testId="toggle-circles">{copy.circles}</Toggle>
                <Toggle pressed={showTrail} onChange={setShowTrail} testId="toggle-trail">{copy.trail}</Toggle>
                <Toggle pressed={showOriginal} onChange={setShowOriginal} testId="toggle-original">{copy.original}</Toggle>
              </div>
            </div>

            <div className="fl-grid-side">
              <div className="fl-field">
                <div className="fl-field-head">
                  <span id={`${baseId}-n`}>{copy.samplesN}</span>
                </div>
                <div className="fl-row fl-row-tight" role="group" aria-labelledby={`${baseId}-n`}>
                  {SAMPLE_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className="fl-btn fl-chip fl-chip-num"
                      aria-pressed={sampleCount === option}
                      data-testid={`n-${option}`}
                      onClick={() => handleSampleCount(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <Slider
                id={`${baseId}-k`}
                label={copy.termsK}
                display={String(termCount)}
                value={kIndex}
                min={0}
                max={termLadder.length - 1}
                testId="k-slider"
                onChange={(index) => setTermCount(termLadder[index])}
              />
              <Slider
                id={`${baseId}-speed`}
                label={copy.speed}
                display={`${speed.toFixed(2)}×`}
                value={speed}
                min={0.25}
                max={3}
                step={0.25}
                testId="speed-slider"
                onChange={setSpeed}
              />

              <div className="fl-stats">
                <Stat label={copy.activeTerms} value={`${activeTerms.length} / ${analysis.terms.length}`} testId="active-terms" />
                <Stat label={copy.rms} value={rms.toFixed(4)} testId="rms-readout" />
                <Stat label={copy.relativeError} value={`${(relative * 100).toFixed(1)}%`} testId="relative-readout" />
              </div>

              <div className="fl-section">
                <div className="fl-section-head">
                  <div className="fl-section-title">
                    <h4>{copy.spectrum}</h4>
                    <p>{copy.spectrumHint}</p>
                  </div>
                  <div className="fl-row fl-row-tight">
                    <Toggle pressed={logScale} onChange={setLogScale} testId="toggle-log">{copy.logScale}</Toggle>
                    <button
                      type="button"
                      className="fl-btn"
                      data-testid="reset-toggles-btn"
                      disabled={overrides.size === 0}
                      onClick={resetSelection}
                    >
                      <RotateCcw aria-hidden="true" className="size-3.5" />
                      <span>{copy.resetToggles}</span>
                    </button>
                  </div>
                </div>
                <SpectrumChart
                  copy={copy}
                  terms={analysis.terms}
                  activeFreqs={activeFreqs}
                  overrides={overrides}
                  logScale={logScale}
                  onToggle={handleToggleTerm}
                />
              </div>

              <div className="fl-row fl-row-end">
                <button
                  type="button"
                  className="fl-btn fl-btn-primary"
                  data-testid="copy-svg-btn"
                  data-status={copyStatus}
                  onClick={() => void handleCopyPath()}
                >
                  {copyStatus === 'copied' ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
                  <span>{copyLabel}</span>
                </button>
                <span className="sr-only" role="status" aria-live="polite">{copyStatus === 'idle' ? '' : copyLabel}</span>
              </div>
            </div>
          </div>

        </TabsContent>

        <TabsContent value="1d" className="fl-panel">
          <div className="fl-row" role="group" aria-label={copy.tab1d}>
            {WAVE_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className="fl-btn fl-chip"
                aria-pressed={waveKind === kind}
                data-testid={`wave-kind-${kind}`}
                onClick={() => setWaveKind(kind)}
              >
                {copy.waves[kind]}
              </button>
            ))}
          </div>

          <div className="fl-grid">
            <div className="fl-grid-stage">
              <WaveStage
                copy={copy}
                kind={waveKind}
                count={waveCount}
                showCircles={showCircles}
                showIdeal={showIdeal}
                showGibbs={showGibbs}
                speed={speed}
                overshoot={overshoot}
                reducedMotion={reducedMotion}
              />
              <div className="fl-row">
                <Toggle pressed={showCircles} onChange={setShowCircles} testId="wave-toggle-circles">{copy.circles}</Toggle>
                <Toggle pressed={showIdeal} onChange={setShowIdeal} testId="wave-toggle-ideal">{copy.idealWave}</Toggle>
                <Toggle pressed={showGibbs} onChange={setShowGibbs} testId="wave-toggle-gibbs">{copy.gibbsMarks}</Toggle>
              </div>
            </div>

            <div className="fl-grid-side">
              <Slider
                id={`${baseId}-wk`}
                label={copy.waveTerms}
                display={String(waveCount)}
                value={waveCount}
                min={1}
                max={WAVE_MAX_TERMS}
                testId="wave-k-slider"
                onChange={setWaveCount}
              />
              <Slider
                id={`${baseId}-wspeed`}
                label={copy.speed}
                display={`${speed.toFixed(2)}×`}
                value={speed}
                min={0.25}
                max={3}
                step={0.25}
                testId="wave-speed-slider"
                onChange={setSpeed}
              />

              <div className="fl-stats">
                <Stat label={copy.highestOrder} value={`n = ${highestHarmonic(waveKind, waveCount)}`} testId="wave-order" />
                <Stat label={copy.peak} value={overshoot.peak.toFixed(4)} testId="wave-peak" />
                <Stat
                  label={copy.overshoot}
                  value={waveKind === 'triangle' ? copy.noOvershoot : `${(Math.max(0, overshoot.overshoot) * 100).toFixed(2)}%`}
                  note={waveKind === 'triangle' ? undefined : `${copy.limit} ${(limit * 100).toFixed(2)}%`}
                  testId="gibbs-readout"
                />
              </div>

              <div className="fl-section">
                <p className="fl-formula" data-testid="wave-formula">{copy.formula[waveKind]}</p>
                <p className="fl-note" data-testid="wave-note">{copy.waveNote[waveKind]}</p>
              </div>
            </div>
          </div>

        </TabsContent>
      </Tabs>
    </section>
  );
}

export default FourierLab;
