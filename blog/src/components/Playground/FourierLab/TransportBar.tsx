import type { RefObject } from 'react';
import type { LabCopy } from './i18n';
import { Pause, Play } from 'lucide-react';

interface TransportBarProps {
  copy: LabCopy;
  playing: boolean;
  scrubRef: RefObject<HTMLInputElement | null>;
  onToggle: () => void;
  /** Receives a position between 0 and 1. */
  onScrub: (value: number) => void;
}

/** Play or pause, and a scrubber that follows the animation without re-rendering React every frame. */
export function TransportBar({ copy, playing, scrubRef, onToggle, onScrub }: TransportBarProps) {
  const label = playing ? copy.pause : copy.play;
  return (
    <div className="fl-transport">
      <button
        type="button"
        className="fl-btn fl-btn-icon"
        data-testid="play-btn"
        data-state={playing ? 'playing' : 'paused'}
        aria-label={label}
        title={label}
        onClick={onToggle}
      >
        {playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
      </button>
      <input
        ref={scrubRef}
        type="range"
        className="fl-range"
        min={0}
        max={1000}
        step={1}
        defaultValue={0}
        aria-label={copy.scrub}
        data-testid="scrub-slider"
        onChange={(event) => onScrub(Number(event.target.value) / 1000)}
      />
    </div>
  );
}
