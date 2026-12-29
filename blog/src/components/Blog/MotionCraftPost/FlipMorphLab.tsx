import type { FlipInvertDelta, RectBox } from './physics';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Bell, Disc3, Gauge, LayoutGrid, ScanLine, Timer, X } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { LabFrame } from './LabFrame';
import { labButtonClass } from './labStyles';
import { computeFlipTransform } from './physics';
import './motion-labs.css';

type MorphView = 'island' | 'cards';
type IslandState = 'idle' | 'music' | 'timer' | 'alert';
type SpeedFactor = 1 | 0.5 | 0.2;

interface FlipSnapshot {
  first: RectBox;
  last: RectBox;
  delta: FlipInvertDelta;
}

const ISLAND_STATES: { id: IslandState; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'music', label: 'Music' },
  { id: 'timer', label: 'Timer' },
  { id: 'alert', label: 'Alert' },
];

const CRAFT_CARDS = [
  {
    id: 'spring',
    title: 'Spring Solver',
    metric: 'ζ = 0.72',
    summary: '연속 속도를 유지하며 방향 전환 시 꺾임을 제거합니다.',
  },
  {
    id: 'projection',
    title: 'Inertia Cast',
    metric: 'd = 0.998',
    summary: '손을 떼는 순간의 포인터 속도로 최종 착지점을 먼저 결정합니다.',
  },
  {
    id: 'compositor',
    title: 'GPU Layer',
    metric: 'transform',
    summary: '레이아웃 재계산 없이 합성 스레드에서 프레임을 완성합니다.',
  },
] as const;

export function FlipMorphLab() {
  const layoutGroupId = useId();
  const [view, setView] = useState<MorphView>('island');
  const [islandState, setIslandState] = useState<IslandState>('idle');
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [speed, setSpeed] = useState<SpeedFactor>(1);
  const [xray, setXray] = useState(true);
  const [flipSnap, setFlipSnap] = useState<FlipSnapshot | null>(null);
  const [timerSec, setTimerSec] = useState(42);

  const stageRef = useRef<HTMLDivElement>(null);
  const islandRef = useRef<HTMLDivElement>(null);
  const cardMapRef = useRef<Map<string, HTMLButtonElement | HTMLDivElement>>(new Map());
  const pendingFirstRef = useRef<{ rect: RectBox; targetKey: string } | null>(null);

  useEffect(() => {
    if (islandState !== 'timer')
      return;
    const id = window.setInterval(() => {
      setTimerSec((s) => (s <= 1 ? 59 : s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [islandState]);

  const measureRelative = useCallback((el: Element | null): RectBox | null => {
    const stage = stageRef.current;
    if (!stage || !el)
      return null;
    const sr = stage.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return {
      left: er.left - sr.left,
      top: er.top - sr.top,
      width: er.width,
      height: er.height,
    };
  }, []);

  const handleSelectIsland = useCallback((next: IslandState) => {
    if (next === islandState)
      return;
    const first = measureRelative(islandRef.current);
    if (first) {
      pendingFirstRef.current = { rect: first, targetKey: 'island' };
    }
    setIslandState(next);
  }, [islandState, measureRelative]);

  const handleSelectCard = useCallback((id: string | null) => {
    const sourceKey = id ?? selectedCard ?? '';
    const el = cardMapRef.current.get(sourceKey) ?? null;
    const first = measureRelative(el);
    if (first) {
      pendingFirstRef.current = { rect: first, targetKey: sourceKey };
    }
    setSelectedCard(id);
  }, [measureRelative, selectedCard]);

  // Measure LAST box right after React commits DOM layout changes
  useLayoutEffect(() => {
    const pending = pendingFirstRef.current;
    if (!pending)
      return;
    pendingFirstRef.current = null;

    const targetEl = pending.targetKey === 'island'
      ? islandRef.current
      : cardMapRef.current.get(pending.targetKey) ?? null;

    const last = measureRelative(targetEl);
    if (!last)
      return;

    setFlipSnap({
      first: pending.rect,
      last,
      delta: computeFlipTransform(pending.rect, last),
    });
  }, [islandState, selectedCard, measureRelative]);

  // Scale spring stiffness/damping cleanly by speed factor for Slow-Mo inspection
  const springTransition = {
    type: 'spring' as const,
    stiffness: Math.round(420 * speed * speed),
    damping: Math.round(32 * speed),
    mass: 1,
  };

  return (
    <LabFrame
      index="LAB 03"
      title="FLIP & Shared Layout Morphing X-Ray"
      testId="motion-lab-flip"
      toolbar={(
        <>
          <div className="inline-flex rounded-md border border-border bg-background/80 p-0.5">
            <button
              type="button"
              data-testid="flip-view-island"
              className={cn(
                'inline-flex h-7 touch-manipulation items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer sm:h-6',
                view === 'island' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => {
                setView('island');
                setFlipSnap(null);
              }}
            >
              <Disc3 className="size-3" />
              <span>Island</span>
            </button>
            <button
              type="button"
              data-testid="flip-view-cards"
              className={cn(
                'inline-flex h-7 touch-manipulation items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer sm:h-6',
                view === 'cards' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => {
                setView('cards');
                setSelectedCard(null);
                setFlipSnap(null);
              }}
            >
              <LayoutGrid className="size-3" />
              <span>Shared Card</span>
            </button>
          </div>
          <div className="inline-flex items-center rounded-md border border-border bg-background/80 p-0.5">
            <Gauge className="mx-1 size-3 text-muted-foreground" />
            {([1, 0.5, 0.2] as const).map((factor) => (
              <button
                key={factor}
                type="button"
                data-testid={`flip-speed-${factor}`}
                className={cn(
                  'h-7 touch-manipulation rounded px-1.5 font-mono text-[11px] transition-colors cursor-pointer sm:h-6',
                  speed === factor ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => setSpeed(factor)}
              >
                {factor}
                ×
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="flip-xray-toggle"
            className={labButtonClass(xray)}
            onClick={() => setXray((v) => !v)}
          >
            <ScanLine className="size-3.5" />
            <span>X-Ray</span>
          </button>
        </>
      )}
      footer={(
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {flipSnap
              ? (
                  <>
                    <span className="text-amber-600 dark:text-amber-400">
                      {`FIRST ${Math.round(flipSnap.first.width)}×${Math.round(flipSnap.first.height)}`}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {`LAST ${Math.round(flipSnap.last.width)}×${Math.round(flipSnap.last.height)}`}
                    </span>
                  </>
                )
              : <span>상태를 전환하면 First → Last 역변환(Invert) 행렬이 표시됩니다.</span>}
          </div>
          {flipSnap && (
            <div data-testid="flip-delta-readout" className="flex flex-wrap items-center gap-x-2.5">
              <span>{`Δx ${flipSnap.delta.dx.toFixed(1)}px`}</span>
              <span>{`Δy ${flipSnap.delta.dy.toFixed(1)}px`}</span>
              <span>{`sx ${flipSnap.delta.sx.toFixed(2)}`}</span>
              <span>{`sy ${flipSnap.delta.sy.toFixed(2)}`}</span>
            </div>
          )}
        </>
      )}
    >
      <div className="space-y-3 p-3">
        {view === 'island' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {ISLAND_STATES.map((st) => (
              <button
                key={st.id}
                type="button"
                data-testid={`island-state-${st.id}`}
                className={labButtonClass(islandState === st.id)}
                onClick={() => handleSelectIsland(st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>
        )}

        <LayoutGroup id={layoutGroupId}>
          <div
            ref={stageRef}
            className="ml-grid-stage relative flex min-h-[196px] w-full items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20 p-3 sm:min-h-[210px] sm:p-4"
          >
            {view === 'island'
              ? (
                  <motion.div
                    ref={islandRef}
                    layout
                    transition={springTransition}
                    data-testid="flip-island-pill"
                    style={{ borderRadius: islandState === 'alert' ? 20 : 999 }}
                    className={cn(
                      'relative z-10 max-w-full overflow-hidden bg-zinc-950 text-zinc-50 shadow-xl ring-1 ring-white/15',
                      islandState === 'idle' && 'px-4 py-2',
                      islandState === 'music' && 'w-[248px] px-3.5 py-2.5',
                      islandState === 'timer' && 'w-[208px] px-3.5 py-2',
                      islandState === 'alert' && 'w-[292px] p-3.5',
                    )}
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      {islandState === 'idle' && (
                        <motion.div
                          key="idle"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.14 / speed }}
                          className="flex items-center gap-2.5 font-mono text-xs"
                        >
                          <span className="size-2 rounded-full bg-emerald-400" />
                          <span>Idle</span>
                        </motion.div>
                      )}

                      {islandState === 'music' && (
                        <motion.div
                          key="music"
                          initial={{ opacity: 0, filter: 'blur(3px)' }}
                          animate={{ opacity: 1, filter: 'blur(0px)' }}
                          exit={{ opacity: 0, filter: 'blur(3px)' }}
                          transition={{ duration: 0.18 / speed }}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                              <Disc3 className="size-4 animate-spin" style={{ animationDuration: '4s' }} />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">Spring Etude</div>
                              <div className="truncate font-mono text-[10px] text-zinc-400">60fps · RK4</div>
                            </div>
                          </div>
                          <div className="flex items-end gap-0.5 pr-1">
                            {[12, 18, 10, 15].map((h) => (
                              <span
                                key={`bar-${h}`}
                                style={{ height: h }}
                                className="w-0.5 rounded-full bg-emerald-400"
                              />
                            ))}
                          </div>
                        </motion.div>
                      )}

                      {islandState === 'timer' && (
                        <motion.div
                          key="timer"
                          initial={{ opacity: 0, filter: 'blur(3px)' }}
                          animate={{ opacity: 1, filter: 'blur(0px)' }}
                          exit={{ opacity: 0, filter: 'blur(3px)' }}
                          transition={{ duration: 0.18 / speed }}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2 text-amber-400">
                            <Timer className="size-4" />
                            <span className="text-xs font-medium text-zinc-200">Focus</span>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular-nums text-amber-300">
                            {`00:${String(timerSec).padStart(2, '0')}`}
                          </span>
                        </motion.div>
                      )}

                      {islandState === 'alert' && (
                        <motion.div
                          key="alert"
                          initial={{ opacity: 0, filter: 'blur(3px)' }}
                          animate={{ opacity: 1, filter: 'blur(0px)' }}
                          exit={{ opacity: 0, filter: 'blur(3px)' }}
                          transition={{ duration: 0.2 / speed }}
                          className="space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                                <Bell className="size-3.5" />
                              </div>
                              <div>
                                <div className="text-xs font-semibold">Deploy Ready</div>
                                <div className="font-mono text-[10px] text-zinc-400">0 layout thrashing</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSelectIsland('idle')}
                              className="rounded-md bg-white/10 px-2 py-1 font-mono text-[10px] text-zinc-200 hover:bg-white/20 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              : (
                  <div className="w-full">
                    {!selectedCard
                      ? (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            {CRAFT_CARDS.map((card) => (
                              <motion.button
                                key={card.id}
                                ref={(el) => {
                                  if (el)
                                    cardMapRef.current.set(card.id, el);
                                }}
                                layoutId={`card-box-${card.id}`}
                                transition={springTransition}
                                type="button"
                                data-testid={`flip-card-${card.id}`}
                                onClick={() => handleSelectCard(card.id)}
                                className="flex flex-col items-start gap-1.5 rounded-lg border border-border bg-card p-3 text-left shadow-sm hover:border-emerald-500/60 cursor-pointer"
                              >
                                <motion.span
                                  layoutId={`card-metric-${card.id}`}
                                  transition={springTransition}
                                  className="font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
                                >
                                  {card.metric}
                                </motion.span>
                                <motion.span
                                  layoutId={`card-title-${card.id}`}
                                  transition={springTransition}
                                  className="text-xs font-semibold text-foreground"
                                >
                                  {card.title}
                                </motion.span>
                                <span className="text-[11px] text-muted-foreground">
                                  클릭해 공유 요소 확장
                                </span>
                              </motion.button>
                            ))}
                          </div>
                        )
                      : (
                          (() => {
                            const active = CRAFT_CARDS.find((c) => c.id === selectedCard) ?? CRAFT_CARDS[0];
                            return (
                              <motion.div
                                ref={(el) => {
                                  if (el)
                                    cardMapRef.current.set(active.id, el);
                                }}
                                layoutId={`card-box-${active.id}`}
                                transition={springTransition}
                                data-testid="flip-card-expanded"
                                className="mx-auto max-w-md rounded-lg border border-emerald-500/60 bg-card p-4 shadow-lg"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-0.5">
                                    <motion.span
                                      layoutId={`card-metric-${active.id}`}
                                      transition={springTransition}
                                      className="block font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
                                    >
                                      {active.metric}
                                    </motion.span>
                                    <motion.div
                                      layoutId={`card-title-${active.id}`}
                                      transition={springTransition}
                                      className="text-sm font-semibold text-foreground"
                                    >
                                      {active.title}
                                    </motion.div>
                                  </div>
                                  <button
                                    type="button"
                                    aria-label="Close card detail"
                                    onClick={() => handleSelectCard(null)}
                                    className="rounded-md border border-border p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </div>
                                <motion.div
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ duration: 0.16 / speed }}
                                  className="mt-2.5 text-xs text-muted-foreground"
                                >
                                  {active.summary}
                                </motion.div>
                              </motion.div>
                            );
                          })()
                        )}
                  </div>
                )}

            {/* FLIP Bounding-Box X-Ray Overlay */}
            {xray && flipSnap && (() => {
              const firstLabelX = Math.max(4, flipSnap.first.left + 4);
              const firstLabelY = flipSnap.first.top >= 16 ? flipSnap.first.top - 4 : flipSnap.first.top + 12;
              const lastLabelX = Math.max(4, flipSnap.last.left + flipSnap.last.width - 30);
              const overlapTop = Math.abs(firstLabelY - (flipSnap.last.top - 4)) < 12 && Math.abs(firstLabelX - lastLabelX) < 44;
              const lastLabelY = overlapTop
                ? flipSnap.last.top + flipSnap.last.height + 12
                : flipSnap.last.top >= 16
                  ? flipSnap.last.top - 4
                  : flipSnap.last.top + 12;
              return (
                <svg
                  data-testid="flip-xray-svg"
                  className="pointer-events-none absolute inset-0 z-20 size-full"
                >
                  {/* FIRST rect (amber dashed) */}
                  <rect
                    x={flipSnap.first.left}
                    y={flipSnap.first.top}
                    width={flipSnap.first.width}
                    height={flipSnap.first.height}
                    rx={6}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    className="text-amber-500"
                  />
                  <text
                    x={firstLabelX}
                    y={firstLabelY}
                    fill="currentColor"
                    fontSize="10"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                    className="text-amber-600 dark:text-amber-400"
                  >
                    FIRST
                  </text>

                  {/* LAST rect (emerald solid) */}
                  <rect
                    x={flipSnap.last.left}
                    y={flipSnap.last.top}
                    width={flipSnap.last.width}
                    height={flipSnap.last.height}
                    rx={6}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    className="text-emerald-500"
                  />
                  <text
                    x={lastLabelX}
                    y={lastLabelY}
                    fill="currentColor"
                    fontSize="10"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                    className="text-emerald-600 dark:text-emerald-400"
                  >
                    LAST
                  </text>

                  {/* Center vector */}
                  <line
                    x1={flipSnap.first.left + flipSnap.first.width / 2}
                    y1={flipSnap.first.top + flipSnap.first.height / 2}
                    x2={flipSnap.last.left + flipSnap.last.width / 2}
                    y2={flipSnap.last.top + flipSnap.last.height / 2}
                    stroke="currentColor"
                    strokeWidth={1.5}
                    strokeDasharray="2 2"
                    className="text-emerald-500/80"
                  />
                </svg>
              );
            })()}
          </div>
        </LayoutGroup>
      </div>
    </LabFrame>
  );
}
