import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

type KeyDef = {
  code: string;
  label: string;
  semitone: number;
};

const KEY_DEFS: readonly KeyDef[] = [
  { code: 'KeyQ', label: 'Q', semitone: -2.2 },
  { code: 'KeyW', label: 'W', semitone: -1.4 },
  { code: 'KeyE', label: 'E', semitone: -0.6 },
  { code: 'KeyR', label: 'R', semitone: 0.4 },
  { code: 'KeyA', label: 'A', semitone: -1.0 },
  { code: 'KeyS', label: 'S', semitone: 0.0 },
  { code: 'KeyD', label: 'D', semitone: 0.9 },
  { code: 'KeyF', label: 'F', semitone: 1.8 },
];

type KeycapPadProps = {
  onKeyStrike: (label: string, semitone: number) => void;
};

export function KeycapPad({ onKeyStrike }: KeycapPadProps) {
  const [pressedCodes, setPressedCodes] = useState<ReadonlySet<string>>(() => new Set());
  const [strikeCount, setStrikeCount] = useState(0);

  useEffect(() => {
    function isTypingTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement))
        return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target))
        return;
      const match = KEY_DEFS.find((k) => k.code === e.code);
      if (!match)
        return;

      setPressedCodes((prev) => {
        if (prev.has(match.code))
          return prev;
        const next = new Set(prev);
        next.add(match.code);
        return next;
      });
      setStrikeCount((c) => c + 1);
      onKeyStrike(match.label, match.semitone);
    }

    function handleKeyUp(e: KeyboardEvent) {
      const match = KEY_DEFS.find((k) => k.code === e.code);
      if (!match)
        return;
      setPressedCodes((prev) => {
        if (!prev.has(match.code))
          return prev;
        const next = new Set(prev);
        next.delete(match.code);
        return next;
      });
    }

    function handleBlur() {
      setPressedCodes(new Set());
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [onKeyStrike]);

  function pressKey(def: KeyDef) {
    setPressedCodes((prev) => {
      const next = new Set(prev);
      next.add(def.code);
      return next;
    });
    setStrikeCount((c) => c + 1);
    onKeyStrike(def.label, def.semitone);
  }

  function releaseKey(code: string) {
    setPressedCodes((prev) => {
      if (!prev.has(code))
        return prev;
      const next = new Set(prev);
      next.delete(code);
      return next;
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Mechanical Keycaps
        </h2>
        <span className="font-mono tabular-nums text-muted-foreground">
          {strikeCount > 0 ? `${strikeCount} hits` : 'Q–R / A–F'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Mechanical keycap pad">
        {KEY_DEFS.map((def) => {
          const isPressed = pressedCodes.has(def.code);
          return (
            <button
              key={def.code}
              type="button"
              data-testid={`keycap-${def.label.toLowerCase()}`}
              aria-label={`Key ${def.label}`}
              aria-pressed={isPressed}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0)
                  return;
                pressKey(def);
              }}
              onPointerUp={() => releaseKey(def.code)}
              onPointerLeave={() => releaseKey(def.code)}
              onPointerCancel={() => releaseKey(def.code)}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                  e.preventDefault();
                  pressKey(def);
                }
              }}
              onKeyUp={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  releaseKey(def.code);
                }
              }}
              className={cn(
                'wal-keycap relative flex h-12 min-w-0 touch-manipulation select-none items-center justify-center rounded-md border font-mono text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 sm:h-11',
                isPressed
                  ? 'translate-y-[2px] border-emerald-500 bg-emerald-500/12 text-emerald-600 shadow-none dark:text-emerald-400'
                  : 'border-border bg-card text-foreground shadow-[0_2px_0_0_hsl(var(--border))] hover:bg-muted/60',
              )}
            >
              <span>{def.label}</span>
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-1.5 right-1.5 size-1 rounded-full',
                  isPressed ? 'bg-emerald-500' : 'bg-muted-foreground/30',
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
