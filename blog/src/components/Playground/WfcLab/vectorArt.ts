import type { Sockets, Tile } from './types';
import { createRng } from './wfcEngine';

/* -------------------------------------------------------------------------- */
/* Shared helpers. All drawing happens in unit coordinates (0..1 per tile).    */
/* -------------------------------------------------------------------------- */

const EDGE_MID: readonly (readonly [number, number])[] = [
  [0.5, 0],
  [1, 0.5],
  [0.5, 1],
  [0, 0.5],
];

/** Tile corner shared by two adjacent edges, indexed by the lower edge number. */
const SHARED_CORNER: Record<string, readonly [number, number]> = {
  '0,1': [1, 0],
  '1,2': [1, 1],
  '2,3': [0, 1],
  '0,3': [0, 0],
};

export const VECTOR_VARIANTS = 3;

function connections(sockets: Sockets, mark: string): number[] {
  const list: number[] = [];
  sockets.forEach((socket, index) => {
    if (socket === mark)
      list.push(index);
  });
  return list;
}

/** Builds the centre line of a connected tile: straight, a quarter arc, or arms meeting in the middle. */
function connectionPath(ctx: CanvasRenderingContext2D, dirs: readonly number[], armEnd = 0.5): void {
  ctx.beginPath();
  if (dirs.length === 2) {
    const [a, b] = dirs;
    if (b - a === 2) {
      ctx.moveTo(...EDGE_MID[a]);
      ctx.lineTo(...EDGE_MID[b]);
      return;
    }
    const [cx, cy] = SHARED_CORNER[`${a},${b}`];
    const [sx, sy] = EDGE_MID[a];
    const [ex, ey] = EDGE_MID[b];
    const start = Math.atan2(sy - cy, sx - cx);
    const end = Math.atan2(ey - cy, ex - cx);
    let delta = end - start;
    while (delta > Math.PI)
      delta -= Math.PI * 2;
    while (delta < -Math.PI)
      delta += Math.PI * 2;
    ctx.moveTo(sx, sy);
    ctx.arc(cx, cy, 0.5, start, end, delta < 0);
    return;
  }
  for (const dir of dirs) {
    const [x, y] = EDGE_MID[dir];
    ctx.moveTo(x, y);
    ctx.lineTo(x + (0.5 - x) * (armEnd / 0.5), y + (0.5 - y) * (armEnd / 0.5));
  }
}

function stroke(ctx: CanvasRenderingContext2D, color: string, width: number, cap: CanvasLineCap = 'butt'): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, edge?: string, edgeWidth = 0.02): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = edgeWidth;
    ctx.stroke();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function rotateAround(ctx: CanvasRenderingContext2D, quarterTurns: number): void {
  ctx.translate(0.5, 0.5);
  ctx.rotate((quarterTurns * Math.PI) / 2);
  ctx.translate(-0.5, -0.5);
}

/* -------------------------------------------------------------------------- */
/* Circuit                                                                    */
/* -------------------------------------------------------------------------- */

const PCB = {
  board: '#0f5240',
  boardDark: '#0b4333',
  boardDot: '#0a3b2d',
  halo: '#0a3a2c',
  copper: '#e0ac45',
  copperLight: '#f7dc92',
  copperDark: '#93661a',
  silver: '#d4d9e1',
  silverDark: '#8c94a3',
  chip: '#1a202c',
  chipLight: '#2c3548',
  chipEdge: '#445068',
};

function paintTrace(ctx: CanvasRenderingContext2D, dirs: readonly number[]): void {
  if (dirs.length === 0)
    return;
  // The same geometry three times: halo, copper, highlight.
  connectionPath(ctx, dirs);
  stroke(ctx, PCB.halo, 0.2);
  connectionPath(ctx, dirs);
  stroke(ctx, PCB.copper, 0.125);
  connectionPath(ctx, dirs);
  stroke(ctx, 'rgba(255,238,180,0.55)', 0.036);
  if (dirs.length >= 3) {
    disc(ctx, 0.5, 0.5, 0.115, PCB.copper, PCB.copperDark, 0.03);
    disc(ctx, 0.5, 0.5, 0.04, PCB.copperLight);
  }
}

function paintVia(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  disc(ctx, x, y, 0.19, PCB.halo);
  disc(ctx, x, y, 0.165, PCB.copper, PCB.copperDark, 0.03);
  disc(ctx, x, y, 0.07, '#06241b');
  ctx.beginPath();
  ctx.arc(x, y, 0.12, Math.PI * 1.1, Math.PI * 1.65);
  stroke(ctx, 'rgba(255,238,180,0.7)', 0.025, 'round');
}

function paintBusStrands(ctx: CanvasRenderingContext2D, build: (offset: number) => void): void {
  const offsets = [-0.17, 0, 0.17];
  for (const offset of offsets) {
    build(offset);
    stroke(ctx, PCB.halo, 0.135);
  }
  for (const offset of offsets) {
    build(offset);
    stroke(ctx, PCB.copper, 0.075);
  }
  for (const offset of offsets) {
    build(offset);
    stroke(ctx, 'rgba(255,238,180,0.5)', 0.02);
  }
}

function paintChip(ctx: CanvasRenderingContext2D, sockets: Sockets, variant: number): void {
  const outward = sockets.map((socket) => socket !== 'c');
  const inset = 0.11;
  const left = outward[3] ? inset : 0;
  const right = outward[1] ? 1 - inset : 1;
  const top = outward[0] ? inset : 0;
  const bottom = outward[2] ? 1 - inset : 1;

  // Leads first, so the body sits on top of them.
  const leadSpots = [0.22, 0.5, 0.78];
  sockets.forEach((socket, dir) => {
    if (socket === 'c')
      return;
    for (const spot of leadSpots) {
      const isTrace = socket === '1' && spot === 0.5;
      ctx.save();
      ctx.translate(0.5, 0.5);
      ctx.rotate((dir * Math.PI) / 2);
      ctx.translate(-0.5, -0.5);
      const reachY = isTrace ? 0 : 0.045;
      if (isTrace) {
        ctx.beginPath();
        ctx.moveTo(0.5, 0);
        ctx.lineTo(0.5, inset + 0.02);
        stroke(ctx, PCB.halo, 0.2);
        ctx.beginPath();
        ctx.moveTo(0.5, 0);
        ctx.lineTo(0.5, inset + 0.02);
        stroke(ctx, PCB.copper, 0.125);
        ctx.beginPath();
        ctx.moveTo(0.5, 0);
        ctx.lineTo(0.5, inset + 0.02);
        stroke(ctx, 'rgba(255,238,180,0.55)', 0.036);
      }
      else {
        ctx.fillStyle = PCB.silver;
        ctx.fillRect(spot - 0.035, reachY + 0.03, 0.07, inset - 0.03 - reachY + 0.02);
        ctx.fillStyle = PCB.silverDark;
        ctx.fillRect(spot - 0.035, reachY + 0.03, 0.07, 0.015);
      }
      ctx.restore();
    }
  });

  const rounded = (a: boolean, b: boolean) => (a && b ? 0.12 : 0);
  const body = new Path2D();
  const rTL = rounded(outward[0], outward[3]);
  const rTR = rounded(outward[0], outward[1]);
  const rBR = rounded(outward[2], outward[1]);
  const rBL = rounded(outward[2], outward[3]);
  body.moveTo(left + rTL, top);
  body.lineTo(right - rTR, top);
  if (rTR)
    body.arcTo(right, top, right, top + rTR, rTR);
  body.lineTo(right, bottom - rBR);
  if (rBR)
    body.arcTo(right, bottom, right - rBR, bottom, rBR);
  body.lineTo(left + rBL, bottom);
  if (rBL)
    body.arcTo(left, bottom, left, bottom - rBL, rBL);
  body.lineTo(left, top + rTL);
  if (rTL)
    body.arcTo(left, top, left + rTL, top, rTL);
  body.closePath();

  const gradient = ctx.createLinearGradient(0, 0, 1, 1);
  gradient.addColorStop(0, PCB.chipLight);
  gradient.addColorStop(1, PCB.chip);
  ctx.fillStyle = gradient;
  ctx.fill(body);

  // Edge highlight only on the sides that face the board.
  ctx.save();
  ctx.clip(body);
  ctx.strokeStyle = PCB.chipEdge;
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  if (outward[0]) {
    ctx.moveTo(left, top + 0.015);
    ctx.lineTo(right, top + 0.015);
  }
  if (outward[3]) {
    ctx.moveTo(left + 0.015, top);
    ctx.lineTo(left + 0.015, bottom);
  }
  ctx.stroke();

  // Etched marks on the die; the variant moves them so a big chip does not look stamped.
  const rng = createRng(variant * 977 + 13);
  ctx.strokeStyle = 'rgba(138,160,200,0.2)';
  ctx.lineWidth = 0.022;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const y = 0.28 + i * 0.22 + (rng.next() - 0.5) * 0.04;
    const x0 = 0.2 + rng.next() * 0.12;
    const x1 = 0.6 + rng.next() * 0.2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  ctx.restore();

  if (outward.every(Boolean) || (outward[0] && outward[3] && !outward[1] && !outward[2])) {
    disc(ctx, left + 0.12, top + 0.12, 0.028, 'rgba(220,228,244,0.55)');
  }
}

function paintComponent(ctx: CanvasRenderingContext2D, art: string): void {
  const lead = (y0: number, y1: number) => {
    ctx.beginPath();
    ctx.moveTo(0.5, y0);
    ctx.lineTo(0.5, y1);
  };
  lead(0, 1);
  stroke(ctx, PCB.halo, 0.2);
  if (art === 'resistor') {
    lead(0, 1);
    stroke(ctx, PCB.copper, 0.125);
    roundRect(ctx, 0.37, 0.26, 0.26, 0.48, 0.07);
    ctx.fillStyle = '#e4d3a6';
    ctx.fill();
    ctx.strokeStyle = '#7d6c43';
    ctx.lineWidth = 0.022;
    ctx.stroke();
    const bands = ['#7a3e12', '#141414', '#c4302b'];
    bands.forEach((color, index) => {
      ctx.fillStyle = color;
      ctx.fillRect(0.37, 0.34 + index * 0.095, 0.26, 0.05);
    });
    ctx.fillStyle = '#c9a54a';
    ctx.fillRect(0.37, 0.64, 0.26, 0.04);
  }
  else if (art === 'capacitor') {
    lead(0, 0.42);
    stroke(ctx, PCB.copper, 0.125);
    lead(0.58, 1);
    stroke(ctx, PCB.copper, 0.125);
    for (const y of [0.42, 0.58]) {
      ctx.beginPath();
      ctx.moveTo(0.3, y);
      ctx.lineTo(0.7, y);
      stroke(ctx, PCB.halo, 0.09, 'round');
      ctx.beginPath();
      ctx.moveTo(0.3, y);
      ctx.lineTo(0.7, y);
      stroke(ctx, PCB.silver, 0.052, 'round');
    }
    roundRect(ctx, 0.34, 0.43, 0.32, 0.14, 0.02);
    ctx.fillStyle = 'rgba(37,99,235,0.55)';
    ctx.fill();
  }
  else {
    lead(0, 1);
    stroke(ctx, PCB.copper, 0.125);
    const glow = ctx.createRadialGradient(0.5, 0.5, 0.03, 0.5, 0.5, 0.46);
    glow.addColorStop(0, 'rgba(255,90,90,0.7)');
    glow.addColorStop(1, 'rgba(255,90,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1, 1);
    disc(ctx, 0.5, 0.5, 0.185, '#ef4444', '#7f1d1d', 0.03);
    disc(ctx, 0.46, 0.44, 0.06, 'rgba(255,255,255,0.75)');
  }
}

export function paintCircuitTile(ctx: CanvasRenderingContext2D, tile: Tile, size: number, variant: number): void {
  ctx.save();
  ctx.scale(size, size);
  ctx.fillStyle = PCB.board;
  ctx.fillRect(0, 0, 1, 1);

  const { art, sockets, rotation } = tile;
  if (art === 'blank') {
    disc(ctx, 0.5, 0.5, 0.022, PCB.boardDot);
    disc(ctx, 0.12 + variant * 0.07, 0.86 - variant * 0.05, 0.014, PCB.boardDot);
  }
  else if (art === 'wire') {
    paintTrace(ctx, connections(sockets, '1'));
    if (connections(sockets, '1').length === 1)
      paintVia(ctx, 0.5, 0.5);
  }
  else if (art === 'via') {
    const dirs = connections(sockets, '1');
    paintTrace(ctx, dirs);
    paintVia(ctx, 0.5, 0.5);
  }
  else if (art === 'bridge') {
    // The vertical trace runs underneath, the horizontal jumper arches over it.
    ctx.beginPath();
    ctx.moveTo(0.5, 0);
    ctx.lineTo(0.5, 1);
    stroke(ctx, PCB.halo, 0.2);
    ctx.beginPath();
    ctx.moveTo(0.5, 0);
    ctx.lineTo(0.5, 1);
    stroke(ctx, PCB.copper, 0.125);
    for (const [x0, x1] of [[0, 0.2], [0.8, 1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x0, 0.5);
      ctx.lineTo(x1, 0.5);
      stroke(ctx, PCB.halo, 0.2);
      ctx.beginPath();
      ctx.moveTo(x0, 0.5);
      ctx.lineTo(x1, 0.5);
      stroke(ctx, PCB.copper, 0.125);
    }
    ctx.beginPath();
    ctx.moveTo(0.2, 0.5);
    ctx.bezierCurveTo(0.28, 0.2, 0.72, 0.2, 0.8, 0.5);
    ctx.translate(0.012, 0.03);
    stroke(ctx, 'rgba(0,0,0,0.35)', 0.1, 'round');
    ctx.translate(-0.012, -0.03);
    ctx.beginPath();
    ctx.moveTo(0.2, 0.5);
    ctx.bezierCurveTo(0.28, 0.2, 0.72, 0.2, 0.8, 0.5);
    stroke(ctx, PCB.silverDark, 0.085, 'round');
    ctx.beginPath();
    ctx.moveTo(0.2, 0.5);
    ctx.bezierCurveTo(0.28, 0.2, 0.72, 0.2, 0.8, 0.5);
    stroke(ctx, PCB.silver, 0.05, 'round');
    disc(ctx, 0.2, 0.5, 0.06, PCB.copperLight, PCB.copperDark, 0.02);
    disc(ctx, 0.8, 0.5, 0.06, PCB.copperLight, PCB.copperDark, 0.02);
  }
  else if (art === 'resistor' || art === 'capacitor' || art === 'led') {
    ctx.save();
    rotateAround(ctx, rotation);
    paintComponent(ctx, art);
    ctx.restore();
  }
  else if (art === 'bus') {
    const dirs = connections(sockets, '2');
    if (dirs.length === 2 && dirs[1] - dirs[0] === 2) {
      const [a] = dirs;
      paintBusStrands(ctx, (offset) => {
        ctx.beginPath();
        if (a === 0) {
          ctx.moveTo(0.5 + offset, 0);
          ctx.lineTo(0.5 + offset, 1);
        }
        else {
          ctx.moveTo(1, 0.5 + offset);
          ctx.lineTo(0, 0.5 + offset);
        }
      });
    }
    else if (dirs.length === 2) {
      const [a, b] = dirs;
      const [cx, cy] = SHARED_CORNER[`${a},${b}`];
      paintBusStrands(ctx, (offset) => {
        const startPoint = EDGE_MID[a];
        const endPoint = EDGE_MID[b];
        const sx = startPoint[0] + (a % 2 === 0 ? offset : 0);
        const sy = startPoint[1] + (a % 2 === 1 ? offset : 0);
        const ex = endPoint[0] + (b % 2 === 0 ? offset : 0);
        const ey = endPoint[1] + (b % 2 === 1 ? offset : 0);
        const startAngle = Math.atan2(sy - cy, sx - cx);
        const endAngle = Math.atan2(ey - cy, ex - cx);
        let delta = endAngle - startAngle;
        while (delta > Math.PI)
          delta -= Math.PI * 2;
        while (delta < -Math.PI)
          delta += Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(cx, cy, Math.hypot(sx - cx, sy - cy), startAngle, endAngle, delta < 0);
      });
    }
  }
  else if (art === 'busStep') {
    ctx.save();
    rotateAround(ctx, rotation);
    paintBusStrands(ctx, (offset) => {
      ctx.beginPath();
      ctx.moveTo(0.5 + offset, 0);
      ctx.lineTo(0.5 + offset, 0.16);
      ctx.lineTo(0.5, 0.46);
    });
    ctx.beginPath();
    ctx.moveTo(0.5, 0.46);
    ctx.lineTo(0.5, 1);
    stroke(ctx, PCB.halo, 0.2);
    ctx.beginPath();
    ctx.moveTo(0.5, 0.46);
    ctx.lineTo(0.5, 1);
    stroke(ctx, PCB.copper, 0.125);
    disc(ctx, 0.5, 0.48, 0.095, PCB.copper, PCB.copperDark, 0.028);
    disc(ctx, 0.5, 0.48, 0.035, PCB.copperLight);
    ctx.restore();
  }
  else if (art === 'busEnd') {
    ctx.save();
    rotateAround(ctx, rotation);
    paintBusStrands(ctx, (offset) => {
      ctx.beginPath();
      ctx.moveTo(0.5 + offset, 0);
      ctx.lineTo(0.5 + offset, 0.5);
    });
    roundRect(ctx, 0.13, 0.46, 0.74, 0.34, 0.04);
    ctx.fillStyle = PCB.chip;
    ctx.fill();
    ctx.strokeStyle = PCB.chipEdge;
    ctx.lineWidth = 0.025;
    ctx.stroke();
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = PCB.copper;
      ctx.fillRect(0.2 + i * 0.13, 0.52, 0.07, 0.07);
      ctx.fillStyle = 'rgba(255,238,180,0.5)';
      ctx.fillRect(0.2 + i * 0.13, 0.52, 0.07, 0.02);
    }
    ctx.restore();
  }
  else if (art === 'chip') {
    paintChip(ctx, sockets, variant);
  }
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Roads                                                                      */
/* -------------------------------------------------------------------------- */

const TOWN = {
  grass: ['#88c76b', '#86c569', '#8ac96d'],
  grassTuft: '#69a853',
  asphalt: '#5b6171',
  curb: '#c8c3b3',
  curbShadow: '#9c9889',
  dash: '#f2e7a6',
  water: '#59b3ec',
  waterEdge: '#2f86c0',
  bank: '#d6c490',
  leaf: '#3f9b53',
  leafLight: '#58b66b',
  leafEdge: '#276f3c',
  roofs: ['#c2542d', '#a83a3a', '#3f6ea8', '#8a5a3c'],
};

function paintRoadPath(ctx: CanvasRenderingContext2D, dirs: readonly number[]): void {
  connectionPath(ctx, dirs);
  stroke(ctx, TOWN.curbShadow, 0.46);
  connectionPath(ctx, dirs);
  stroke(ctx, TOWN.curb, 0.43);
  connectionPath(ctx, dirs);
  stroke(ctx, TOWN.asphalt, 0.35);
  if (dirs.length === 1) {
    disc(ctx, 0.5, 0.5, 0.235, TOWN.curbShadow);
    disc(ctx, 0.5, 0.5, 0.22, TOWN.curb);
    disc(ctx, 0.5, 0.5, 0.185, TOWN.asphalt);
    disc(ctx, 0.5, 0.5, 0.06, 'rgba(255,255,255,0.12)');
  }
  ctx.save();
  ctx.setLineDash([0.1, 0.1]);
  if (dirs.length === 2) {
    connectionPath(ctx, dirs);
    stroke(ctx, TOWN.dash, 0.028);
  }
  else if (dirs.length >= 3) {
    connectionPath(ctx, dirs, 0.25);
    stroke(ctx, TOWN.dash, 0.028);
  }
  else if (dirs.length === 1) {
    connectionPath(ctx, dirs, 0.3);
    stroke(ctx, TOWN.dash, 0.028);
  }
  ctx.restore();
}

function paintRiverPath(ctx: CanvasRenderingContext2D, dirs: readonly number[]): void {
  connectionPath(ctx, dirs);
  stroke(ctx, TOWN.bank, 0.46);
  connectionPath(ctx, dirs);
  stroke(ctx, TOWN.waterEdge, 0.37);
  connectionPath(ctx, dirs);
  stroke(ctx, TOWN.water, 0.31);
  if (dirs.length === 1) {
    disc(ctx, 0.5, 0.5, 0.25, TOWN.bank);
    disc(ctx, 0.5, 0.5, 0.215, TOWN.waterEdge);
    disc(ctx, 0.5, 0.5, 0.185, TOWN.water);
    disc(ctx, 0.5, 0.5, 0.07, 'rgba(255,255,255,0.35)');
  }
  ctx.save();
  ctx.setLineDash([0.07, 0.13]);
  connectionPath(ctx, dirs, dirs.length >= 3 ? 0.28 : 0.5);
  stroke(ctx, 'rgba(255,255,255,0.38)', 0.022);
  ctx.restore();
}

function paintHouse(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, variant: number): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const roof = TOWN.roofs[variant % TOWN.roofs.length];
  ctx.fillStyle = 'rgba(30,60,30,0.26)';
  roundRect(ctx, x + 0.025, y + 0.04, w, h, 0.03);
  ctx.fill();
  // Top-down gable roof: two slopes split by the ridge.
  roundRect(ctx, x, y, w, h, 0.03);
  ctx.fillStyle = roof;
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, h, 0.03);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, w / 2, h);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(x + w / 2, y, w / 2, h);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx, y + 0.012);
  ctx.lineTo(cx, y + h - 0.012);
  stroke(ctx, 'rgba(0,0,0,0.3)', 0.018, 'round');
  roundRect(ctx, x, y, w, h, 0.03);
  stroke(ctx, 'rgba(0,0,0,0.28)', 0.014);
  ctx.fillStyle = '#6b6f7c';
  ctx.fillRect(x + w * 0.62, y + h * 0.14, w * 0.12, h * 0.2);
}

function paintTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = 'rgba(25,60,35,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.2, y + r * 0.95, r * 0.95, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(x - r * 0.1, y + r * 0.45, r * 0.2, r * 0.5);
  disc(ctx, x, y, r, TOWN.leaf, TOWN.leafEdge, 0.022);
  disc(ctx, x - r * 0.3, y - r * 0.32, r * 0.5, TOWN.leafLight);
}

function paintGrassBase(ctx: CanvasRenderingContext2D, variant: number, tufts: number): void {
  ctx.fillStyle = TOWN.grass[variant % TOWN.grass.length];
  ctx.fillRect(0, 0, 1, 1);
  const rng = createRng(variant * 313 + 7);
  for (let i = 0; i < tufts; i += 1) {
    const x = 0.12 + rng.next() * 0.76;
    const y = 0.14 + rng.next() * 0.72;
    ctx.beginPath();
    ctx.moveTo(x - 0.03, y + 0.015);
    ctx.lineTo(x - 0.015, y - 0.03);
    ctx.moveTo(x, y + 0.02);
    ctx.lineTo(x, y - 0.04);
    ctx.moveTo(x + 0.03, y + 0.015);
    ctx.lineTo(x + 0.015, y - 0.03);
    stroke(ctx, TOWN.grassTuft, 0.014, 'round');
  }
}

export function paintRoadsTile(ctx: CanvasRenderingContext2D, tile: Tile, size: number, variant: number): void {
  ctx.save();
  ctx.scale(size, size);
  const { art, sockets, rotation } = tile;
  const rng = createRng(variant * 7919 + 101);

  if (art === 'grass') {
    paintGrassBase(ctx, variant, 3);
  }
  else if (art === 'trees') {
    paintGrassBase(ctx, variant, 1);
    const spots: [number, number, number][] = [
      [0.3 + rng.next() * 0.08, 0.32 + rng.next() * 0.08, 0.17 + rng.next() * 0.03],
      [0.68 + rng.next() * 0.06, 0.4 + rng.next() * 0.1, 0.15 + rng.next() * 0.03],
      [0.46 + rng.next() * 0.1, 0.72 + rng.next() * 0.06, 0.16 + rng.next() * 0.03],
    ];
    spots.sort((a, b) => a[1] - b[1]);
    for (const [x, y, r] of spots)
      paintTree(ctx, x, y, r);
  }
  else if (art === 'flowers') {
    paintGrassBase(ctx, variant, 2);
    const colors = ['#fde047', '#f9a8d4', '#ffffff', '#fb923c', '#c4b5fd'];
    for (let i = 0; i < 9; i += 1) {
      const x = 0.14 + rng.next() * 0.72;
      const y = 0.16 + rng.next() * 0.68;
      disc(ctx, x, y, 0.03, colors[Math.floor(rng.next() * colors.length)]);
      disc(ctx, x, y, 0.011, '#fef3c7');
    }
  }
  else if (art === 'pond') {
    paintGrassBase(ctx, variant, 2);
    const points = 9;
    const radii = Array.from({ length: points }, () => 0.24 + rng.next() * 0.09);
    const around = radii.map((r, i) => {
      const a = (i / points) * Math.PI * 2;
      return [0.5 + Math.cos(a) * r * 1.1, 0.5 + Math.sin(a) * r * 0.9] as const;
    });
    ctx.beginPath();
    around.forEach(([x, y], i) => {
      const [nx, ny] = around[(i + 1) % points];
      const mx = (x + nx) / 2;
      const my = (y + ny) / 2;
      if (i === 0) {
        const [px, py] = around[points - 1];
        ctx.moveTo((px + x) / 2, (py + y) / 2);
      }
      ctx.quadraticCurveTo(x, y, mx, my);
    });
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.fillStyle = TOWN.water;
    ctx.fill();
    stroke(ctx, TOWN.waterEdge, 0.04);
    ctx.beginPath();
    ctx.arc(0.43, 0.46, 0.1, Math.PI * 1.05, Math.PI * 1.6);
    stroke(ctx, 'rgba(255,255,255,0.55)', 0.025, 'round');
  }
  else if (art === 'house') {
    paintGrassBase(ctx, variant, 2);
    paintHouse(ctx, 0.5, 0.5, 0.5, 0.42, variant + Math.floor(rng.next() * 4));
  }
  else if (art === 'farm') {
    paintGrassBase(ctx, variant, 0);
    roundRect(ctx, 0.08, 0.1, 0.84, 0.8, 0.05);
    ctx.fillStyle = '#b98b55';
    ctx.fill();
    stroke(ctx, '#8a6232', 0.025);
    const crop = variant % 2 === 0;
    for (let i = 0; i < 5; i += 1) {
      const y = 0.2 + i * 0.15;
      ctx.beginPath();
      ctx.moveTo(0.15, y);
      ctx.lineTo(0.85, y);
      stroke(ctx, crop ? '#6fbf4a' : '#8f6637', 0.07, 'round');
      if (crop) {
        ctx.beginPath();
        ctx.moveTo(0.15, y - 0.012);
        ctx.lineTo(0.85, y - 0.012);
        stroke(ctx, 'rgba(255,255,255,0.22)', 0.018, 'round');
      }
    }
  }
  else if (art === 'road') {
    paintGrassBase(ctx, variant, 1);
    paintRoadPath(ctx, connections(sockets, 'r'));
  }
  else if (art === 'river') {
    paintGrassBase(ctx, variant, 1);
    paintRiverPath(ctx, connections(sockets, 'w'));
  }
  else if (art === 'streetHouse') {
    paintGrassBase(ctx, variant, 1);
    ctx.save();
    rotateAround(ctx, rotation);
    paintRoadPath(ctx, [1, 3]);
    paintHouse(ctx, 0.5, 0.155, 0.46, 0.25, variant + rotation);
    ctx.beginPath();
    ctx.moveTo(0.5, 0.285);
    ctx.lineTo(0.5, 0.3);
    stroke(ctx, TOWN.curb, 0.09);
    ctx.restore();
  }
  else if (art === 'bridge') {
    paintGrassBase(ctx, variant, 0);
    ctx.save();
    rotateAround(ctx, rotation);
    paintRiverPath(ctx, [0, 2]);
    // Road across the water with a plank deck and rails.
    ctx.beginPath();
    ctx.moveTo(0, 0.5);
    ctx.lineTo(1, 0.5);
    stroke(ctx, TOWN.curbShadow, 0.46);
    ctx.beginPath();
    ctx.moveTo(0, 0.5);
    ctx.lineTo(1, 0.5);
    stroke(ctx, TOWN.asphalt, 0.35);
    ctx.fillStyle = '#b58a5a';
    ctx.fillRect(0.27, 0.3, 0.46, 0.4);
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 0.012;
    for (let i = 0; i < 6; i += 1) {
      const x = 0.27 + (i + 0.5) * (0.46 / 6);
      ctx.beginPath();
      ctx.moveTo(x, 0.3);
      ctx.lineTo(x, 0.7);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e4a2a';
    ctx.fillRect(0.27, 0.285, 0.46, 0.035);
    ctx.fillRect(0.27, 0.68, 0.46, 0.035);
    ctx.setLineDash([0.07, 0.07]);
    ctx.beginPath();
    ctx.moveTo(0.27, 0.5);
    ctx.lineTo(0.73, 0.5);
    stroke(ctx, 'rgba(242,231,166,0.85)', 0.022);
    ctx.restore();
  }
  ctx.restore();
}
