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
  Play,
  Shield,
  ShieldOff,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [simulatingDiagonal, setSimulatingDiagonal] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const menuButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const anchorPointRef = useRef<Point2D | null>(null);
  const touchDraggingMenuRef = useRef(false);
  const activeMenuIdRef = useRef<string>(activeMenuId);
  activeMenuIdRef.current = activeMenuId;
  const safeTriangleOnRef = useRef(safeTriangleOn);
  safeTriangleOnRef.current = safeTriangleOn;
  const simRafRef = useRef<number>(0);

  // Tab 3: Magnetic Pill & Tactile Press
  const [magOffsets, setMagOffsets] = useState<Record<string, Point2D>>({});
  const [magSound, setMagSound] = useState(false);
  const [lastClickedPill, setLastClickedPill] = useState<string>('none');
  const [activePull, setActivePull] = useState<Point2D>({ x: 0, y: 0 });

  const originMult = slowOrigin ? 3.2 : 1;

  useEffect(() => {
    return () => {
      if (simRafRef.current) {
        window.cancelAnimationFrame(simRafRef.current);
      }
    };
  }, []);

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

  const findMenuItemAtPoint = useCallback((localPt: Point2D): string | null => {
    const container = menuContainerRef.current;
    if (!container)
      return null;
    const cr = container.getBoundingClientRect();
    for (const item of MENU_ITEMS) {
      const btn = menuButtonsRef.current.get(item.id);
      if (!btn)
        continue;
      const br = btn.getBoundingClientRect();
      const left = br.left - cr.left;
      const right = br.right - cr.left;
      const top = br.top - cr.top;
      const bottom = br.bottom - cr.top;
      if (localPt.x >= left && localPt.x <= right && localPt.y >= top && localPt.y <= bottom) {
        return item.id;
      }
    }
    return null;
  }, []);

  const evaluatePointerAtLocalPoint = useCallback((cursor: Point2D, hoveredItemId: string | null) => {
    const corners = getSubmenuCorners();
    if (!corners)
      return;

    if (!anchorPointRef.current) {
      anchorPointRef.current = cursor;
    }

    const inside = isPointInTriangle(cursor, anchorPointRef.current, corners.top, corners.bottom);
    if (hoveredItemId && hoveredItemId !== activeMenuIdRef.current) {
      if (safeTriangleOnRef.current && inside) {
        setProtectedCount((n) => n + 1);
      }
      else {
        anchorPointRef.current = cursor;
        activeMenuIdRef.current = hoveredItemId;
        setActiveMenuId(hoveredItemId);
      }
    }

    setTriViz({
      anchor: anchorPointRef.current,
      topCorner: corners.top,
      bottomCorner: corners.bottom,
      cursor,
      inside,
    });
  }, [getSubmenuCorners]);

  const stopDiagonalSimulation = useCallback(() => {
    if (simRafRef.current) {
      window.cancelAnimationFrame(simRafRef.current);
      simRafRef.current = 0;
    }
    setSimulatingDiagonal(false);
  }, []);

  const handleMenuContainerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const container = menuContainerRef.current;
    const corners = getSubmenuCorners();
    if (!container || !corners)
      return;
    // On touch/pen, only track while dragging with finger down
    if (e.pointerType !== 'mouse' && !touchDraggingMenuRef.current)
      return;
    const cr = container.getBoundingClientRect();
    const cursor = { x: e.clientX - cr.left, y: e.clientY - cr.top };

    if (e.pointerType !== 'mouse') {
      const hitId = findMenuItemAtPoint(cursor);
      evaluatePointerAtLocalPoint(cursor, hitId);
      return;
    }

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
  }, [evaluatePointerAtLocalPoint, findMenuItemAtPoint, getSubmenuCorners]);

  const handleMenuContainerPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse')
      return;
    stopDiagonalSimulation();
    const container = menuContainerRef.current;
    const corners = getSubmenuCorners();
    if (!container || !corners)
      return;
    const cr = container.getBoundingClientRect();
    const cursor = { x: e.clientX - cr.left, y: e.clientY - cr.top };
    const hitId = findMenuItemAtPoint(cursor);
    if (!hitId)
      return;

    touchDraggingMenuRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    catch {
      // Ignore synthetic/iOS capture errors
    }
    anchorPointRef.current = cursor;
    activeMenuIdRef.current = hitId;
    setActiveMenuId(hitId);
    setTriViz({
      anchor: cursor,
      topCorner: corners.top,
      bottomCorner: corners.bottom,
      cursor,
      inside: false,
    });
  }, [findMenuItemAtPoint, getSubmenuCorners, stopDiagonalSimulation]);

  const handleMenuContainerPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse')
      return;
    touchDraggingMenuRef.current = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    catch {
      // Ignore release race
    }
  }, []);

  const handleMenuItemEnter = useCallback((itemId: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse')
      return;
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

  const handleMenuItemClick = useCallback((itemId: string) => {
    stopDiagonalSimulation();
    setActiveMenuId(itemId);
    activeMenuIdRef.current = itemId;
    const container = menuContainerRef.current;
    const btn = menuButtonsRef.current.get(itemId);
    const corners = getSubmenuCorners();
    if (container && btn && corners) {
      const cr = container.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      const anchor = {
        x: br.left - cr.left + br.width * 0.55,
        y: br.top - cr.top + br.height * 0.5,
      };
      anchorPointRef.current = anchor;
      setTriViz({
        anchor,
        topCorner: corners.top,
        bottomCorner: corners.bottom,
        cursor: anchor,
        inside: false,
      });
    }
  }, [getSubmenuCorners, stopDiagonalSimulation]);

  const handleSimulateDiagonal = useCallback(() => {
    stopDiagonalSimulation();
    const container = menuContainerRef.current;
    const firstBtn = menuButtonsRef.current.get(MENU_ITEMS[0].id);
    const sub = submenuRef.current;
    const corners = getSubmenuCorners();
    if (!container || !firstBtn || !sub || !corners)
      return;

    const cr = container.getBoundingClientRect();
    const br = firstBtn.getBoundingClientRect();
    const sr = sub.getBoundingClientRect();

    // Start on item 0 (Physics Solver), then glide diagonally down-right across lower menu items into the bottom of the submenu
    const startPt: Point2D = {
      x: br.left - cr.left + br.width * 0.35,
      y: br.top - cr.top + br.height * 0.5,
    };
    const endPt: Point2D = {
      x: sr.left - cr.left + Math.min(28, sr.width * 0.25),
      y: sr.bottom - cr.top - 24,
    };

    activeMenuIdRef.current = MENU_ITEMS[0].id;
    setActiveMenuId(MENU_ITEMS[0].id);
    anchorPointRef.current = startPt;
    setSimulatingDiagonal(true);

    let lastCrossedItem: string | null = MENU_ITEMS[0].id;
    const durationMs = 1100;
    const startTs = performance.now();

    const step = (now: number) => {
      const progress = Math.min((now - startTs) / durationMs, 1);
      // Slight curved ease so diagonal visibly sweeps across item 2 & 3 inside the cone
      const eased = progress < 0.5
        ? 2 * progress * progress
        : 1 - ((-2 * progress + 2) ** 2) / 2;
      const cursor: Point2D = {
        x: startPt.x + (endPt.x - startPt.x) * eased,
        y: startPt.y + (endPt.y - startPt.y) * eased,
      };
      const hitId = findMenuItemAtPoint(cursor);
      const triggerHit = hitId && hitId !== lastCrossedItem ? hitId : null;
      if (hitId)
        lastCrossedItem = hitId;
      evaluatePointerAtLocalPoint(cursor, triggerHit);

      if (progress < 1) {
        simRafRef.current = window.requestAnimationFrame(step);
      }
      else {
        simRafRef.current = 0;
        setSimulatingDiagonal(false);
      }
    };

    simRafRef.current = window.requestAnimationFrame(step);
  }, [evaluatePointerAtLocalPoint, findMenuItemAtPoint, getSubmenuCorners, stopDiagonalSimulation]);

  const handleMenuLeave = useCallback(() => {
    if (simRafRef.current)
      return;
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

  const handleMagneticDown = useCallback((id: string, label: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (magSound)
      tactileAudio.unlock();
    tactileAudio.play('pop', magSound);
    setLastClickedPill(label);
    handleMagneticMove(id, e);
    if (e.pointerType !== 'mouse') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      catch {
        // Ignore synthetic/iOS capture errors
      }
    }
  }, [handleMagneticMove, magSound]);

  const handleMagneticUp = useCallback((id: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }
      catch {
        // Ignore release race
      }
      handleMagneticLeave(id);
    }
  }, [handleMagneticLeave]);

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
              'inline-flex h-7 touch-manipulation items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer sm:h-6',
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
              'inline-flex h-7 touch-manipulation items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer sm:h-6',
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
              'inline-flex h-7 touch-manipulation items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer sm:h-6',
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
              <span data-testid="triangle-protected-count">{`protected diagonal crossings: ${protectedCount}`}</span>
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
              <div className="ml-grid-stage relative min-h-[176px] overflow-hidden rounded-md border border-border bg-muted/20 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-1 font-mono text-[11px]">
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
                      className="mt-1.5 w-44 max-w-full rounded-lg border border-emerald-500/50 bg-card p-1.5 shadow-lg"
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
              <div className="ml-grid-stage relative min-h-[176px] overflow-hidden rounded-md border border-border bg-muted/20 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-1 font-mono text-[11px]">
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
                      className="mt-1.5 w-44 max-w-full rounded-lg border border-border bg-card p-1.5 shadow-lg"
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
                항목에서 서브메뉴로 대각선 드래그하거나, 모바일에서는
                {' '}
                <strong>Simulate</strong>
                로 보호 삼각형을 체험해 보세요.
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="triangle-simulate-btn"
                  className={labButtonClass(simulatingDiagonal)}
                  onClick={handleSimulateDiagonal}
                >
                  <Play className="size-3" />
                  <span>{simulatingDiagonal ? 'Simulating…' : 'Simulate △'}</span>
                </button>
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
              onPointerDown={handleMenuContainerPointerDown}
              onPointerMove={handleMenuContainerMove}
              onPointerUp={handleMenuContainerPointerUp}
              onPointerCancel={handleMenuContainerPointerUp}
              onPointerLeave={handleMenuLeave}
              className="ml-grid-stage ml-no-callout relative grid grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] gap-2 overflow-hidden rounded-md border border-border bg-muted/20 p-2 sm:gap-3 sm:p-3"
            >
              {/* Left primary menu (touch-none enables smooth diagonal touch-drag across items) */}
              <div className="relative z-10 touch-none space-y-1 rounded-md border border-border bg-card p-1 shadow-sm sm:p-1.5">
                {MENU_ITEMS.map((item) => {
                  const active = item.id === activeMenuId;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        if (el)
                          menuButtonsRef.current.set(item.id, el);
                        else
                          menuButtonsRef.current.delete(item.id);
                      }}
                      type="button"
                      data-testid={`triangle-menu-${item.id}`}
                      onPointerEnter={(e) => handleMenuItemEnter(item.id, e)}
                      onClick={() => handleMenuItemClick(item.id)}
                      className={cn(
                        'flex w-full touch-none items-center justify-between gap-1 rounded px-2 py-2 text-left text-[11px] font-medium transition-colors cursor-pointer sm:px-2.5 sm:text-xs',
                        active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'text-foreground hover:bg-muted',
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                      <ChevronRight className="size-3 shrink-0 opacity-60 sm:size-3.5" />
                    </button>
                  );
                })}
              </div>

              {/* Right contextual submenu */}
              <div
                ref={submenuRef}
                data-testid="triangle-submenu"
                className="relative z-10 flex min-w-0 flex-col justify-between rounded-md border border-border bg-card p-2 shadow-sm sm:p-2.5"
              >
                <div className="space-y-1">
                  <div
                    data-testid="triangle-submenu-title"
                    className="truncate px-1 pb-1 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 sm:px-1.5"
                  >
                    {activeMenu.label}
                  </div>
                  {activeMenu.actions.map((action) => (
                    <div
                      key={action}
                      className="truncate rounded px-1.5 py-1.5 text-[11px] text-foreground transition-colors hover:bg-muted sm:px-2 sm:text-xs"
                    >
                      {action}
                    </div>
                  ))}
                </div>
                <div className="mt-2 border-t border-border pt-1.5 font-mono text-[9px] leading-tight text-muted-foreground sm:text-[10px]">
                  Diagonal move stays locked while P ∈ △(P₀, T, B)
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
                            fillOpacity={safeTriangleOn ? (triViz.inside ? 0.24 : 0.12) : 0.06}
                            stroke="currentColor"
                            strokeWidth={1.5}
                            strokeDasharray={safeTriangleOn ? undefined : '4 4'}
                            className={safeTriangleOn ? 'text-emerald-500' : 'text-amber-500'}
                          />
                          <circle cx={triViz.anchor.x} cy={triViz.anchor.y} r={3.5} fill="currentColor" className="text-emerald-500" />
                          <circle cx={triViz.topCorner.x} cy={triViz.topCorner.y} r={3} fill="currentColor" className="text-emerald-500" />
                          <circle cx={triViz.bottomCorner.x} cy={triViz.bottomCorner.y} r={3} fill="currentColor" className="text-emerald-500" />
                          {/* Live virtual/touch cursor marker */}
                          <circle
                            cx={triViz.cursor.x}
                            cy={triViz.cursor.y}
                            r={5}
                            fill="currentColor"
                            fillOpacity={0.9}
                            stroke="white"
                            strokeWidth={1.5}
                            className={triViz.inside && safeTriangleOn ? 'text-emerald-500' : 'text-amber-500'}
                          />
                        </>
                      )
                    : (
                        <polygon
                          points="96,38 164,14 164,158"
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
                커서를 올리거나 손가락으로 버튼을 누른 채 살짝 드래그해 스프링 자석 인력을 느껴보세요.
              </span>
              <button
                type="button"
                data-testid="magnetic-sound-toggle"
                className={labButtonClass(magSound)}
                onClick={() => {
                  const next = !magSound;
                  setMagSound(next);
                  if (next)
                    tactileAudio.unlock();
                  tactileAudio.play('tick', next);
                }}
              >
                {magSound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
                <span>Click Audio</span>
              </button>
            </div>

            <div className="ml-grid-stage flex min-h-[152px] flex-wrap items-center justify-center gap-3 rounded-md border border-border bg-muted/20 p-4 sm:gap-4 sm:p-6">
              {MAGNETIC_PILLS.map((pill) => {
                const offset = magOffsets[pill.id] ?? { x: 0, y: 0 };
                return (
                  <motion.button
                    key={pill.id}
                    type="button"
                    data-testid={`magnetic-pill-${pill.id}`}
                    onPointerDown={(e) => handleMagneticDown(pill.id, pill.label, e)}
                    onPointerMove={(e) => handleMagneticMove(pill.id, e)}
                    onPointerUp={(e) => handleMagneticUp(pill.id, e)}
                    onPointerCancel={(e) => handleMagneticUp(pill.id, e)}
                    onPointerLeave={() => handleMagneticLeave(pill.id)}
                    animate={{ x: offset.x, y: offset.y }}
                    whileTap={{ scale: 0.95 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 20, mass: 0.6 }}
                    className="ml-no-callout inline-flex h-10 touch-none items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground shadow-sm transition-colors hover:border-emerald-500/70 cursor-pointer"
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
