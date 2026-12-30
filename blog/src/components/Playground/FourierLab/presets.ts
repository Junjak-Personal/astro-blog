import type { Point, ShapeId } from './types';
import { flattenSvgPath, joinSubpaths } from './svgPath';

/** Half of the longest side of a preset, in stage units where the stage is 2 tall. */
export const PRESET_EXTENT = 0.8;

export interface ShapePreset {
  id: ShapeId;
  /** How many circles the first frame uses; picked so the shape is recognisable but visibly approximate. */
  defaultK: number;
  build: () => Point[];
}

function sampleParametric(count: number, from: number, to: number, f: (t: number) => Point): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < count; i += 1)
    out.push(f(from + ((to - from) * i) / count));
  return out;
}

/** Centres the bounding box on the origin and scales the longest side to `2 · extent`. */
export function fitToExtent(points: readonly Point[], extent = PRESET_EXTENT): Point[] {
  if (points.length === 0)
    return [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const half = Math.max(maxX - minX, maxY - minY) / 2 || 1;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = extent / half;
  return points.map((p) => ({ x: (p.x - cx) * scale, y: (p.y - cy) * scale }));
}

function heart(): Point[] {
  return sampleParametric(720, 0, Math.PI * 2, (t) => ({
    x: 16 * Math.sin(t) ** 3,
    y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
  }));
}

function star(): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? 1 : 0.46;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  }
  return points;
}

/** A spiral ribbon: out along r = aθ, across, and back along r = a(θ − π), so the loop is closed. */
function spiral(): Point[] {
  const turns = 3;
  const end = turns * Math.PI * 2;
  const out = sampleParametric(540, 0, end, (t) => ({ x: t * Math.cos(t), y: t * Math.sin(t) }));
  const back = sampleParametric(540, end, Math.PI, (t) => ({ x: (t - Math.PI) * Math.cos(t), y: (t - Math.PI) * Math.sin(t) }));
  return [...out, ...back];
}

/**
 * Outline of 한 in Gothic A1 Medium (SIL Open Font License), y pointing down. The glyph has six
 * contours, joined into one loop with straight bridges.
 */
const HANGUL_PATH = [
  'M524-725L185-725L185-802L524-802Z',
  'M624-574L54-574L54-649L624-649Z',
  'M95-374Q95-442 169-480.5Q243-519 353-519Q463-519 537.5-481Q612-443 612-374Q612-306 537.5-267Q463-228 353-228Q243-228 169-266.5Q95-305 95-374Z',
  'M193-374Q193-338 239-318Q285-298 353-298Q419-298 466-318Q513-338 513-374Q513-411 467.5-430Q422-449 353-449Q285-449 239-429.5Q193-410 193-374Z',
  'M824-127L730-127L730-836L824-836L824-506L951-506L951-422L824-422Z',
  'M854 72L218 72L218-169L312-169L312-8L854-8Z',
].join('');

function hangul(): Point[] {
  return joinSubpaths(flattenSvgPath(HANGUL_PATH, 14));
}

/** An eighth note: head, stem and flag merged into a single outline. */
const NOTE_PATH = 'M8.2 106.5L8.4 104.4L9.0 102.3L9.8 100.3L11.0 98.2L12.4 96.2L14.0 94.3L15.9 92.4L17.9 90.7L20.2 89.1L22.6 87.7L25.1 86.5L27.7 85.4L30.3 84.6L33.0 84.0L35.7 83.6L38.3 83.4L40.8 83.5L43.3 83.8L45.5 84.4L46.0 84.5L46.0 10.0L54.0 10.0L55.1 12.9L56.5 15.8L58.0 18.5L59.7 21.2L61.6 23.8L63.5 26.4L65.6 28.9L67.7 31.5L69.9 34.0L72.0 36.6L74.2 39.3L76.3 42.0L78.3 44.8L80.2 47.7L82.0 50.7L83.6 53.9L85.1 57.2L86.3 60.6L87.4 64.3L88.1 68.1L88.6 72.2L88.7 76.6L88.6 81.1L88.0 86.0L87.7 83.5L87.2 81.1L86.5 78.8L85.8 76.5L84.8 74.3L83.8 72.2L82.7 70.1L81.4 68.1L80.1 66.2L78.6 64.4L77.1 62.7L75.5 61.0L73.8 59.4L72.1 57.9L70.4 56.5L68.6 55.2L66.8 54.0L64.9 52.8L63.1 51.8L61.2 50.8L59.4 50.0L57.6 49.2L55.8 48.6L54.0 48.0L54.0 90.3L54.8 91.8L55.5 93.6L55.8 95.5L55.8 97.5L55.6 99.6L55.0 101.7L54.2 103.7L53.0 105.8L51.6 107.8L50.0 109.7L48.1 111.6L46.1 113.3L43.8 114.9L41.4 116.3L38.9 117.5L36.3 118.6L33.7 119.4L31.0 120.0L28.3 120.4L25.7 120.6L23.2 120.5L20.7 120.2L18.5 119.6L16.3 118.9L14.4 117.9L12.7 116.7L11.3 115.4L10.1 113.8L9.2 112.2L8.5 110.4L8.2 108.5L8.2 106.5Z';

function note(): Point[] {
  return joinSubpaths(flattenSvgPath(NOTE_PATH));
}

/** Temple Fay's butterfly curve; it closes after 12π. */
function butterfly(): Point[] {
  return sampleParametric(3200, 0, Math.PI * 12, (t) => {
    const r = Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.sin(t / 12) ** 5;
    return { x: Math.sin(t) * r, y: -Math.cos(t) * r };
  });
}

export const SHAPE_PRESETS: readonly ShapePreset[] = [
  { id: 'heart', defaultK: 8, build: heart },
  { id: 'star', defaultK: 5, build: star },
  { id: 'spiral', defaultK: 36, build: spiral },
  { id: 'hangul', defaultK: 110, build: hangul },
  { id: 'note', defaultK: 18, build: note },
  { id: 'butterfly', defaultK: 72, build: butterfly },
];

export function getPreset(id: ShapeId): ShapePreset {
  return SHAPE_PRESETS.find((preset) => preset.id === id) ?? SHAPE_PRESETS[0];
}

export function buildPresetPoints(id: ShapeId): Point[] {
  return fitToExtent(getPreset(id).build());
}
