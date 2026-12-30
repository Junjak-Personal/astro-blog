import type { NodeInfo, TraceEvent } from './reactiveCore';
import { describe, expect, it } from 'vitest';
import { createNaiveCore } from './naiveCore';
import { createReactiveCore, CycleError } from './reactiveCore';

function setup() {
  const events: TraceEvent[] = [];
  const core = createReactiveCore({ onTrace: (event) => events.push(event) });
  return { core, events };
}

function types(events: TraceEvent[]) {
  return events.map((event) => event.type);
}

describe('reactiveCore: glitch-free diamond', () => {
  it('runs the effect once per write and never sees a half-updated state', () => {
    const { signal, computed, effect } = createReactiveCore();
    const first = signal('Grace');
    const last = signal('Hopper');
    const fullName = computed(() => `${first.get()} ${last.get()}`);
    const initials = computed(() => `${first.get()[0]}${last.get()[0]}`);
    const seen: string[] = [];
    effect(() => {
      seen.push(`${fullName.get()}|${initials.get()}`);
    });

    first.set('Ada');
    last.set('Lovelace');

    expect(seen).toEqual(['Grace Hopper|GH', 'Ada Hopper|AH', 'Ada Lovelace|AL']);
  });

  it('shares one recompute between two paths that reach the same node', () => {
    const { core } = setup();
    let totalRuns = 0;
    const a = core.signal(1);
    const left = core.computed(() => a.get() + 1);
    const right = core.computed(() => a.get() * 2);
    const total = core.computed(() => {
      totalRuns += 1;
      return left.get() + right.get();
    });
    const seen: number[] = [];
    core.effect(() => {
      seen.push(total.get());
    });
    a.set(5);
    expect(seen).toEqual([4, 16]);
    expect(totalRuns).toBe(2);
  });
});

describe('reactiveCore: lazy computed', () => {
  it('does not run until read, then caches until a source changes', () => {
    const { signal, computed } = createReactiveCore();
    let runs = 0;
    const a = signal(2);
    const square = computed(() => {
      runs += 1;
      return a.get() ** 2;
    });
    expect(runs).toBe(0);
    expect(square.get()).toBe(4);
    expect(square.get()).toBe(4);
    expect(runs).toBe(1);
    a.set(3);
    expect(runs).toBe(1);
    expect(square.get()).toBe(9);
    expect(runs).toBe(2);
  });

  it('stays dirty without recomputing while nobody reads it', () => {
    const { core } = setup();
    let runs = 0;
    const a = core.signal(1);
    const unread = core.computed(() => {
      runs += 1;
      return a.get() * 100;
    });
    unread.peek();
    a.set(2);
    a.set(3);
    expect(runs).toBe(1);
    expect(unread.info().color).toBe('dirty');
    expect(unread.peek()).toBe(300);
    expect(runs).toBe(2);
    expect(unread.info().color).toBe('clean');
  });
});

describe('reactiveCore: equality cutoff', () => {
  it('stops propagation when a computed recomputes to an equal value', () => {
    const { core, events } = setup();
    let labelRuns = 0;
    let effectRuns = 0;
    const a = core.signal(1);
    const parity = core.computed(() => a.get() % 2, { name: 'parity' });
    const label = core.computed(() => {
      labelRuns += 1;
      return parity.get() === 0 ? 'even' : 'odd';
    }, { name: 'label' });
    core.effect(() => {
      effectRuns += 1;
      label.get();
    });
    events.length = 0;

    a.set(3);
    expect(labelRuns).toBe(1);
    expect(effectRuns).toBe(1);
    expect(types(events)).toContain('skip-equal');
    expect(events.filter((event) => event.type === 'recompute').map((event) => event.name)).toEqual(['parity']);

    a.set(4);
    expect(labelRuns).toBe(2);
    expect(effectRuns).toBe(2);
  });

  it('honours a custom equals on source and computed', () => {
    const { signal, computed, effect } = createReactiveCore();
    const point = signal({ x: 1, y: 1 }, { equals: (p, q) => p.x === q.x && p.y === q.y });
    const norm = computed(() => Math.hypot(point.get().x, point.get().y));
    let runs = 0;
    effect(() => {
      runs += 1;
      norm.get();
    });
    point.set({ x: 1, y: 1 });
    expect(runs).toBe(1);
    point.set({ x: 3, y: 4 });
    expect(runs).toBe(2);
  });
});

describe('reactiveCore: batch', () => {
  it('defers effects until the outermost batch ends', () => {
    const { signal, computed, effect, batch } = createReactiveCore();
    const a = signal(1);
    const b = signal(2);
    const sum = computed(() => a.get() + b.get());
    const seen: number[] = [];
    effect(() => {
      seen.push(sum.get());
    });
    batch(() => {
      a.set(10);
      batch(() => b.set(20));
      expect(seen).toEqual([3]);
      expect(sum.get()).toBe(30);
    });
    expect(seen).toEqual([3, 30]);
  });

  it('flushes even when the batched function throws', () => {
    const { signal, effect, batch } = createReactiveCore();
    const a = signal(0);
    const seen: number[] = [];
    effect(() => {
      seen.push(a.get());
    });
    expect(() => batch(() => {
      a.set(1);
      throw new Error('boom');
    })).toThrow('boom');
    expect(seen).toEqual([0, 1]);
  });
});

describe('reactiveCore: dynamic dependencies', () => {
  it('drops the edge to a source that is no longer read', () => {
    const { core, events } = setup();
    const show = core.signal(true, { name: 'show' });
    const a = core.signal(1, { name: 'a' });
    const b = core.signal(100, { name: 'b' });
    let runs = 0;
    const picked = core.computed(() => (show.get() ? a.get() : b.get()), { name: 'picked' });
    core.effect(() => {
      runs += 1;
      picked.get();
    });
    expect(picked.info().sourceIds).toEqual([show.id, a.id]);

    b.set(101);
    expect(runs).toBe(1);

    events.length = 0;
    show.set(false);
    expect(picked.info().sourceIds).toEqual([show.id, b.id]);
    expect(events.filter((event) => event.type === 'unlink')).toMatchObject([{ id: picked.id, sourceId: a.id }]);
    expect(events.filter((event) => event.type === 'link')).toMatchObject([{ id: picked.id, sourceId: b.id }]);

    runs = 0;
    a.set(2);
    expect(runs).toBe(0);
    b.set(102);
    expect(runs).toBe(1);
  });

  it('registers a dependency only once per run', () => {
    const { signal, computed } = createReactiveCore();
    const a = signal(1);
    const twice = computed(() => a.get() + a.get());
    twice.get();
    expect(twice.info().sourceIds).toEqual([a.id]);
    expect(a.info().observerIds).toEqual([twice.id]);
  });
});

describe('reactiveCore: cycles', () => {
  it('throws a CycleError for a self reference', () => {
    const { computed } = createReactiveCore();
    const self: { read: () => number } = { read: () => 0 };
    const cell = computed((): number => self.read() + 1);
    self.read = () => cell.get();
    expect(() => cell.get()).toThrow(CycleError);
  });

  it('marks every node on the loop and recovers once the loop is broken', () => {
    const { core } = setup();
    const formulaA = core.signal('=B');
    const formulaB = core.signal('=1');
    const table: Record<string, { get: () => number }> = {};
    const cellA = core.computed((): number => (formulaA.get() === '=B' ? table.B.get() : 5), { name: 'A' });
    const cellB = core.computed((): number => (formulaB.get() === '=A' ? table.A.get() : 1), { name: 'B' });
    table.A = cellA;
    table.B = cellB;

    expect(cellA.get()).toBe(1);
    formulaB.set('=A');
    expect(() => cellA.get()).toThrow(CycleError);
    expect(() => cellB.get()).toThrow(CycleError);

    formulaB.set('=1');
    expect(cellA.get()).toBe(1);
    expect(cellB.get()).toBe(1);
  });

  it('records a cycle trace event', () => {
    const { core, events } = setup();
    const holder: { read: () => number } = { read: () => 0 };
    const loop = core.computed((): number => holder.read(), { name: 'loop' });
    holder.read = () => loop.get();
    expect(() => loop.get()).toThrow(CycleError);
    expect(types(events)).toContain('cycle');
  });
});

describe('reactiveCore: dispose and cleanup', () => {
  it('does not run an effect after dispose and unlinks it', () => {
    const { signal, effect } = createReactiveCore();
    const a = signal(0);
    let runs = 0;
    const handle = effect(() => {
      runs += 1;
      a.get();
    });
    a.set(1);
    expect(runs).toBe(2);
    handle.dispose();
    expect(handle.disposed).toBe(true);
    expect(a.info().observerIds).toEqual([]);
    a.set(2);
    a.set(3);
    expect(runs).toBe(2);
  });

  it('runs the previous cleanup before each re-run and on dispose', () => {
    const { signal, effect } = createReactiveCore();
    const a = signal(0);
    const log: string[] = [];
    const handle = effect(() => {
      const value = a.get();
      log.push(`run ${value}`);
      return () => log.push(`cleanup ${value}`);
    });
    a.set(1);
    handle.dispose();
    expect(log).toEqual(['run 0', 'cleanup 0', 'run 1', 'cleanup 1']);
  });

  it('disposes child effects when the parent re-runs', () => {
    const { signal, effect } = createReactiveCore();
    const outer = signal(0);
    const inner = signal(0);
    let childRuns = 0;
    effect(() => {
      outer.get();
      effect(() => {
        inner.get();
        childRuns += 1;
      });
    });
    expect(childRuns).toBe(1);
    outer.set(1);
    expect(childRuns).toBe(2);
    inner.set(1);
    expect(childRuns).toBe(3);
  });
});

describe('reactiveCore: guards and helpers', () => {
  it('forbids writes inside a computed', () => {
    const { signal, computed } = createReactiveCore();
    const a = signal(0);
    const bad = computed(() => {
      a.set(1);
      return 1;
    });
    expect(() => bad.get()).toThrow(/inside computed/);
  });

  it('untrack reads without subscribing', () => {
    const { signal, computed, effect, untrack } = createReactiveCore();
    const tracked = signal(1);
    const hidden = signal(1);
    let runs = 0;
    const sum = computed(() => tracked.get() + untrack(() => hidden.get()));
    effect(() => {
      runs += 1;
      sum.get();
    });
    hidden.set(2);
    expect(runs).toBe(1);
    tracked.set(2);
    expect(runs).toBe(2);
    expect(sum.get()).toBe(4);
  });

  it('caches a thrown error and rethrows it until a source changes', () => {
    const { signal, computed } = createReactiveCore();
    let runs = 0;
    const a = signal(0);
    const fragile = computed(() => {
      runs += 1;
      if (a.get() === 0)
        throw new Error('zero');
      return 10 / a.get();
    });
    expect(() => fragile.get()).toThrow('zero');
    expect(() => fragile.get()).toThrow('zero');
    expect(runs).toBe(1);
    a.set(5);
    expect(fragile.get()).toBe(2);
  });

  it('surfaces an effect error after the flush and keeps the graph usable', () => {
    const { signal, effect } = createReactiveCore();
    const a = signal(0);
    const seen: number[] = [];
    effect(() => {
      const value = a.get();
      if (value === 1)
        throw new Error('effect failed');
      seen.push(value);
    });
    expect(() => a.set(1)).toThrow('effect failed');
    a.set(2);
    expect(seen).toEqual([0, 2]);
  });

  it('stops a runaway effect loop', () => {
    const { signal, effect } = createReactiveCore();
    const a = signal(0);
    const b = signal(0);
    effect(() => {
      b.set(a.get() + 1);
    });
    effect(() => {
      a.set(b.get() + 1);
    });
    expect(() => a.set(100)).toThrow(/Effect loop/);
  });
});

describe('reactiveCore: trace', () => {
  it('reports push marks before pull recomputes', () => {
    const { core, events } = setup();
    const a = core.signal(1, { name: 'a' });
    const double = core.computed(() => a.get() * 2, { name: 'double' });
    core.effect(() => {
      double.get();
    }, { name: 'render' });
    events.length = 0;

    a.set(2);
    expect(events.map((event) => `${event.type}:${event.name}`)).toEqual([
      'set:a',
      'mark-dirty:double',
      'mark-check:render',
      'recompute:double',
      'mark-dirty:render',
      'effect-run:render',
    ]);
  });

  it('reports an unchanged CHECK node as skipped without running it', () => {
    const { core, events } = setup();
    const a = core.signal(1, { name: 'a' });
    const even = core.computed(() => a.get() % 2 === 0, { name: 'even' });
    const label = core.computed(() => (even.get() ? 'even' : 'odd'), { name: 'label' });
    core.effect(() => {
      label.get();
    }, { name: 'render' });
    events.length = 0;
    a.set(3);
    const skipped = events.filter((event): event is Extract<TraceEvent, { type: 'skip-equal' }> => event.type === 'skip-equal');
    expect(skipped.map((event) => `${event.name}:${event.reason}`)).toEqual(['even:equal', 'label:unchanged', 'render:unchanged']);
  });

  it('exposes a consistent graph through info()', () => {
    const { core } = setup();
    const a = core.signal(1);
    const b = core.computed(() => a.get() + 1);
    const handle = core.effect(() => {
      b.get();
    });
    const infos: NodeInfo[] = [a.info(), b.info(), handle.info()];
    expect(infos.map((info) => info.kind)).toEqual(['source', 'computed', 'effect']);
    expect(infos[0].observerIds).toEqual([b.id]);
    expect(infos[2].sourceIds).toEqual([b.id]);
    expect(infos.every((info) => info.color === 'clean')).toBe(true);
  });
});

describe('naiveCore: eager push glitches', () => {
  it('lets an effect observe an inconsistent intermediate state', () => {
    const { signal, computed, effect } = createNaiveCore();
    const first = signal('Grace');
    const last = signal('Hopper');
    const fullName = computed(() => `${first.get()} ${last.get()}`);
    const initials = computed(() => `${first.get()[0]}${last.get()[0]}`);
    const seen: string[] = [];
    effect(() => {
      seen.push(`${fullName.get()}|${initials.get()}`);
    });
    first.set('Ada');
    expect(seen).toEqual(['Grace Hopper|GH', 'Ada Hopper|GH', 'Ada Hopper|AH']);
  });
});
