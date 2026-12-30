import type { Engine } from './naiveCore';

export type GlitchScenario = 'single' | 'batch' | 'sequential';

export interface NameStep {
  first: string;
  last: string;
}

export const NAME_STEPS: readonly NameStep[] = [
  { first: 'Ada', last: 'Lovelace' },
  { first: 'Alan', last: 'Turing' },
  { first: 'Grace', last: 'Hopper' },
  { first: 'Linus', last: 'Torvalds' },
  { first: 'Margaret', last: 'Hamilton' },
];

export const INITIAL_NAME: NameStep = { first: 'Grace', last: 'Hopper' };

export interface EffectLogEntry {
  /** 1-based position in the log of one engine. */
  seq: number;
  fullName: string;
  initials: string;
  /** False when `initials` does not match `fullName`: the effect saw a half-updated graph. */
  consistent: boolean;
  /** Which update (0 = the initial run) produced this entry. */
  update: number;
}

export function initialsOf(fullName: string): string {
  return fullName
    .split(' ')
    .map((word) => word[0] ?? '')
    .join('');
}

export interface NameDemo {
  apply: (scenario: GlitchScenario, step: NameStep) => void;
  log: () => readonly EffectLogEntry[];
  /** Index of the current update; entries are tagged with it. */
  runs: () => number;
}

/** The same diamond graph on any engine: firstName / lastName -> fullName and initials -> one effect. */
export function createNameDemo(engine: Engine, start: NameStep = INITIAL_NAME): NameDemo {
  const first = engine.signal(start.first, { name: 'firstName' });
  const last = engine.signal(start.last, { name: 'lastName' });
  const fullName = engine.computed(() => `${first.get()} ${last.get()}`, { name: 'fullName' });
  const initials = engine.computed(() => `${first.get()[0]}${last.get()[0]}`, { name: 'initials' });
  const entries: EffectLogEntry[] = [];
  let update = 0;

  engine.effect(() => {
    const name = fullName.get();
    const short = initials.get();
    entries.push({
      seq: entries.length + 1,
      fullName: name,
      initials: short,
      consistent: initialsOf(name) === short,
      update,
    });
  }, { name: 'effect' });

  return {
    apply: (scenario, step) => {
      update += 1;
      if (scenario === 'single') {
        first.set(step.first);
        return;
      }
      if (scenario === 'batch') {
        engine.batch(() => {
          first.set(step.first);
          last.set(step.last);
        });
        return;
      }
      first.set(step.first);
      last.set(step.last);
    },
    log: () => entries,
    runs: () => update,
  };
}
