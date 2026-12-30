/**
 * reactiveCore: a dependency-free push-pull reactive graph (CLEAN / CHECK / DIRTY).
 *
 * - write  : a source marks its direct observers DIRTY and everything below CHECK (push, no user code runs)
 * - read   : a node asks its sources first (pull); only nodes whose inputs really changed recompute
 * - cutoff : a computed that recomputes to an equal value does not dirty its observers
 * - deps   : sources are re-collected on every run, so edges follow the code path that actually ran
 *
 * The optional `onTrace` hook reports every step so the labs can replay propagation.
 */

export type NodeKind = 'source' | 'computed' | 'effect';
export type NodeColor = 'clean' | 'check' | 'dirty';

export type TraceEvent
  = | { type: 'set'; id: number; name: string; value: string }
    | { type: 'mark-dirty'; id: number; name: string; cause: number | null }
    | { type: 'mark-check'; id: number; name: string; cause: number }
    | { type: 'recompute'; id: number; name: string; value: string; changed: boolean }
    | { type: 'skip-equal'; id: number; name: string; reason: 'equal' | 'unchanged' }
    | { type: 'effect-run'; id: number; name: string }
    | { type: 'link'; id: number; name: string; sourceId: number }
    | { type: 'unlink'; id: number; name: string; sourceId: number }
    | { type: 'cycle'; id: number; name: string }
    | { type: 'dispose'; id: number; name: string };

export interface NodeInfo {
  id: number;
  name: string;
  kind: NodeKind;
  color: NodeColor;
  sourceIds: number[];
  observerIds: number[];
}

export interface Readable<T> {
  readonly id: number;
  readonly name: string;
  readonly kind: NodeKind;
  /** Reads the value and, inside a computed or effect, records a dependency. */
  get: () => T;
  /** Reads the value without recording a dependency. */
  peek: () => T;
  info: () => NodeInfo;
}

export interface Writable<T> extends Readable<T> {
  set: (value: T) => void;
  update: (updater: (previous: T) => T) => void;
}

export interface EffectHandle {
  readonly id: number;
  readonly name: string;
  readonly disposed: boolean;
  dispose: () => void;
  info: () => NodeInfo;
}

export type EffectFn = () => void | (() => void);

export interface NodeOptions<T> {
  name?: string;
  equals?: (a: T, b: T) => boolean;
}

export interface CoreOptions {
  onTrace?: (event: TraceEvent) => void;
  /** Turns a value into the text shown in trace events. Defaults to `String`. */
  format?: (value: unknown) => string;
}

export interface ReactiveCore {
  signal: <T>(initial: T, options?: NodeOptions<T>) => Writable<T>;
  computed: <T>(fn: () => T, options?: NodeOptions<T>) => Readable<T>;
  effect: (fn: EffectFn, options?: { name?: string }) => EffectHandle;
  batch: <T>(fn: () => T) => T;
  untrack: <T>(fn: () => T) => T;
}

export class CycleError extends Error {
  readonly nodeName: string;

  constructor(nodeName: string) {
    super(`Cycle detected while evaluating ${nodeName}`);
    this.name = 'CycleError';
    this.nodeName = nodeName;
  }
}

const CLEAN = 0;
const CHECK = 1;
const DIRTY = 2;
type State = typeof CLEAN | typeof CHECK | typeof DIRTY;

const MAX_EFFECT_RUNS_PER_FLUSH = 10_000;

function toError(value: Error | string | number | boolean | object | null | undefined): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function defaultFormat(value: unknown): string {
  try {
    return typeof value === 'string' ? value : String(value);
  }
  catch {
    return '[unprintable]';
  }
}

export function createReactiveCore(options: CoreOptions = {}): ReactiveCore {
  const onTrace = options.onTrace;
  const format = options.format ?? defaultFormat;

  let nextId = 1;
  /** Node whose function is executing (computed or effect). Used to forbid writes inside computed. */
  let running: DerivedNode | null = null;
  /** Observer that collects reads. `untrack` sets it to null. */
  let tracking: DerivedNode | null = null;
  let batchDepth = 0;
  let flushing = false;
  const queue: EffectNode[] = [];

  abstract class BaseNode {
    readonly id = nextId++;
    readonly name: string;
    abstract readonly kind: NodeKind;
    state: State = CLEAN;
    readonly observers = new Set<DerivedNode>();

    constructor(name: string | undefined, prefix: string) {
      this.name = name ?? `${prefix}${this.id}`;
    }

    get color(): NodeColor {
      return this.state === CLEAN ? 'clean' : this.state === CHECK ? 'check' : 'dirty';
    }

    sourceIds(): number[] {
      return [];
    }

    info = (): NodeInfo => ({
      id: this.id,
      name: this.name,
      kind: this.kind,
      color: this.color,
      sourceIds: this.sourceIds(),
      observerIds: [...this.observers].map((node) => node.id),
    });
  }

  abstract class DerivedNode extends BaseNode {
    sources: BaseNode[] = [];
    updating = false;
    collected: BaseNode[] = [];
    collectedSet = new Set<BaseNode>();

    override sourceIds(): number[] {
      return this.sources.map((node) => node.id);
    }
  }

  class SignalNode<T> extends BaseNode {
    readonly kind = 'source' as const;
    value: T;
    private readonly equals: (a: T, b: T) => boolean;

    constructor(initial: T, opts: NodeOptions<T> | undefined) {
      super(opts?.name, 's');
      this.value = initial;
      this.equals = opts?.equals ?? Object.is;
    }

    get = (): T => {
      collect(this);
      return this.value;
    };

    peek = (): T => this.value;

    set = (next: T): void => {
      if (running !== null && running.kind === 'computed')
        throw new Error(`Cannot write ${this.name} inside computed ${running.name}`);
      if (this.equals(this.value, next))
        return;
      this.value = next;
      if (onTrace)
        onTrace({ type: 'set', id: this.id, name: this.name, value: format(next) });
      for (const observer of [...this.observers])
        mark(observer, DIRTY, this.id);
      if (batchDepth === 0)
        flush();
    };

    update = (updater: (previous: T) => T): void => {
      this.set(updater(this.value));
    };
  }

  class ComputedNode<T> extends DerivedNode {
    readonly kind = 'computed' as const;
    value: T | undefined;
    error: Error | undefined;
    hasError = false;
    initialized = false;
    private readonly fn: () => T;
    private readonly equals: (a: T, b: T) => boolean;

    constructor(fn: () => T, opts: NodeOptions<T> | undefined) {
      super(opts?.name, 'c');
      this.fn = fn;
      this.equals = opts?.equals ?? Object.is;
      this.state = DIRTY;
    }

    get = (): T => {
      refresh(this);
      // Link before rethrowing a cached error so the reader re-runs once the cause is fixed.
      collect(this);
      return this.read();
    };

    peek = (): T => {
      refresh(this);
      return this.read();
    };

    private read(): T {
      if (this.hasError && this.error)
        throw this.error;
      return this.value as T;
    }

    /** Runs the user function. Returns whether the observable result changed. */
    recompute(): boolean {
      const previousTracking = tracking;
      const previousRunning = running;
      const previousSources = this.sources;
      this.collected = [];
      this.collectedSet = new Set();
      this.state = CLEAN;
      this.updating = true;
      /* eslint-disable ts/no-this-alias -- the active node lives in closure state */
      tracking = this;
      running = this;
      /* eslint-enable ts/no-this-alias */
      let changed = true;
      try {
        const next = this.fn();
        const hadValue = this.initialized && !this.hasError;
        changed = !hadValue || !this.equals(this.value as T, next);
        // Keep the previous reference when the new value is "equal" so snapshots stay stable.
        if (changed)
          this.value = next;
        this.error = undefined;
        this.hasError = false;
      }
      catch (caught) {
        const error = toError(caught as Error);
        this.error = error;
        this.hasError = true;
        changed = true;
        if (error instanceof CycleError && onTrace)
          onTrace({ type: 'cycle', id: this.id, name: this.name });
      }
      finally {
        tracking = previousTracking;
        running = previousRunning;
        this.updating = false;
        this.initialized = true;
      }
      reconcile(this, previousSources, this.collected);
      if (onTrace) {
        onTrace({
          type: 'recompute',
          id: this.id,
          name: this.name,
          value: this.hasError ? `!${this.error?.name ?? 'Error'}` : format(this.value),
          changed,
        });
      }
      if (changed) {
        for (const observer of [...this.observers])
          escalate(observer, this.id);
      }
      else if (onTrace) {
        onTrace({ type: 'skip-equal', id: this.id, name: this.name, reason: 'equal' });
      }
      return changed;
    }
  }

  class EffectNode extends DerivedNode implements EffectHandle {
    readonly kind = 'effect' as const;
    disposed = false;
    queued = false;
    pendingError: Error | undefined;
    cleanup: (() => void) | undefined;
    children: EffectNode[] = [];
    parent: EffectNode | null = null;
    private readonly fn: EffectFn;

    constructor(fn: EffectFn, name: string | undefined) {
      super(name, 'e');
      this.fn = fn;
      this.state = DIRTY;
    }

    dispose = (): void => {
      if (this.disposed)
        return;
      this.disposed = true;
      this.runCleanup();
      for (const child of [...this.children])
        child.dispose();
      this.children = [];
      for (const source of this.sources)
        source.observers.delete(this);
      this.sources = [];
      if (this.parent)
        this.parent.children = this.parent.children.filter((child) => child !== this);
      if (onTrace)
        onTrace({ type: 'dispose', id: this.id, name: this.name });
    };

    runCleanup(): void {
      const cleanup = this.cleanup;
      if (!cleanup)
        return;
      this.cleanup = undefined;
      const previousTracking = tracking;
      tracking = null;
      try {
        cleanup();
      }
      finally {
        tracking = previousTracking;
      }
    }

    run(): void {
      const previousTracking = tracking;
      const previousRunning = running;
      const previousSources = this.sources;
      this.runCleanup();
      for (const child of [...this.children])
        child.dispose();
      this.children = [];
      this.collected = [];
      this.collectedSet = new Set();
      this.state = CLEAN;
      this.updating = true;
      /* eslint-disable ts/no-this-alias -- the active node lives in closure state */
      tracking = this;
      running = this;
      /* eslint-enable ts/no-this-alias */
      try {
        const result = this.fn();
        this.cleanup = typeof result === 'function' ? result : undefined;
      }
      catch (caught) {
        this.pendingError = toError(caught as Error);
      }
      finally {
        tracking = previousTracking;
        running = previousRunning;
        this.updating = false;
      }
      reconcile(this, previousSources, this.collected);
      if (onTrace)
        onTrace({ type: 'effect-run', id: this.id, name: this.name });
    }
  }

  function collect(node: BaseNode): void {
    const observer = tracking;
    if (observer === null || observer.collectedSet.has(node))
      return;
    observer.collectedSet.add(node);
    observer.collected.push(node);
  }

  /** Diffs the dependency list of `node` after a run and keeps the observer sets in sync. */
  function reconcile(node: DerivedNode, previous: BaseNode[], next: BaseNode[]): void {
    if (node.kind === 'effect' && (node as EffectNode).disposed) {
      node.sources = [];
      return;
    }
    const nextSet = new Set(next);
    const previousSet = new Set(previous);
    for (const source of previous) {
      if (nextSet.has(source))
        continue;
      source.observers.delete(node);
      if (onTrace)
        onTrace({ type: 'unlink', id: node.id, name: node.name, sourceId: source.id });
    }
    for (const source of next) {
      if (previousSet.has(source))
        continue;
      source.observers.add(node);
      if (onTrace)
        onTrace({ type: 'link', id: node.id, name: node.name, sourceId: source.id });
    }
    node.sources = next;
  }

  /** Marks `node` at least as stale as `level` and propagates CHECK downstream. */
  function mark(node: DerivedNode, level: State, cause: number): void {
    if (node.state >= level)
      return;
    const previous = node.state;
    node.state = level;
    if (onTrace) {
      if (level === DIRTY)
        onTrace({ type: 'mark-dirty', id: node.id, name: node.name, cause });
      else
        onTrace({ type: 'mark-check', id: node.id, name: node.name, cause });
    }
    if (node.kind === 'effect')
      enqueue(node as EffectNode);
    if (previous === CLEAN) {
      for (const observer of [...node.observers])
        mark(observer, CHECK, node.id);
    }
  }

  /**
   * A source of `node` changed while it was waiting in CHECK: it must recompute.
   * CLEAN observers are skipped on purpose; they are the node currently being evaluated.
   */
  function escalate(node: DerivedNode, cause: number): void {
    if (node.state !== CHECK)
      return;
    node.state = DIRTY;
    if (onTrace)
      onTrace({ type: 'mark-dirty', id: node.id, name: node.name, cause });
  }

  function enqueue(effect: EffectNode): void {
    if (effect.queued || effect.disposed)
      return;
    effect.queued = true;
    queue.push(effect);
  }

  /** Pull: bring `node` up to date, recomputing only when a source really changed. */
  function refresh(node: BaseNode): void {
    if (node.kind === 'source')
      return;
    const derived = node as DerivedNode;
    // Re-entering a node that is still evaluating means the graph has a cycle.
    if (derived.updating)
      throw new CycleError(derived.name);
    if (derived.state === CLEAN)
      return;
    if (derived.state === CHECK) {
      derived.updating = true;
      try {
        for (const source of derived.sources) {
          refresh(source);
          // A source that changed escalates this node to DIRTY while we iterate.
          if ((derived.state as State) === DIRTY)
            break;
        }
      }
      finally {
        derived.updating = false;
      }
    }
    // The check loop above may have escalated the node to DIRTY, so read the state again.
    const stateNow = derived.state as State;
    if (stateNow === DIRTY) {
      if (derived.kind === 'computed')
        (derived as ComputedNode<never>).recompute();
      else
        (derived as EffectNode).run();
    }
    else if (stateNow === CHECK) {
      derived.state = CLEAN;
      if (onTrace)
        onTrace({ type: 'skip-equal', id: derived.id, name: derived.name, reason: 'unchanged' });
    }
  }

  function flush(): void {
    if (flushing)
      return;
    flushing = true;
    const errors: Error[] = [];
    let runs = 0;
    try {
      for (let index = 0; index < queue.length; index++) {
        const effect = queue[index];
        effect.queued = false;
        if (effect.disposed || effect.state === CLEAN)
          continue;
        runs += 1;
        if (runs > MAX_EFFECT_RUNS_PER_FLUSH) {
          errors.push(new Error('Effect loop: too many effect runs in one flush'));
          break;
        }
        refresh(effect);
        if (effect.pendingError) {
          errors.push(effect.pendingError);
          effect.pendingError = undefined;
        }
      }
    }
    finally {
      for (const effect of queue)
        effect.queued = false;
      queue.length = 0;
      flushing = false;
    }
    if (errors.length > 0)
      throw errors[0];
  }

  function signal<T>(initial: T, opts?: NodeOptions<T>): Writable<T> {
    return new SignalNode(initial, opts);
  }

  function computed<T>(fn: () => T, opts?: NodeOptions<T>): Readable<T> {
    return new ComputedNode(fn, opts);
  }

  function effect(fn: EffectFn, opts?: { name?: string }): EffectHandle {
    const node = new EffectNode(fn, opts?.name);
    if (running !== null && running.kind === 'effect') {
      node.parent = running as EffectNode;
      node.parent.children.push(node);
    }
    node.run();
    if (node.pendingError) {
      const error = node.pendingError;
      node.pendingError = undefined;
      throw error;
    }
    return node;
  }

  function batch<T>(fn: () => T): T {
    batchDepth += 1;
    try {
      return fn();
    }
    finally {
      batchDepth -= 1;
      if (batchDepth === 0)
        flush();
    }
  }

  function untrack<T>(fn: () => T): T {
    const previous = tracking;
    tracking = null;
    try {
      return fn();
    }
    finally {
      tracking = previous;
    }
  }

  return { signal, computed, effect, batch, untrack };
}

const defaultCore = createReactiveCore();
export const { signal, computed, effect, batch, untrack } = defaultCore;
