/**
 * naiveCore: the same API as reactiveCore, but with eager push propagation.
 *
 * A write immediately re-runs every observer, depth first, in subscription order. There is no
 * coloring, no topological ordering and no batching, so a diamond-shaped graph lets an effect
 * observe a half-updated world (a glitch). It exists only to be compared against reactiveCore.
 */

import type { CoreOptions, EffectFn, EffectHandle, NodeInfo, NodeOptions, Readable, TraceEvent, Writable } from './reactiveCore';

export interface Engine {
  signal: <T>(initial: T, options?: NodeOptions<T>) => Writable<T>;
  computed: <T>(fn: () => T, options?: NodeOptions<T>) => Readable<T>;
  effect: (fn: EffectFn, options?: { name?: string }) => EffectHandle;
  batch: <T>(fn: () => T) => T;
}

export function createNaiveCore(options: Pick<CoreOptions, 'onTrace' | 'format'> = {}): Engine {
  const onTrace = options.onTrace;
  const format = options.format ?? ((value: unknown) => String(value));
  let nextId = 1;
  let current: Observer | null = null;

  interface Observer {
    readonly id: number;
    readonly name: string;
    sources: Set<Source>;
    notify: () => void;
  }

  interface Source {
    readonly id: number;
    readonly observers: Set<Observer>;
  }

  function emit(event: TraceEvent): void {
    if (onTrace)
      onTrace(event);
  }

  function track(source: Source): void {
    if (current)
      pending.get(current)?.add(source);
  }

  const pending = new WeakMap<Observer, Set<Source>>();

  /** Runs `body` while collecting reads, then diffs subscriptions so existing order is preserved. */
  function runTracked<R>(observer: Observer, body: () => R): R {
    const previous = current;
    const reads = new Set<Source>();
    pending.set(observer, reads);
    current = observer;
    try {
      return body();
    }
    finally {
      current = previous;
      for (const source of observer.sources) {
        if (!reads.has(source))
          source.observers.delete(observer);
      }
      for (const source of reads) {
        if (!observer.sources.has(source))
          source.observers.add(observer);
      }
      observer.sources = reads;
      pending.delete(observer);
    }
  }

  function infoOf(id: number, name: string, kind: NodeInfo['kind'], source: Source | null, observer: Observer | null): NodeInfo {
    return {
      id,
      name,
      kind,
      color: 'clean',
      sourceIds: observer ? [...observer.sources].map((node) => node.id) : [],
      observerIds: source ? [...source.observers].map((node) => node.id) : [],
    };
  }

  function signal<T>(initial: T, opts?: NodeOptions<T>): Writable<T> {
    const id = nextId++;
    const name = opts?.name ?? `s${id}`;
    const equals = opts?.equals ?? Object.is;
    const node: Source = { id, observers: new Set() };
    let value = initial;
    const set = (next: T): void => {
      if (equals(value, next))
        return;
      value = next;
      emit({ type: 'set', id, name, value: format(next) });
      for (const observer of [...node.observers])
        observer.notify();
    };
    return {
      id,
      name,
      kind: 'source',
      get: () => {
        track(node);
        return value;
      },
      peek: () => value,
      set,
      update: (updater) => set(updater(value)),
      info: () => infoOf(id, name, 'source', node, null),
    };
  }

  function computed<T>(fn: () => T, opts?: NodeOptions<T>): Readable<T> {
    const id = nextId++;
    const name = opts?.name ?? `c${id}`;
    const equals = opts?.equals ?? Object.is;
    const node: Source & Observer = {
      id,
      name,
      observers: new Set(),
      sources: new Set(),
      notify: () => {
        const previous = value;
        evaluate();
        const changed = !equals(previous, value);
        emit({ type: 'recompute', id, name, value: format(value), changed });
        if (changed) {
          for (const observer of [...node.observers])
            observer.notify();
        }
      },
    };
    let value: T;
    const evaluate = (): void => {
      value = runTracked(node, fn);
    };
    evaluate();
    return {
      id,
      name,
      kind: 'computed',
      get: () => {
        track(node);
        return value;
      },
      peek: () => value,
      info: () => infoOf(id, name, 'computed', node, node),
    };
  }

  function effect(fn: EffectFn, opts?: { name?: string }): EffectHandle {
    const id = nextId++;
    const name = opts?.name ?? `e${id}`;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    const node: Observer = {
      id,
      name,
      sources: new Set(),
      notify: () => {
        if (!disposed)
          run();
      },
    };
    const run = (): void => {
      cleanup?.();
      const result = runTracked(node, fn);
      cleanup = typeof result === 'function' ? result : undefined;
      emit({ type: 'effect-run', id, name });
    };
    run();
    return {
      id,
      name,
      get disposed() {
        return disposed;
      },
      dispose: () => {
        if (disposed)
          return;
        disposed = true;
        cleanup?.();
        for (const source of node.sources)
          source.observers.delete(node);
        node.sources = new Set();
        emit({ type: 'dispose', id, name });
      },
      info: () => infoOf(id, name, 'effect', null, node),
    };
  }

  function batch<T>(fn: () => T): T {
    // Deliberately a no-op: eager push engines have no scheduler to defer effects to.
    return fn();
  }

  return { signal, computed, effect, batch };
}
