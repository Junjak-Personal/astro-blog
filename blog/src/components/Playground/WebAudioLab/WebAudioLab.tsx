import type React from 'react';
import type { PresetId, SoundEventMeta, SynthParams } from './types';
import { Keyboard, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { ProceduralAudioEngine } from './audioEngine';
import { KeycapPad } from './KeycapPad';
import { Oscilloscope } from './Oscilloscope';
import { DEFAULT_PRESET_ID, getPresetById } from './presets';
import { RotaryDial } from './RotaryDial';
import { SynthTuner } from './SynthTuner';
import { TactileControls } from './TactileControls';
import './webaudio-lab.css';

export function WebAudioLab() {
  const volumeId = useId();
  const [engine] = useState(() => new ProceduralAudioEngine());
  const [activePreset, setActivePreset] = useState<PresetId>(DEFAULT_PRESET_ID);
  const [params, setParams] = useState<SynthParams>(() => ({ ...getPresetById(DEFAULT_PRESET_ID).params }));
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.72);
  const [lastEvent, setLastEvent] = useState<SoundEventMeta | null>(null);
  const [triggerSeq, setTriggerSeq] = useState(0);

  const paramsRef = useRef(params);
  paramsRef.current = params;

  useEffect(() => {
    engine.setTriggerListener((meta) => {
      setLastEvent(meta);
      setTriggerSeq((n) => n + 1);
    });
    return () => {
      engine.setTriggerListener(null);
      engine.dispose();
    };
  }, [engine]);

  useEffect(() => {
    engine.setMuted(muted);
  }, [engine, muted]);

  useEffect(() => {
    engine.setVolume(volume);
  }, [engine, volume]);

  const handleKeyStrike = useCallback((label: string, semitone: number) => {
    engine.playKeycap(paramsRef.current, label, semitone);
  }, [engine]);

  const handleDetent = useCallback((direction: 1 | -1, step: number) => {
    engine.playDetent(paramsRef.current, direction, step);
  }, [engine]);

  const handleToggle = useCallback((nextOn: boolean) => {
    engine.playToggle(paramsRef.current, nextOn);
  }, [engine]);

  const handleSegment = useCallback((index: number, total: number, label: string) => {
    engine.playSegment(paramsRef.current, index, total, label);
  }, [engine]);

  const handleSnapTick = useCallback((normalizedPos: number, velocity: number) => {
    engine.playSliderTick(paramsRef.current, normalizedPos, velocity);
  }, [engine]);

  const handleHoldStart = useCallback(() => {
    engine.startHoldTension(paramsRef.current);
  }, [engine]);

  const handleHoldProgress = useCallback((progress: number) => {
    engine.updateHoldTension(progress, paramsRef.current);
  }, [engine]);

  const handleHoldEnd = useCallback((completed: boolean) => {
    engine.stopHoldTension(completed, paramsRef.current);
  }, [engine]);

  const handleSelectPreset = useCallback((id: PresetId) => {
    const preset = getPresetById(id);
    const nextParams = { ...preset.params };
    paramsRef.current = nextParams;
    setActivePreset(id);
    setParams(nextParams);
    engine.playPreview(nextParams, preset.label);
  }, [engine]);

  const handleChangeParam = useCallback(<K extends keyof SynthParams>(key: K, value: SynthParams[K]) => {
    setParams((prev) => {
      const next = { ...prev, [key]: value };
      paramsRef.current = next;
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    const preset = getPresetById(activePreset);
    const nextParams = { ...preset.params };
    paramsRef.current = nextParams;
    setParams(nextParams);
    engine.playPreview(nextParams, 'Reset');
  }, [activePreset, engine]);

  const handleUnlockGesture = useCallback(() => {
    engine.unlock();
  }, [engine]);

  const handleAudition = useCallback(() => {
    engine.playPreview(paramsRef.current, 'Preview');
  }, [engine]);

  const volumeSliderVars = {
    '--attr-min': 0,
    '--attr-max': 1,
    '--control-value': muted ? 0 : volume,
  } as React.CSSProperties;

  return (
    <div
      data-webaudio-lab
      data-testid="webaudio-lab"
      onPointerDownCapture={handleUnlockGesture}
      onTouchEndCapture={handleUnlockGesture}
      onClickCapture={handleUnlockGesture}
      className="my-6 overflow-hidden rounded-lg border border-border bg-card"
    >
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-muted/30 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2 text-xs">
          <span
            aria-hidden="true"
            className={cn(
              'size-2 rounded-full',
              muted
                ? 'bg-muted-foreground/50'
                : triggerSeq > 0
                  ? 'bg-emerald-500'
                  : 'bg-emerald-500/50',
            )}
          />
          <span className="font-mono text-foreground">
            {muted ? 'Audio Muted' : triggerSeq > 0 ? 'Web Audio Live' : 'Tap any control'}
          </span>
          <span className="hidden items-center gap-1 text-muted-foreground sm:inline-flex">
            <Keyboard className="size-3.5" aria-hidden="true" />
            Q–R / A–F
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor={volumeId} className="sr-only">
              Master volume
            </label>
            <input
              id={volumeId}
              data-testid="master-volume"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVolume(next);
                if (muted && next > 0)
                  setMuted(false);
              }}
              style={volumeSliderVars}
              className="wal-slider w-20 sm:w-24"
            />
            <span className="w-8 text-right font-mono text-xs tabular-nums text-muted-foreground">
              {Math.round((muted ? 0 : volume) * 100)}
              %
            </span>
          </div>

          <button
            type="button"
            data-testid="mute-toggle"
            aria-pressed={muted}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={() => setMuted((m) => !m)}
            className={cn(
              'inline-flex h-10 w-10 touch-manipulation items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-8 sm:w-8',
              muted
                ? 'border-destructive/50 bg-destructive/10 text-destructive'
                : 'border-border bg-card text-foreground hover:bg-muted/60',
            )}
          >
            {muted
              ? <VolumeX className="size-4" aria-hidden="true" />
              : <Volume2 className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Main 2-column workbench */}
      <div className="grid grid-cols-1 divide-y divide-border lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:divide-x lg:divide-y-0">
        {/* Left: Tactile UI Widgets */}
        <div className="min-w-0 divide-y divide-border p-4">
          <div className="grid grid-cols-1 gap-4 pb-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <KeycapPad onKeyStrike={handleKeyStrike} />
            <div className="sm:border-l sm:border-border sm:pl-4">
              <RotaryDial onDetent={handleDetent} />
            </div>
          </div>

          <div className="pt-4">
            <TactileControls
              onToggle={handleToggle}
              onSegment={handleSegment}
              onSnapTick={handleSnapTick}
              onHoldStart={handleHoldStart}
              onHoldProgress={handleHoldProgress}
              onHoldEnd={handleHoldEnd}
            />
          </div>
        </div>

        {/* Right: Oscilloscope + Synth Tuner */}
        <div className="min-w-0 space-y-4 p-4">
          <Oscilloscope
            engine={engine}
            params={params}
            lastEvent={lastEvent}
            muted={muted}
            triggerSeq={triggerSeq}
          />

          <SynthTuner
            activePreset={activePreset}
            params={params}
            onSelectPreset={handleSelectPreset}
            onChangeParam={handleChangeParam}
            onReset={handleReset}
            onAudition={handleAudition}
          />
        </div>
      </div>
    </div>
  );
}

export default WebAudioLab;
