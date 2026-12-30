import type { Localized, Sockets, TilesetDef, TilesetId, TileSpec } from './types';
import { createRng } from './wfcEngine';

function text(ko: string, en: string, jp: string): Localized {
  return { ko, en, jp };
}

/* -------------------------------------------------------------------------- */
/* Island: corner-based terrain. Each edge socket holds the two corner levels  */
/* along that edge, so coastlines stay smooth and levels change one at a time. */
/* -------------------------------------------------------------------------- */

export const ISLAND_LEVELS = [
  { id: 'deep', name: text('깊은 물', 'Deep water', '深い海') },
  { id: 'shallow', name: text('얕은 물', 'Shallows', '浅瀬') },
  { id: 'sand', name: text('모래', 'Sand', '砂浜') },
  { id: 'grass', name: text('풀', 'Grass', '草地') },
  { id: 'forest', name: text('숲', 'Forest', '森') },
  { id: 'mountain', name: text('산', 'Mountain', '山') },
] as const;

type Corners = readonly [number, number, number, number];

/** Corner order is NW, NE, SE, SW; edges are read clockwise like every other socket. */
function cornerSockets([nw, ne, se, sw]: Corners): Sockets {
  return [`${nw}${ne}`, `${ne}${se}`, `${se}${sw}`, `${sw}${nw}`];
}

function levelTags(corners: Corners): Record<string, number> {
  const share = { water: 0, land: 0, high: 0 };
  for (const level of corners) {
    if (level <= 1)
      share.water += 0.25;
    else if (level <= 3)
      share.land += 0.25;
    else
      share.high += 0.25;
  }
  return share;
}

const UNIFORM_WEIGHT = [1.2, 1.4, 0.45, 2.4, 2, 1.8];

const SHAPES = [
  { id: 'corner', mask: [1, 0, 0, 0], weight: 1.5, name: text('모서리', 'corner', '角') },
  { id: 'edge', mask: [1, 1, 0, 0], weight: 2.2, name: text('경계', 'edge', '縁') },
  { id: 'diagonal', mask: [1, 0, 1, 0], weight: 0.2, name: text('대각', 'diagonal', '対角') },
  { id: 'inner', mask: [1, 1, 1, 0], weight: 1.4, name: text('안쪽', 'inner', '内側') },
] as const;

function buildIslandSpecs(): TileSpec[] {
  const specs: TileSpec[] = [];
  ISLAND_LEVELS.forEach((level, index) => {
    const corners: Corners = [index, index, index, index];
    specs.push({
      id: `island-${level.id}`,
      name: level.name,
      sockets: cornerSockets(corners),
      weight: UNIFORM_WEIGHT[index],
      art: 'island',
      corners,
      tags: levelTags(corners),
    });
  });
  for (let lo = 0; lo < ISLAND_LEVELS.length - 1; lo += 1) {
    const hi = lo + 1;
    for (const shape of SHAPES) {
      const corners = shape.mask.map((bit) => (bit === 1 ? hi : lo)) as unknown as Corners;
      const loName = ISLAND_LEVELS[lo].name;
      const hiName = ISLAND_LEVELS[hi].name;
      specs.push({
        id: `island-${ISLAND_LEVELS[lo].id}-${ISLAND_LEVELS[hi].id}-${shape.id}`,
        name: {
          ko: `${loName.ko}·${hiName.ko} ${shape.name.ko}`,
          en: `${loName.en} / ${hiName.en} ${shape.name.en}`,
          jp: `${loName.jp}・${hiName.jp} ${shape.name.jp}`,
        },
        sockets: cornerSockets(corners),
        weight: shape.weight,
        art: 'island',
        corners,
        tags: levelTags(corners),
      });
    }
  }
  return specs;
}

const ISLAND: TilesetDef = {
  id: 'island',
  name: text('섬', 'Island', '島'),
  specs: buildIslandSpecs(),
  groups: [
    { id: 'water', name: text('물', 'Water', '水') },
    { id: 'land', name: text('모래·풀', 'Sand & grass', '砂・草') },
    { id: 'high', name: text('숲·산', 'Forest & peaks', '森・山') },
  ],
};

/* -------------------------------------------------------------------------- */
/* Circuit: traces, buses and chips. Sockets: 0 empty, 1 trace, 2 bus, c chip. */
/* -------------------------------------------------------------------------- */

function spec(
  id: string,
  name: Localized,
  art: string,
  sockets: Sockets,
  weight: number,
  tags?: Record<string, number>,
  rotations?: 1 | 2 | 4,
): TileSpec {
  return { id, name, art, sockets, weight, tags, rotations };
}

const CIRCUIT: TilesetDef = {
  id: 'circuit',
  name: text('회로', 'Circuit', '回路'),
  specs: [
    spec('blank', text('기판', 'Board', '基板'), 'blank', ['0', '0', '0', '0'], 5.2),
    spec('wire-straight', text('직선 배선', 'Straight trace', '直線配線'), 'wire', ['1', '0', '1', '0'], 2.6, { traces: 1 }),
    spec('wire-corner', text('모서리 배선', 'Corner trace', '角配線'), 'wire', ['1', '1', '0', '0'], 1.7, { traces: 1 }),
    spec('wire-tee', text('T자 배선', 'T junction', 'T字配線'), 'wire', ['1', '1', '1', '0'], 0.8, { traces: 1 }),
    spec('wire-cross', text('십자 접점', 'Junction', '十字接点'), 'wire', ['1', '1', '1', '1'], 0.3, { traces: 1 }),
    spec('wire-bridge', text('점퍼', 'Jumper', 'ジャンパ'), 'bridge', ['1', '1', '1', '1'], 0.32, { traces: 1 }),
    spec('via', text('비아', 'Via', 'ビア'), 'via', ['1', '0', '0', '0'], 0.9, { traces: 1 }),
    spec('resistor', text('저항', 'Resistor', '抵抗'), 'resistor', ['1', '0', '1', '0'], 0.34, { traces: 1 }),
    spec('capacitor', text('커패시터', 'Capacitor', 'コンデンサ'), 'capacitor', ['1', '0', '1', '0'], 0.22, { traces: 1 }),
    spec('led', text('LED', 'LED', 'LED'), 'led', ['1', '0', '1', '0'], 0.12, { traces: 1 }),
    spec('bus-straight', text('버스', 'Bus', 'バス'), 'bus', ['2', '0', '2', '0'], 0.9, { bus: 1 }),
    spec('bus-corner', text('버스 모서리', 'Bus corner', 'バス角'), 'bus', ['2', '2', '0', '0'], 0.55, { bus: 1 }),
    spec('bus-step', text('버스 분기', 'Bus to trace', 'バス分岐'), 'busStep', ['2', '0', '1', '0'], 0.5, { bus: 0.5, traces: 0.5 }),
    spec('bus-end', text('커넥터', 'Connector', 'コネクタ'), 'busEnd', ['2', '0', '0', '0'], 0.25, { bus: 1 }),
    spec('chip-core', text('칩 내부', 'Chip body', 'チップ内部'), 'chip', ['c', 'c', 'c', 'c'], 0.5, { chips: 1 }),
    spec('chip-edge', text('칩 가장자리', 'Chip edge', 'チップ縁'), 'chip', ['0', 'c', 'c', 'c'], 0.75, { chips: 1 }),
    spec('chip-edge-pin', text('칩 핀', 'Chip pins', 'チップピン'), 'chip', ['1', 'c', 'c', 'c'], 0.9, { chips: 0.6, traces: 0.4 }),
    spec('chip-corner', text('칩 모서리', 'Chip corner', 'チップ角'), 'chip', ['0', '0', 'c', 'c'], 0.7, { chips: 1 }),
    spec('chip-corner-pin', text('칩 모서리 핀', 'Chip corner pin', 'チップ角ピン'), 'chip', ['1', '0', 'c', 'c'], 0.3, { chips: 0.6, traces: 0.4 }),
    spec('chip-bar', text('칩 막대', 'Chip bar', 'チップ帯'), 'chip', ['0', 'c', '0', 'c'], 0.32, { chips: 1 }),
    spec('chip-cap', text('칩 끝', 'Chip end', 'チップ端'), 'chip', ['0', '0', '0', 'c'], 0.3, { chips: 1 }),
    spec('chip-solo', text('소형 칩', 'Small chip', '小型チップ'), 'chip', ['0', '0', '0', '0'], 0.14, { chips: 1 }),
  ],
  groups: [
    { id: 'traces', name: text('배선', 'Traces', '配線') },
    { id: 'bus', name: text('버스', 'Buses', 'バス') },
    { id: 'chips', name: text('칩', 'Chips', 'チップ') },
  ],
};

/* -------------------------------------------------------------------------- */
/* Roads: a small town. Sockets: g grass, r road, w water.                     */
/* -------------------------------------------------------------------------- */

const ROADS: TilesetDef = {
  id: 'roads',
  name: text('마을', 'Town', '街'),
  specs: [
    spec('grass', text('잔디', 'Grass', '芝生'), 'grass', ['g', 'g', 'g', 'g'], 6),
    spec('trees', text('나무', 'Trees', '木立'), 'trees', ['g', 'g', 'g', 'g'], 1.3),
    spec('flowers', text('꽃밭', 'Flowers', '花畑'), 'flowers', ['g', 'g', 'g', 'g'], 0.55),
    spec('pond', text('연못', 'Pond', '池'), 'pond', ['g', 'g', 'g', 'g'], 0.25),
    spec('house', text('집', 'House', '家'), 'house', ['g', 'g', 'g', 'g'], 0.38, { buildings: 1 }),
    spec('farm', text('밭', 'Field', '畑'), 'farm', ['g', 'g', 'g', 'g'], 0.42, { buildings: 1 }),
    spec('road-straight', text('직선 도로', 'Straight road', '直線道路'), 'road', ['r', 'g', 'r', 'g'], 3, { roads: 1 }),
    spec('road-corner', text('도로 모서리', 'Road bend', '道路カーブ'), 'road', ['r', 'r', 'g', 'g'], 1.6, { roads: 1 }),
    spec('road-tee', text('T자 도로', 'T junction', 'T字路'), 'road', ['r', 'r', 'r', 'g'], 0.8, { roads: 1 }),
    spec('road-cross', text('사거리', 'Crossroads', '十字路'), 'road', ['r', 'r', 'r', 'r'], 0.35, { roads: 1 }),
    spec('road-end', text('막다른 길', 'Dead end', '行き止まり'), 'road', ['r', 'g', 'g', 'g'], 0.3, { roads: 1 }),
    spec('street-house', text('길가 집', 'Street house', '沿道の家'), 'streetHouse', ['g', 'r', 'g', 'r'], 1.1, { roads: 0.5, buildings: 0.5 }, 4),
    spec('river-straight', text('직선 강', 'Straight river', '直線の川'), 'river', ['w', 'g', 'w', 'g'], 1.8, { river: 1 }),
    spec('river-bend', text('굽은 강', 'River bend', '川のカーブ'), 'river', ['w', 'w', 'g', 'g'], 1.1, { river: 1 }),
    spec('river-fork', text('강 합류', 'River fork', '川の合流'), 'river', ['w', 'w', 'w', 'g'], 0.14, { river: 1 }),
    spec('river-spring', text('샘', 'Spring', '泉'), 'river', ['w', 'g', 'g', 'g'], 0.3, { river: 1 }),
    spec('bridge', text('다리', 'Bridge', '橋'), 'bridge', ['w', 'r', 'w', 'r'], 0.8, { roads: 0.5, river: 0.5 }),
  ],
  groups: [
    { id: 'roads', name: text('도로', 'Roads', '道路') },
    { id: 'river', name: text('강', 'Rivers', '川') },
    { id: 'buildings', name: text('건물', 'Buildings', '建物') },
  ],
};

export const TILESETS: Record<TilesetId, TilesetDef> = {
  island: ISLAND,
  circuit: CIRCUIT,
  roads: ROADS,
};

export const TILESET_ORDER: readonly TilesetId[] = ['island', 'circuit', 'roads'];

/* -------------------------------------------------------------------------- */
/* Island anchors                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Corner-based terrain has to climb one level per cell, so a plain run from a deep-water frame
 * mostly settles into open sea. A few uniform highland tiles placed up front give every
 * island a core to grow around. Which cells and levels they get follows the seed.
 */
export function islandAnchors(
  cols: number,
  rows: number,
  seed: number,
  specIndexToTile: (specId: string) => number,
): Map<number, number> {
  const anchors = new Map<number, number>();
  const rng = createRng(seed ^ 0x5F3759DF);
  const wanted = Math.max(1, Math.round((cols * rows) / 105));
  const placed: [number, number][] = [];
  const spacing = 8;
  for (let attempt = 0; attempt < wanted * 40 && placed.length < wanted; attempt += 1) {
    const x = 2 + Math.floor(rng.next() * (cols - 4));
    const y = 2 + Math.floor(rng.next() * (rows - 4));
    const reach = Math.min(x, y, cols - 1 - x, rows - 1 - y);
    if (reach < 3)
      continue;
    if (placed.some(([px, py]) => Math.max(Math.abs(px - x), Math.abs(py - y)) < spacing))
      continue;
    const top = Math.min(5, reach);
    const level = Math.max(3, rng.next() < 0.55 ? top : top - 1);
    placed.push([x, y]);
    anchors.set(y * cols + x, specIndexToTile(`island-${ISLAND_LEVELS[level].id}`));
  }
  return anchors;
}
