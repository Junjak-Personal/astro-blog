import type { SceneId } from './types';

interface StageScenesProps {
  scene: SceneId;
}

function SpecimenScene() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Optical color orbs behind sharp typography to reveal refraction + RGB dispersion */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-12 -top-10 h-64 w-64 rounded-full opacity-75 blur-2xl dark:opacity-55"
        style={{ background: 'radial-gradient(circle, #38bdf8 0%, #6366f1 55%, transparent 75%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 right-8 h-72 w-72 rounded-full opacity-70 blur-2xl dark:opacity-55"
        style={{ background: 'radial-gradient(circle, #fb7185 0%, #f59e0b 55%, transparent 75%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-55 blur-2xl dark:opacity-45"
        style={{ background: 'radial-gradient(circle, #34d399 0%, #06b6d4 60%, transparent 75%)' }}
      />

      {/* Crisp horizontal baseline rules */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25 dark:opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, currentColor 31px, currentColor 32px)',
        }}
      />

      {/* Editorial typography specimen */}
      <div className="relative flex h-full flex-col justify-between p-3 sm:p-6 select-none">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em] sm:tracking-[0.16em] text-zinc-600 dark:text-zinc-400">
          <span className="truncate">Specimen 01</span>
          <span className="shrink-0">n = 1.52 · Snell</span>
        </div>

        <div className="my-auto space-y-2">
          <div className="flex items-baseline gap-2.5 sm:gap-4">
            <span className="text-5xl font-black tracking-tighter sm:text-8xl leading-none">Aa</span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="truncate text-xl font-extrabold tracking-tight sm:text-4xl leading-none">
                Liquid Glass
              </div>
              <div className="truncate font-mono text-[11px] tracking-wider text-zinc-700 dark:text-zinc-300 sm:text-sm">
                ABCDEFGHIJKLMNOPQRSTUVWXYZ · 0123456789
              </div>
            </div>
          </div>

          <div className="h-0.5 w-full bg-zinc-900/80 dark:bg-zinc-100/80" />

          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-semibold tracking-tight sm:gap-3 sm:text-sm">
            <div className="min-w-0 border-l-2 border-sky-500 pl-1.5 sm:pl-2">
              <div className="truncate font-mono text-[9px] uppercase text-zinc-500 dark:text-zinc-400 sm:text-[10px]">Dispersion</div>
              <div className="truncate">RGB Split</div>
            </div>
            <div className="min-w-0 border-l-2 border-amber-500 pl-1.5 sm:pl-2">
              <div className="truncate font-mono text-[9px] uppercase text-zinc-500 dark:text-zinc-400 sm:text-[10px]">Surface</div>
              <div className="truncate">Normal Field</div>
            </div>
            <div className="min-w-0 border-l-2 border-rose-500 pl-1.5 sm:pl-2">
              <div className="truncate font-mono text-[9px] uppercase text-zinc-500 dark:text-zinc-400 sm:text-[10px]">Curvature</div>
              <div className="truncate">Bevel · Wave</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 font-mono text-[10px] sm:text-[11px] text-zinc-600 dark:text-zinc-400">
          <span className="truncate">feImage + feDisplacementMap</span>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-500" />
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-500" />
          </div>
        </div>
      </div>
    </div>
  );
}

function OpticalGridScene() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 select-none">
      {/* Chromatic backdrop accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-50 dark:opacity-40"
        style={{
          background:
            'radial-gradient(circle at 22% 28%, #0ea5e9 0%, transparent 42%), radial-gradient(circle at 78% 72%, #f43f5e 0%, transparent 44%), radial-gradient(circle at 76% 24%, #10b981 0%, transparent 36%), radial-gradient(circle at 25% 78%, #f59e0b 0%, transparent 38%)',
        }}
      />

      {/* High-contrast coordinate grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(128,128,128,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.28) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Major grid lines + concentric optical rings */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 800 460"
        preserveAspectRatio="xMidYMid slice"
      >
        <g stroke="currentColor" strokeOpacity="0.45" fill="none">
          <line x1="0" y1="230" x2="800" y2="230" strokeWidth="1.5" />
          <line x1="400" y1="0" x2="400" y2="460" strokeWidth="1.5" />
          <line x1="0" y1="0" x2="800" y2="460" strokeWidth="1" strokeDasharray="6 6" />
          <line x1="800" y1="0" x2="0" y2="460" strokeWidth="1" strokeDasharray="6 6" />
          <circle cx="400" cy="230" r="64" strokeWidth="1.5" />
          <circle cx="400" cy="230" r="128" strokeWidth="1.5" />
          <circle cx="400" cy="230" r="192" strokeWidth="1.5" />
          <circle cx="400" cy="230" r="256" strokeWidth="1" strokeDasharray="4 6" />
        </g>

        {/* High-contrast checkerboard corner fiducials */}
        <g fill="currentColor" fillOpacity="0.72">
          <rect x="44" y="36" width="16" height="16" />
          <rect x="60" y="52" width="16" height="16" />
          <rect x="740" y="36" width="16" height="16" />
          <rect x="724" y="52" width="16" height="16" />
          <rect x="44" y="408" width="16" height="16" />
          <rect x="60" y="392" width="16" height="16" />
          <rect x="740" y="408" width="16" height="16" />
          <rect x="724" y="392" width="16" height="16" />
        </g>

        {/* Bold geometric color bars to show edge bending */}
        <rect x="110" y="138" width="96" height="14" rx="7" fill="#0ea5e9" />
        <rect x="110" y="162" width="72" height="14" rx="7" fill="#6366f1" />
        <rect x="594" y="284" width="96" height="14" rx="7" fill="#f43f5e" />
        <rect x="618" y="308" width="72" height="14" rx="7" fill="#f59e0b" />
      </svg>

      <div className="relative flex h-full flex-col justify-between p-3 sm:p-4 font-mono text-[9px] sm:text-[10px] uppercase tracking-wider sm:tracking-widest text-zinc-600 dark:text-zinc-400">
        <div className="flex justify-between gap-2">
          <span className="truncate">CALIBRATION · 28PX</span>
          <span className="shrink-0">ΔX / ΔY DISTORTION</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>X: -400 .. +400</span>
          <span>Y: -230 .. +230</span>
        </div>
      </div>
    </div>
  );
}

const TELEMETRY_BARS = [
  { id: 't1', height: 34, color: '#0ea5e9' },
  { id: 't2', height: 62, color: '#8b5cf6' },
  { id: 't3', height: 48, color: '#f43f5e' },
  { id: 't4', height: 84, color: '#0ea5e9' },
  { id: 't5', height: 70, color: '#8b5cf6' },
  { id: 't6', height: 96, color: '#f43f5e' },
  { id: 't7', height: 56, color: '#0ea5e9' },
  { id: 't8', height: 78, color: '#8b5cf6' },
  { id: 't9', height: 90, color: '#f43f5e' },
  { id: 't10', height: 44, color: '#0ea5e9' },
  { id: 't11', height: 68, color: '#8b5cf6' },
  { id: 't12', height: 82, color: '#f43f5e' },
];

function CardsMockupScene() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-zinc-100 p-2.5 sm:p-6 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 select-none">
      {/* Subtle ambient mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-45"
        style={{
          background:
            'radial-gradient(ellipse at 15% 20%, rgba(56,189,248,0.45), transparent 50%), radial-gradient(ellipse at 85% 80%, rgba(244,63,94,0.4), transparent 50%), radial-gradient(ellipse at 55% 45%, rgba(168,85,247,0.3), transparent 55%)',
        }}
      />

      <div className="relative grid h-full grid-cols-2 grid-rows-2 gap-2 sm:gap-4">
        {/* Card 1: Vibrant media cover mockup */}
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-zinc-200/80 bg-white/90 p-2.5 sm:p-3.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className="h-8 w-8 sm:h-11 sm:w-11 shrink-0 rounded-lg"
              style={{ background: 'linear-gradient(135deg, #06b6d4, #6366f1 55%, #ec4899)' }}
            />
            <div className="min-w-0">
              <div className="truncate text-xs sm:text-sm font-bold leading-tight">Refraction</div>
              <div className="truncate font-mono text-[10px] sm:text-[11px] text-zinc-500 dark:text-zinc-400">
                02:41 · 48kHz
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-rose-500" />
            </div>
            <div className="flex justify-between font-mono text-[9px] sm:text-[10px] text-zinc-500 dark:text-zinc-400">
              <span>1:48</span>
              <span>2:41</span>
            </div>
          </div>
        </div>

        {/* Card 2: High-contrast bar telemetry */}
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-zinc-200/80 bg-white/90 p-2.5 sm:p-3.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="flex items-baseline justify-between gap-1">
            <span className="truncate font-mono text-[9px] sm:text-[11px] uppercase text-zinc-500 dark:text-zinc-400">Throughput</span>
            <span className="shrink-0 font-mono text-sm sm:text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              98.4%
            </span>
          </div>
          <div className="flex h-10 sm:h-16 items-end gap-0.5 sm:gap-1">
            {TELEMETRY_BARS.map((bar) => (
              <div
                key={bar.id}
                className="flex-1 rounded-t-sm"
                style={{
                  height: `${bar.height}%`,
                  background: bar.color,
                }}
              />
            ))}
          </div>
        </div>

        {/* Card 3: Swatch & gradient tokens */}
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-zinc-200/80 bg-white/90 p-2.5 sm:p-3.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="font-mono text-[9px] sm:text-[11px] uppercase text-zinc-500 dark:text-zinc-400">Spectrum</div>
          <div className="grid grid-cols-5 gap-1 sm:gap-1.5">
            {['#ef4444', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6'].map((hex) => (
              <div key={hex} className="min-w-0 space-y-0.5 sm:space-y-1">
                <div className="h-7 sm:h-9 rounded-md" style={{ backgroundColor: hex }} />
                <div className="truncate font-mono text-[8px] sm:text-[9px] text-zinc-500 dark:text-zinc-400">
                  {hex.slice(1)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 4: Bold headline stripe card */}
        <div
          className="flex min-w-0 flex-col justify-between rounded-xl p-2.5 sm:p-3.5 text-white shadow-sm"
          style={{ background: 'linear-gradient(135deg, #0f172a 0%, #312e81 55%, #0e7490 100%)' }}
        >
          <div className="truncate font-mono text-[9px] sm:text-[10px] uppercase tracking-wider sm:tracking-widest text-sky-200/80">
            Optical Index
          </div>
          <div>
            <div className="text-lg font-black tracking-tight sm:text-3xl leading-none">
              1.52 IOR
            </div>
            <div className="mt-1 truncate font-mono text-[10px] sm:text-[11px] text-sky-100/80">
              Crown Glass · 589nm
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StageScenes({ scene }: StageScenesProps) {
  switch (scene) {
    case 'specimen':
      return <SpecimenScene />;
    case 'grid':
      return <OpticalGridScene />;
    case 'cards':
      return <CardsMockupScene />;
  }
}
