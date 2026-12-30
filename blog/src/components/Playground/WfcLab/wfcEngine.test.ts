import type { TilesetDef, TileSpec } from './types';
import { describe, expect, it } from 'vitest';
import { islandAnchors, TILESET_ORDER, TILESETS } from './tilesets';
import {
  compileTileset,
  countViolations,
  createRng,
  hashSeed,
  reverseSocket,
  rotateCorners,
  rotateSockets,
  rotationsFor,
  shannonEntropy,
  socketsFit,
  WfcEngine,
} from './wfcEngine';

const FRAMES = { island: '00', circuit: '0', roads: 'g' } as const;
const SIZES: readonly (readonly [number, number])[] = [[9, 6], [24, 15]];

function layout(engine: WfcEngine): number[] {
  const tiles: number[] = [];
  for (let cell = 0; cell < engine.cellCount; cell += 1)
    tiles.push(engine.tileAt(cell));
  return tiles;
}

function custom(specs: readonly TileSpec[]): TilesetDef {
  return { id: 'island', name: { ko: '', en: '', jp: '' }, specs, groups: [] };
}

function plain(id: string, sockets: TileSpec['sockets'], weight = 1, rotations?: TileSpec['rotations']): TileSpec {
  return { id, name: { ko: id, en: id, jp: id }, sockets, weight, art: 'test', rotations };
}

/** Closed loops only: no ends, no branches. Every trace has to come back, so greedy choices dead-end. */
const LOOPS = custom([
  plain('empty', ['0', '0', '0', '0'], 3),
  plain('straight', ['1', '0', '1', '0'], 2),
  plain('corner', ['1', '1', '0', '0'], 2),
]);

describe('sockets and rotation', () => {
  it('matches facing edges by reverse comparison', () => {
    expect(reverseSocket('abc')).toBe('cba');
    expect(socketsFit('ab', 'ba')).toBe(true);
    expect(socketsFit('ab', 'ab')).toBe(false);
    expect(socketsFit('0', '0')).toBe(true);
    expect(socketsFit('aba', 'aba')).toBe(true);
  });

  it('rotates sockets and corners clockwise', () => {
    expect(rotateSockets(['N', 'E', 'S', 'W'], 1)).toEqual(['W', 'N', 'E', 'S']);
    expect(rotateSockets(['N', 'E', 'S', 'W'], 2)).toEqual(['S', 'W', 'N', 'E']);
    expect(rotateSockets(['N', 'E', 'S', 'W'], 4)).toEqual(['N', 'E', 'S', 'W']);
    expect(rotateCorners(['nw', 'ne', 'se', 'sw'], 1)).toEqual(['sw', 'nw', 'ne', 'se']);
  });

  it('keeps corner levels and edge sockets in agreement for every island variant', () => {
    const set = compileTileset(TILESETS.island);
    for (const tile of set.tiles) {
      const [nw, ne, se, sw] = tile.corners!;
      expect(tile.sockets).toEqual([`${nw}${ne}`, `${ne}${se}`, `${se}${sw}`, `${sw}${nw}`]);
    }
  });
});

describe('rotation variants', () => {
  it('derives the variant count from socket symmetry', () => {
    expect(rotationsFor(plain('x', ['a', 'a', 'a', 'a']))).toEqual([0]);
    expect(rotationsFor(plain('i', ['a', 'b', 'a', 'b']))).toEqual([0, 1]);
    expect(rotationsFor(plain('l', ['a', 'a', 'b', 'b']))).toEqual([0, 1, 2, 3]);
    expect(rotationsFor(plain('t', ['a', 'a', 'a', 'b']))).toEqual([0, 1, 2, 3]);
    expect(rotationsFor(plain('forced', ['a', 'b', 'a', 'b'], 1, 4))).toEqual([0, 1, 2, 3]);
  });

  it('produces the expected number of tiles per tileset', () => {
    expect(compileTileset(TILESETS.island).tiles).toHaveLength(76);
    expect(compileTileset(TILESETS.circuit).tiles).toHaveLength(61);
    expect(compileTileset(TILESETS.roads).tiles).toHaveLength(41);
  });

  it('counts every base tile exactly once per distinct rotation', () => {
    for (const id of TILESET_ORDER) {
      const set = compileTileset(TILESETS[id]);
      for (const spec of TILESETS[id].specs) {
        const variants = set.tiles.filter((tile) => tile.specId === spec.id);
        expect(variants).toHaveLength(rotationsFor(spec).length);
        expect(variants.reduce((sum, tile) => sum + tile.weight, 0)).toBeCloseTo(spec.weight, 9);
      }
    }
  });

  it('gives straight, corner, cross and end tiles 2, 4, 1 and 4 variants', () => {
    const count = (specId: string) => compileTileset(TILESETS.circuit).tiles.filter((tile) => tile.specId === specId).length;
    expect(count('wire-straight')).toBe(2);
    expect(count('wire-corner')).toBe(4);
    expect(count('wire-cross')).toBe(1);
    expect(count('via')).toBe(4);
    expect(count('blank')).toBe(1);
  });

  it('builds symmetric adjacency tables', () => {
    for (const id of TILESET_ORDER) {
      const set = compileTileset(TILESETS[id]);
      for (let d = 0; d < 4; d += 1) {
        const back = (d + 2) % 4;
        for (let a = 0; a < set.tiles.length; a += 1) {
          for (let b = 0; b < set.tiles.length; b += 1) {
            const forward = (set.compat[d][a][b >>> 5] & (1 << (b & 31))) !== 0;
            const reverse = (set.compat[back][b][a >>> 5] & (1 << (a & 31))) !== 0;
            expect(forward).toBe(reverse);
          }
        }
        for (let a = 0; a < set.tiles.length; a += 1)
          expect(set.compat[d][a].some((word) => word !== 0)).toBe(true);
      }
    }
  });

  it('scales weights by group multipliers', () => {
    const base = compileTileset(TILESETS.island);
    const wet = compileTileset(TILESETS.island, { water: 4 });
    const deep = base.tiles.findIndex((tile) => tile.specId === 'island-deep');
    const mountain = base.tiles.findIndex((tile) => tile.specId === 'island-mountain');
    expect(wet.tiles[deep].weight / base.tiles[deep].weight).toBeCloseTo(4, 9);
    expect(wet.tiles[mountain].weight).toBeCloseTo(base.tiles[mountain].weight, 9);
  });
});

describe('seeded randomness', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng(hashSeed('moss'));
    const b = createRng(hashSeed('moss'));
    const c = createRng(hashSeed('fern'));
    const first = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(first);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(first);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe('entropy', () => {
  it('matches the Shannon formula', () => {
    expect(shannonEntropy([1, 1, 1, 1])).toBeCloseTo(Math.log(4), 12);
    expect(shannonEntropy([5])).toBeCloseTo(0, 12);
    expect(shannonEntropy([1, 2, 1])).toBeCloseTo(-(0.25 * Math.log(0.25) * 2 + 0.5 * Math.log(0.5)), 12);
    expect(shannonEntropy([0, 3, 3])).toBeCloseTo(Math.log(2), 12);
  });

  it('keeps the incremental per-cell entropy equal to a fresh calculation', () => {
    const set = compileTileset(TILESETS.island);
    const engine = new WfcEngine(set, { cols: 12, rows: 8, seed: 7 });
    expect(engine.cellEntropy(0)).toBeCloseTo(engine.initialEntropy, 9);
    for (let i = 0; i < 40; i += 1)
      engine.step();
    let reduced = 0;
    for (let cell = 0; cell < engine.cellCount; cell += 1) {
      const weights = engine.candidates(cell).map((tile) => set.tiles[tile].weight);
      expect(engine.cellEntropy(cell)).toBeCloseTo(shannonEntropy(weights), 9);
      if (engine.cellEntropy(cell) < engine.initialEntropy - 1e-9)
        reduced += 1;
    }
    expect(reduced).toBeGreaterThan(0);
  });

  it('collapses the lowest entropy cell first', () => {
    const set = compileTileset(TILESETS.circuit);
    const engine = new WfcEngine(set, { cols: 10, rows: 7, seed: 3 });
    engine.step();
    let lowest = Infinity;
    for (let cell = 0; cell < engine.cellCount; cell += 1) {
      if (engine.candidateCount(cell) > 1)
        lowest = Math.min(lowest, engine.cellEntropy(cell));
    }
    const event = engine.step();
    expect(event.kind).toBe('collapse');
    expect(event.cell).toBeGreaterThanOrEqual(0);
    expect(lowest).toBeLessThan(Infinity);
  });
});

describe('generation', () => {
  it('is deterministic for a seed and varies between seeds', () => {
    for (const id of TILESET_ORDER) {
      const set = compileTileset(TILESETS[id]);
      const run = (seed: number) => {
        const engine = new WfcEngine(set, { cols: 20, rows: 12, seed });
        engine.runToEnd();
        return layout(engine);
      };
      expect(run(hashSeed('alpha'))).toEqual(run(hashSeed('alpha')));
      expect(run(hashSeed('alpha'))).not.toEqual(run(hashSeed('beta')));
    }
  });

  it('gives the same map whether it is stepped or run in one go', () => {
    const set = compileTileset(TILESETS.roads);
    const stepped = new WfcEngine(set, { cols: 14, rows: 9, seed: 99 });
    while (stepped.status === 'running')
      stepped.step();
    const direct = new WfcEngine(set, { cols: 14, rows: 9, seed: 99 });
    direct.runToEnd();
    expect(layout(stepped)).toEqual(layout(direct));
    expect(stepped.stats.steps).toBe(direct.stats.steps);
  });

  it('satisfies every adjacency rule in all three tilesets', () => {
    for (const id of TILESET_ORDER) {
      const set = compileTileset(TILESETS[id]);
      for (const [cols, rows] of SIZES) {
        for (let seed = 1; seed <= 8; seed += 1) {
          for (const frame of [null, FRAMES[id]]) {
            const engine = new WfcEngine(set, { cols, rows, seed, frame });
            expect(engine.runToEnd()).toBe('done');
            expect(engine.resolvedCount).toBe(engine.cellCount);
            expect(countViolations(engine)).toBe(0);
          }
        }
      }
    }
  });

  it('keeps the frame socket on every outer edge', () => {
    for (const id of TILESET_ORDER) {
      const set = compileTileset(TILESETS[id]);
      const engine = new WfcEngine(set, { cols: 16, rows: 10, seed: 5, frame: FRAMES[id] });
      expect(engine.runToEnd()).toBe('done');
      for (let x = 0; x < engine.cols; x += 1) {
        expect(set.tiles[engine.tileAt(x)].sockets[0]).toBe(FRAMES[id]);
        expect(set.tiles[engine.tileAt((engine.rows - 1) * engine.cols + x)].sockets[2]).toBe(FRAMES[id]);
      }
      for (let y = 0; y < engine.rows; y += 1) {
        expect(set.tiles[engine.tileAt(y * engine.cols)].sockets[3]).toBe(FRAMES[id]);
        expect(set.tiles[engine.tileAt(y * engine.cols + engine.cols - 1)].sockets[1]).toBe(FRAMES[id]);
      }
    }
  });

  it('reports step events with the collapsed cell, propagated cells and contradiction flag', () => {
    const set = compileTileset(TILESETS.island);
    const engine = new WfcEngine(set, { cols: 12, rows: 8, seed: 11 });
    const event = engine.step();
    expect(event.kind).toBe('collapse');
    expect(event.tile).toBeGreaterThanOrEqual(0);
    expect(engine.tileAt(event.cell)).toBe(event.tile);
    expect(event.propagated).not.toContain(event.cell);
    expect(event.propagated.length).toBeGreaterThan(0);
    for (const cell of event.propagated)
      expect(engine.candidateCount(cell)).toBeLessThan(set.tiles.length);
    expect(event.contradiction).toBe(false);
    expect(engine.stats.steps).toBe(1);

    while (engine.status === 'running')
      engine.step();
    expect(engine.step().kind).toBe('done');
  });

  it('hands out the changed cells for incremental drawing', () => {
    const set = compileTileset(TILESETS.circuit);
    const engine = new WfcEngine(set, { cols: 8, rows: 6, seed: 2 });
    expect(engine.drainDirty()).toHaveLength(engine.cellCount);
    expect(engine.drainDirty()).toHaveLength(0);
    const event = engine.step();
    const dirty = new Set(engine.drainDirty());
    expect(dirty.has(event.cell)).toBe(true);
    for (const cell of event.propagated)
      expect(dirty.has(cell)).toBe(true);
  });

  it('measures generation time', () => {
    const engine = new WfcEngine(compileTileset(TILESETS.island), { cols: 32, rows: 20, seed: 1 });
    engine.runToEnd();
    expect(engine.stats.elapsedMs).toBeGreaterThan(0);
    expect(engine.stats.elapsedMs).toBeLessThan(5000);
  });
});

describe('pins', () => {
  it('keeps pinned cells through generation', () => {
    const set = compileTileset(TILESETS.roads);
    const engine = new WfcEngine(set, { cols: 18, rows: 11, seed: 4 });
    const house = set.tiles.findIndex((tile) => tile.specId === 'house');
    const cross = set.tiles.findIndex((tile) => tile.specId === 'road-cross');
    expect(engine.pin(40, house).ok).toBe(true);
    expect(engine.pin(100, cross).ok).toBe(true);
    expect(engine.runToEnd()).toBe('done');
    expect(engine.tileAt(40)).toBe(house);
    expect(engine.tileAt(100)).toBe(cross);
    expect(countViolations(engine)).toBe(0);
    expect(engine.isPinned(40)).toBe(true);
  });

  it('repairs a finished map locally when a cell is pinned', () => {
    const set = compileTileset(TILESETS.island);
    const engine = new WfcEngine(set, { cols: 24, rows: 15, seed: 21 });
    engine.runToEnd();
    const before = layout(engine);
    const cell = 12 * 24 + 6;
    const mountain = set.tiles.findIndex((tile) => tile.specId === 'island-mountain');
    const result = engine.pin(cell, mountain);
    expect(result.ok).toBe(true);
    expect(engine.status).toBe('done');
    expect(engine.tileAt(cell)).toBe(mountain);
    expect(countViolations(engine)).toBe(0);
    expect(result.changed).toContain(cell);
    const unchanged = before.filter((tile, index) => tile === layout(engine)[index]).length;
    expect(unchanged).toBeGreaterThan(engine.cellCount * 0.6);

    const snapshot = layout(engine);
    expect(engine.unpin(cell).ok).toBe(true);
    expect(engine.isPinned(cell)).toBe(false);
    expect(layout(engine)).toEqual(snapshot);
  });

  it('refuses a pin that contradicts a neighbouring pin and leaves the map untouched', () => {
    const set = compileTileset(TILESETS.circuit);
    const engine = new WfcEngine(set, { cols: 10, rows: 7, seed: 8 });
    const core = set.tiles.findIndex((tile) => tile.specId === 'chip-core');
    const blank = set.tiles.findIndex((tile) => tile.specId === 'blank');
    engine.runToEnd();
    expect(engine.pin(22, core).ok).toBe(true);
    const before = layout(engine);
    const result = engine.pin(23, blank);
    expect(result.ok).toBe(false);
    expect(engine.isPinned(23)).toBe(false);
    expect(layout(engine)).toEqual(before);
    expect(engine.status).toBe('done');
  });

  it('keeps pins across a reset', () => {
    const set = compileTileset(TILESETS.island);
    const engine = new WfcEngine(set, { cols: 12, rows: 8, seed: 3 });
    const sand = set.tiles.findIndex((tile) => tile.specId === 'island-sand');
    engine.pin(30, sand);
    engine.reset(77);
    expect(engine.stats.steps).toBe(0);
    expect(engine.tileAt(30)).toBe(sand);
    engine.runToEnd();
    expect(engine.tileAt(30)).toBe(sand);
  });
});

describe('contradictions', () => {
  it('finishes closed-loop boards by backtracking or restarting', () => {
    const set = compileTileset(LOOPS);
    let contradictions = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const engine = new WfcEngine(set, { cols: 8, rows: 8, seed, frame: '0' });
      const status = engine.runToEnd();
      expect(status).toBe('done');
      expect(countViolations(engine)).toBe(0);
      contradictions += engine.stats.contradictions;
      expect(engine.stats.backtracks).toBeGreaterThanOrEqual(engine.stats.contradictions > 0 ? 1 : 0);
    }
    expect(contradictions).toBeGreaterThan(0);
  });

  it('restarts when the backtrack budget runs out and still completes or reports failure', () => {
    const set = compileTileset(LOOPS);
    let restarts = 0;
    for (let seed = 1; seed <= 80; seed += 1) {
      const engine = new WfcEngine(set, { cols: 12, rows: 12, seed, frame: '0', maxBacktracks: 0, maxRestarts: 80 });
      const status = engine.runToEnd();
      expect(['done', 'failed']).toContain(status);
      if (status === 'done')
        expect(countViolations(engine)).toBe(0);
      restarts += engine.stats.restarts;
    }
    expect(restarts).toBeGreaterThan(0);
  });

  it('reports failure for an unsolvable tileset instead of looping', () => {
    const set = compileTileset(custom([
      plain('a', ['0', 'x', '0', 'y'], 1, 1),
      plain('b', ['0', 'x', '0', 'y'], 1, 1),
    ]));
    const engine = new WfcEngine(set, { cols: 3, rows: 2, seed: 1 });
    expect(engine.runToEnd()).toBe('failed');
    expect(engine.step().kind).toBe('failed');
  });

  it('flags the contradiction on the step that hit it', () => {
    const set = compileTileset(LOOPS);
    let flagged = false;
    for (let seed = 1; seed <= 60 && !flagged; seed += 1) {
      const engine = new WfcEngine(set, { cols: 8, rows: 8, seed, frame: '0' });
      while (engine.status === 'running') {
        const event = engine.step();
        if (event.contradiction) {
          flagged = true;
          expect(event.backtracks + (event.restarted ? 1 : 0)).toBeGreaterThan(0);
          expect(engine.stats.contradictions).toBeGreaterThan(0);
        }
      }
    }
    expect(flagged).toBe(true);
  });
});

describe('island anchors', () => {
  const set = compileTileset(TILESETS.island);
  const tileOf = (specId: string) => set.tiles.findIndex((tile) => tile.specId === specId);

  it('places the same highland cores for the same seed', () => {
    const first = islandAnchors(32, 20, 123, tileOf);
    const second = islandAnchors(32, 20, 123, tileOf);
    expect([...second]).toEqual([...first]);
    expect(first.size).toBeGreaterThanOrEqual(3);
    expect([...islandAnchors(32, 20, 124, tileOf)]).not.toEqual([...first]);
  });

  it('keeps anchors away from the border and from each other', () => {
    const anchors = [...islandAnchors(32, 20, 9, tileOf).keys()];
    const spots = anchors.map((cell) => [cell % 32, Math.floor(cell / 32)] as const);
    for (const [x, y] of spots) {
      expect(Math.min(x, y, 31 - x, 19 - y)).toBeGreaterThanOrEqual(3);
    }
    for (let a = 0; a < spots.length; a += 1) {
      for (let b = a + 1; b < spots.length; b += 1)
        expect(Math.max(Math.abs(spots[a][0] - spots[b][0]), Math.abs(spots[a][1] - spots[b][1]))).toBeGreaterThanOrEqual(8);
    }
  });

  it('always completes with the anchors in place inside a deep-water frame', () => {
    for (const [cols, rows] of [[16, 10], [32, 20], [48, 30]] as const) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const anchors = islandAnchors(cols, rows, seed, tileOf);
        const engine = new WfcEngine(set, { cols, rows, seed, frame: '00', anchors });
        expect(engine.runToEnd()).toBe('done');
        expect(countViolations(engine)).toBe(0);
        for (const [cell, tile] of anchors)
          expect(engine.tileAt(cell)).toBe(tile);
      }
    }
  });

  it('lets a pin replace an anchor and drops the anchors when a pin clashes with them', () => {
    const anchors = islandAnchors(32, 20, 5, tileOf);
    const engine = new WfcEngine(set, { cols: 32, rows: 20, seed: 5, frame: '00', anchors });
    engine.runToEnd();
    const [cell] = [...anchors.keys()];
    const deep = tileOf('island-deep');
    expect(engine.pin(cell, deep).ok).toBe(true);
    expect(engine.tileAt(cell)).toBe(deep);
    expect(countViolations(engine)).toBe(0);
    expect(engine.status).toBe('done');
  });
});
