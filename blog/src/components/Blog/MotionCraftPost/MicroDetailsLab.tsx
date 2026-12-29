import type { Point2D } from './physics';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Gauge,
  Magnet,
  MousePointerClick,
  Shield,
  ShieldOff,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { tactileAudio } from './haptics';
import { LabFrame } from './LabFrame';
import { labButtonClass } from './labStyles';
import { computeMagneticOffset, isPointInTriangle } from './physics';
import './motion-labs.css';

type MicroTab = 'origin' | 'triangle' | 'magnetic';

const MENU_ITEMS = [
  {
    id: 'physics',
    label: 'Physics Solver',
    actions: ['RK4 Spring Integrator', 'Damping Ratio (ζ)', 'Velocity Inheritance'],
  },
  {
    id: 'layout',
    label: 'Layout Morph',
    actions: ['FLIP Bounding Box', 'Shared layoutId', 'Aspect Scale Fix'],
  },
  {
    id: 'gesture',
    label: 'Gesture Spec',
    actions: ['Deceleration Cast', 'Rubber-Band Clamp', 'Detent Resolution'],
  },
  {
    id: 'compositor',
    label: 'Compositor',
    actions: ['Scroll Timeline', 'View Entry Range', 'Layer Promotion'],
  },
] as const;

const MAGNETIC_PILLS = [
  { id: 'deploy', label: 'Publish Draft' },
  { id: 'inspect', label: 'Inspect Frame' },
  { id: 'copy', label: 'Copy Easing' },
] as const;

interface TriangleViz {
  anchor: Point2D;
  topCorner: Point2D;
  bottomCorner: Point2D;
  cursor: Point2D;
  inside: boolean;
}

export function MicroDetailsLab() {
  const [tab, setTab] = useState<MicroTab>('origin');

  // Tab 1: Origin-aware & Asymmetric
  const [popoversOpen, setPopoversOpen] = useState(false);
  const [slowOrigin, setSlowOrigin] = useState(false);

  // Tab 2: Safe Aiming Triangle
  const [activeMenuId, setActiveMenuId] = useState<string>(MENU_ITEMS[0].id);
  const [safeTriangleOn, setSafeTriangleOn] = useState(true);
  const [showTriangleSvg, setShowTriangleSvg] = useState(true);
  const [protectedCount, setProtectedCount] = useState(0);
  const [triViz, setTriViz] = useState<TriangleViz | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const anchorPointRef = useRef<Point2D | null>(null);

  // Tab 3: Magnetic Pill & Tactile Press
  const [magOffsets, setMagOffsets] = useState<Record<string, Point2D>>({});
  const [magSound, setMagSound] = useState(false);
  const [lastClickedPill, setLastClickedPill] = useState<string>('none');
  const [activePull, setActivePull] = useState<Point2D>({ x: 0, y: 0 });

  const originMult = slowOrigin ? 3.2 : 1;

  const getSubmenuCorners = useCallback((): { top: Point2D; bottom: Point2D } | null => {
    const container = menuContainerRef.current;
    const sub = submenuRef.current;
    if (!container || !sub)
      return null;
    const cr = container.getBoundingClientRect();
    const sr = sub.getBoundingClientRect();
    return {
      top: { x: sr.left - cr.left, y: sr.top - cr.top - 8 },
      bottom: { x: sr.left - cr.left, y: sr.bottom - cr.top + 8 },
    };
  }, []);

  const handleMenuContainerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const container = menuContainerRef.current;
    const corners = getSubmenuCorners();
    if (!container || !corners)
      return;
    const cr = container.getBoundingClientRect();
    const cursor = { x: e.clientX - cr.left, y: e.clientY - cr.top };

    if (!anchorPointRef.current) {
      anchorPointRef.current = cursor;
    }

    const inside = isPointInTriangle(cursor, anchorPointRef.current, corners.top, corners.bottom);
    setTriViz({
      anchor: anchorPointRef.current,
      topCorner: corners.top,
      bottomCorner: corners.bottom,
      cursor,
      inside,
    });
  }, [getSubmenuCorners]);

  const handleMenuItemEnter = useCallback((itemId: string, e: React.PointerEvent<HTMLButtonElement>) => {
    const container = menuContainerRef.current;
    const corners = getSubmenuCorners();
    if (!container || !corners) {
      setActiveMenuId(itemId);
      return;
    }
    const cr = container.getBoundingClientRect();
    const cursor = { x: e.clientX - cr.left, y: e.clientY - cr.top };

    if (
      safeTriangleOn
      && itemId !== activeMenuId
      && anchorPointRef.current
      && isPointInTriangle(cursor, anchorPointRef.current, corners.top, corners.bottom)
    ) {
      // Cursor is traveling diagonally inside the safe aiming triangle -> preserve current submenu!
      setProtectedCount((n) => n + 1);
      return;
    }

    anchorPointRef.current = cursor;
    setActiveMenuId(itemId);
    setTriViz({
      anchor: cursor,
      topCorner: corners.top,
      bottomCorner: corners.bottom,
      cursor,
      inside: false,
    });
  }, [activeMenuId, getSubmenuCorners, safeTriangleOn]);

  const handleMenuLeave = useCallback(() => {
    anchorPointRef.current = null;
    setTriViz(null);
  }, []);

  const handleMagneticMove = useCallback((id: string, e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const offset = computeMagneticOffset(
      { x: e.clientX, y: e.clientY },
      center,
      Math.max(rect.width, 96) * 0.85,
      11,
    );
    setMagOffsets((prev) => ({ ...prev, [id]: offset }));
    setActivePull(offset);
  }, []);

  const handleMagneticLeave = useCallback((id: string) => {
    setMagOffsets((prev) => ({ ...prev, [id]: { x: 0, y: 0 } }));
    setActivePull({ x: 0, y: 0 });
  }, []);

  const activeMenu = MENU_ITEMS.find((item) => item.id === activeMenuId) ?? MENU_ITEMS[0];

  return (
    <LabFrame
      index="LAB 04"
      title="Invisible Micro-Details (Origin · Aiming Triangle · Magnetic)"
      testId="motion-lab-micro"
      toolbar={(
        <div className="inline-flex rounded-md border border-border bg-background/80 p-0.5">
          <button
            type="button"
            data-testid="micro-tab-origin"
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer',
              tab === 'origin' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setTab('origin')}
          >
            <Compass className="size-3" />
            <span>Origin</span>
          </button>
          <button
            type="button"
            data-testid="micro-tab-triangle"
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer',
              tab === 'triangle' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setTab('triangle')}
          >
            <Shield className="size-3" />
            <span>Aiming △</span>
          </button>
          <button
            type="button"
            data-testid="micro-tab-magnetic"
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer',
              tab === 'magnetic' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setTab('magnetic')}
          >
            <Magnet className="size-3" />
            <span>Magnetic</span>
          </button>
        </div>
      )}
      footer={(
        <>
          {tab === 'origin' && (
            <>
              <span>origin-aware: enter 180ms / exit 105ms · naive: 260ms symmetric</span>
              <span>{`state: ${popoversOpen ? 'open' : 'closed'}`}</span>
            </>
          )}
          {tab === 'triangle' && (
            <>
              <span>
                safe zone:
                {' '}
                <strong className="text-foreground">{safeTriangleOn ? 'ON' : 'OFF'}</strong>
                {' · '}
                in triangle:
                {' '}
                <strong className={triViz?.inside ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'}>
                  {triViz ? String(triViz.inside) : 'idle'}
                </strong>
              </span>
              <span>{`protected diagonal crossings: ${protectedCount}`}</span>
            </>
          )}
          {tab === 'magnetic' && (
            <>
              <span>{`pull: (${activePull.x.toFixed(1)}, ${activePull.y.toFixed(1)}) px`}</span>
              <span>{`last trigger: ${lastClickedPill}`}</span>
            </>
          )}
        </>
      )}
    >
      <div className="p-3">
        {/* TAB 1: Origin-Aware & Asymmetric Enter/Exit */}
        {tab === 'origin' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                두 팝오버를 동시에 여닫아 transform-origin과 비대칭 exit 속도를 비교하세요.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="origin-slowmo-btn"
                  className={labButtonClass(slowOrigin)}
                  onClick={() => setSlowOrigin((v) => !v)}
                >
                  <Gauge className="size-3.5" />
                  <span>{slowOrigin ? '0.3× Slow' : '1× Speed'}</span>
                </button>
                <button
                  type="button"
                  data-testid="origin-toggle-btn"
                  className={labButtonClass(popoversOpen)}
                  onClick={() => setPopoversOpen((v) => !v)}
                >
                  <MousePointerClick className="size-3.5" />
                  <span>{popoversOpen ? 'Close Both' : 'Open Both'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Origin-aware + Asymmetric */}
              <div className="ml-grid-stage relative min-h-[176px] rounded-md border border-border bg-muted/20 p-3">
                <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-emerald-600 dark:text-emerald-400">Origin-Aware · Asymmetric</span>
                  <span className="text-muted-foreground">origin: top-left</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPopoversOpen((v) => !v)}
                  className={labButtonClass(popoversOpen)}
                >
                  Actions
                </button>
                <AnimatePresence>
                  {popoversOpen && (
                    <motion.div
                      data-testid="popover-origin-aware"
                      initial={{ opacity: 0, scale: 0.92, y: -4 }}
                      animate={{
                        opacity: 1,
                        scale: 1,
                        y: 0,
                        transition: { duration: 0.18 * originMult, ease: [0.22, 1, 0.36, 1] },
                      }}
                      exit={{
                        opacity: 0,
                        scale: 0.95,
                        y: -3,
                        transition: { duration: 0.105 * originMult, ease: [0.4, 0, 1, 1] },
                      }}
                      style={{ transformOrigin: 'top left' }}
                      className="mt-1.5 w-44 rounded-lg border border-emerald-500/50 bg-card p-1.5 shadow-lg"
                    >
                      {['Duplicate Layer', 'Copy Keyframes', 'Reset Spring'].map((label) => (
                        <div
                          key={label}
                          className="rounded px-2 py-1 text-xs text-foreground hover:bg-muted"
                        >
                          {label}
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Naive Center + Symmetric */}
              <div className="ml-grid-stage relative min-h-[176px] rounded-md border border-border bg-muted/20 p-3">
                <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-amber-600 dark:text-amber-400">Naive Center · Symmetric</span>
                  <span className="text-muted-foreground">origin: center</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPopoversOpen((v) => !v)}
                  className={labButtonClass(popoversOpen)}
                >
                  Actions
                </button>
                <AnimatePresence>
                  {popoversOpen && (
                    <motion.div
                      data-testid="popover-naive"
                      initial={{ opacity: 0, scale: 0.84 }}
                      animate={{
                        opacity: 1,
                        scale: 1,
                        transition: { duration: 0.26 * originMult, ease: 'easeInOut' },
                      }}
                      exit={{
                        opacity: 0,
                        scale: 0.84,
                        transition: { duration: 0.26 * originMult, ease: 'easeInOut' },
                      }}
                      style={{ transformOrigin: 'center center' }}
                      className="mt-1.5 w-44 rounded-lg border border-border bg-card p-1.5 shadow-lg"
                    >
                      {['Duplicate Layer', 'Copy Keyframes', 'Reset Spring'].map((label) => (
                        <div
                          key={label}
                          className="rounded px-2 py-1 text-xs text-foreground hover:bg-muted"
                        >
                          {label}
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Safe Aiming Triangle */}
        {tab === 'triangle' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                왼쪽 항목에서 오른쪽 서브메뉴로 대각선 이동할 때 보호 삼각형을 확인해 보세요.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="triangle-safe-toggle"
                  className={labButtonClass(safeTriangleOn)}
                  onClick={() => setSafeTriangleOn((v) => !v)}
                >
                  {safeTriangleOn ? <Shield className="size-3.5" /> : <ShieldOff className="size-3.5" />}
                  <span>{`Safe Zone ${safeTriangleOn ? 'ON' : 'OFF'}`}</span>
                </button>
                <button
                  type="button"
                  data-testid="triangle-svg-toggle"
                  className={labButtonClass(showTriangleSvg)}
                  onClick={() => setShowTriangleSvg((v) => !v)}
                >
                  {showTriangleSvg ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                  <span>SVG</span>
                </button>
              </div>
            </div>

            <div
              ref={menuContainerRef}
              onPointerMove={handleMenuContainerMove}
              onPointerLeave={handleMenuLeave}
              className="ml-grid-stage relative grid grid-cols-1 gap-3 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
            >
              {/* Left primary menu */}
              <div className="relative z-10 space-y-1 rounded-md border border-border bg-card p-1.5 shadow-sm">
                {MENU_ITEMS.map((item) => {
                  const active = item.id === activeMenuId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`triangle-menu-${item.id}`}
                      onPointerEnter={(e) => handleMenuItemEnter(item.id, e)}
                      onClick={() => setActiveMenuId(item.id)}
                      className={cn(
                        'flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'text-foreground hover:bg-muted',
                      )}
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="size-3.5 opacity-60" />
                    </button>
                  );
                })}
              </div>

              {/* Right contextual submenu */}
              <div
                ref={submenuRef}
                data-testid="triangle-submenu"
                className="relative z-10 flex flex-col justify-between rounded-md border border-border bg-card p-2.5 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="px-1.5 pb-1 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    {activeMenu.label}
                  </div>
                  {activeMenu.actions.map((action) => (
                    <div
                      key={action}
                      className="rounded px-2 py-1.5 text-xs text-foreground transition-colors hover:bg-muted"
                    >
                      {action}
                    </div>
                  ))}
                </div>
                <div className="mt-2 border-t border-border pt-1.5 font-mono text-[10px] text-muted-foreground">
                  Diagonal hover stays locked while pointer ∈ △(P₀, T, B)
                </div>
              </div>

              {/* Live SVG Aiming Triangle Overlay */}
              {showTriangleSvg && (
                <svg
                  data-testid="triangle-debug-svg"
                  className="pointer-events-none absolute inset-0 z-20 size-full"
                >
                  {triViz
                    ? (
                        <>
                          <polygon
                            points={`${triViz.anchor.x},${triViz.anchor.y} ${triViz.topCorner.x},${triViz.topCorner.y} ${triViz.bottomCorner.x},${triViz.bottomCorner.y}`}
                            fill="currentColor"
                            fillOpacity={safeTriangleOn ? (triViz.inside ? 0.22 : 0.11) : 0.05}
                            stroke="currentColor"
                            strokeWidth={1.5}
                            strokeDasharray={safeTriangleOn ? undefined : '4 4'}
                            className={safeTriangleOn ? 'text-emerald-500' : 'text-amber-500'}
                          />
                          <circle cx={triViz.anchor.x} cy={triViz.anchor.y} r={3.5} fill="currentColor" className="text-emerald-500" />
                          <circle cx={triViz.topCorner.x} cy={triViz.topCorner.y} r={3} fill="currentColor" className="text-emerald-500" />
                          <circle cx={triViz.bottomCorner.x} cy={triViz.bottomCorner.y} r={3} fill="currentColor" className="text-emerald-500" />
                        </>
                      )
                    : (
                        <polygon
                          points="140,42 260,16 260,170"
                          fill="currentColor"
                          fillOpacity={0.07}
                          stroke="currentColor"
                          strokeWidth={1}
                          strokeDasharray="4 4"
                          className="text-emerald-500/60"
                        />
                      )}
                </svg>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Magnetic Pill & Tactile Press */}
        {tab === 'magnetic' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                커서를 버튼 주변으로 천천히 움직여 스프링 자석 인력과 프레스 스케일을 느껴보세요.
              </span>
              <button
                type="button"
                data-testid="magnetic-sound-toggle"
                className={labButtonClass(magSound)}
                onClick={() => {
                  const next = !magSound;
                  setMagSound(next);
                  tactileAudio.play('tick', next);
                }}
              >
                {magSound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
                <span>Click Audio</span>
              </button>
            </div>

            <div className="ml-grid-stage flex min-h-[152px] flex-wrap items-center justify-center gap-4 rounded-md border border-border bg-muted/20 p-6">
              {MAGNETIC_PILLS.map((pill) => {
                const offset = magOffsets[pill.id] ?? { x: 0, y: 0 };
                return (
                  <motion.button
                    key={pill.id}
                    type="button"
                    data-testid={`magnetic-pill-${pill.id}`}
                    onPointerMove={(e) => handleMagneticMove(pill.id, e)}
                    onPointerLeave={() => handleMagneticLeave(pill.id)}
                    onPointerDown={() => {
                      tactileAudio.play('pop', magSound);
                      setLastClickedPill(pill.label);
                    }}
                    animate={{ x: offset.x, y: offset.y }}
                    whileTap={{ scale: 0.95 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 20, mass: 0.6 }}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground shadow-sm transition-colors hover:border-emerald-500/70 cursor-pointer"
                  >
                    <Sparkles className="size-3.5 text-emerald-500" />
                    <span>{pill.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </LabFrame>
  );
}
