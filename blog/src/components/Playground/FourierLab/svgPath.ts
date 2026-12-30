import type { Point } from './types';

export interface Subpath {
  points: Point[];
  closed: boolean;
}

const TOKEN = /([MLHVCSQTZ])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi;
const ARGUMENT_COUNT: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 };

function sampleCubic(p0: Point, p1: Point, p2: Point, p3: Point, steps: number): Point[] {
  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

function sampleQuadratic(p0: Point, p1: Point, p2: Point, steps: number): Point[] {
  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
  return out;
}

/**
 * Flattens an SVG path `d` string into polylines, one per subpath. Supports M L H V C S Q T Z in
 * absolute and relative form, with implicit repeats. Arcs are not supported and throw.
 */
export function flattenSvgPath(d: string, curveSteps = 16): Subpath[] {
  const tokens: Array<{ command: string } | { value: number }> = [];
  for (const match of d.matchAll(TOKEN)) {
    if (match[1])
      tokens.push({ command: match[1] });
    else
      tokens.push({ value: Number(match[2]) });
  }

  const subpaths: Subpath[] = [];
  let isOpen = false;
  let pen: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };
  let lastCubicControl: Point | null = null;
  let lastQuadControl: Point | null = null;
  let command = '';
  let i = 0;

  const open = (p: Point) => {
    subpaths.push({ points: [p], closed: false });
    isOpen = true;
  };
  const tail = (): Subpath => {
    if (!isOpen)
      open(pen);
    return subpaths[subpaths.length - 1];
  };
  const lineTo = (p: Point) => {
    tail().points.push(p);
    pen = p;
  };

  while (i < tokens.length) {
    const token = tokens[i];
    if ('command' in token) {
      command = token.command;
      i += 1;
      if (command.toUpperCase() === 'Z') {
        if (isOpen) {
          subpaths[subpaths.length - 1].closed = true;
          isOpen = false;
          pen = start;
        }
        lastCubicControl = null;
        lastQuadControl = null;
        continue;
      }
    }
    else if (!command) {
      throw new SyntaxError('path data must start with a command');
    }

    const upper = command.toUpperCase();
    const relative = command !== upper;
    const needed = ARGUMENT_COUNT[upper];
    if (needed === undefined)
      throw new SyntaxError(`unsupported path command ${command}`);

    const args: number[] = [];
    for (let a = 0; a < needed; a += 1) {
      const next = tokens[i + a];
      if (!next || !('value' in next))
        throw new SyntaxError(`command ${command} expects ${needed} numbers`);
      args.push(next.value);
    }
    i += needed;

    const ox = relative ? pen.x : 0;
    const oy = relative ? pen.y : 0;

    switch (upper) {
      case 'M': {
        pen = { x: ox + args[0], y: oy + args[1] };
        start = pen;
        open(pen);
        // Extra coordinate pairs after a moveto are implicit linetos.
        command = relative ? 'l' : 'L';
        lastCubicControl = null;
        lastQuadControl = null;
        break;
      }
      case 'L': {
        lineTo({ x: ox + args[0], y: oy + args[1] });
        lastCubicControl = null;
        lastQuadControl = null;
        break;
      }
      case 'H': {
        lineTo({ x: relative ? pen.x + args[0] : args[0], y: pen.y });
        lastCubicControl = null;
        lastQuadControl = null;
        break;
      }
      case 'V': {
        lineTo({ x: pen.x, y: relative ? pen.y + args[0] : args[0] });
        lastCubicControl = null;
        lastQuadControl = null;
        break;
      }
      case 'C': {
        const c1 = { x: ox + args[0], y: oy + args[1] };
        const c2 = { x: ox + args[2], y: oy + args[3] };
        const end = { x: ox + args[4], y: oy + args[5] };
        const line = tail();
        for (const p of sampleCubic(pen, c1, c2, end, curveSteps))
          line.points.push(p);
        pen = end;
        lastCubicControl = c2;
        lastQuadControl = null;
        break;
      }
      case 'S': {
        const c1: Point = lastCubicControl
          ? { x: 2 * pen.x - lastCubicControl.x, y: 2 * pen.y - lastCubicControl.y }
          : pen;
        const c2 = { x: ox + args[0], y: oy + args[1] };
        const end = { x: ox + args[2], y: oy + args[3] };
        const line = tail();
        for (const p of sampleCubic(pen, c1, c2, end, curveSteps))
          line.points.push(p);
        pen = end;
        lastCubicControl = c2;
        lastQuadControl = null;
        break;
      }
      case 'Q': {
        const c = { x: ox + args[0], y: oy + args[1] };
        const end = { x: ox + args[2], y: oy + args[3] };
        const line = tail();
        for (const p of sampleQuadratic(pen, c, end, curveSteps))
          line.points.push(p);
        pen = end;
        lastQuadControl = c;
        lastCubicControl = null;
        break;
      }
      case 'T': {
        const c: Point = lastQuadControl
          ? { x: 2 * pen.x - lastQuadControl.x, y: 2 * pen.y - lastQuadControl.y }
          : pen;
        const end = { x: ox + args[0], y: oy + args[1] };
        const line = tail();
        for (const p of sampleQuadratic(pen, c, end, curveSteps))
          line.points.push(p);
        pen = end;
        lastQuadControl = c;
        lastCubicControl = null;
        break;
      }
      default:
        break;
    }
  }

  return subpaths;
}

/**
 * Chains several subpaths into one closed curve. Each closed subpath is traced back to its start, then
 * a straight bridge leads to the next one; the last bridge returns to the very first point. A single
 * Fourier series can only describe one continuous loop, so glyphs with several parts need these bridges.
 */
export function joinSubpaths(subpaths: readonly Subpath[]): Point[] {
  const out: Point[] = [];
  for (const sub of subpaths) {
    if (sub.points.length === 0)
      continue;
    out.push(...sub.points);
    if (sub.closed)
      out.push({ ...sub.points[0] });
  }
  return out;
}
