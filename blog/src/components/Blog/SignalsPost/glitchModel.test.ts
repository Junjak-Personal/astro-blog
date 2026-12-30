import type { GlitchScenario } from './glitchModel';
import { describe, expect, it } from 'vitest';
import { createNameDemo, INITIAL_NAME, NAME_STEPS } from './glitchModel';
import { createNaiveCore } from './naiveCore';
import { createReactiveCore } from './reactiveCore';

function run(engine: 'naive' | 'pushpull', scenario: GlitchScenario) {
  const demo = createNameDemo(engine === 'naive' ? createNaiveCore() : createReactiveCore(), INITIAL_NAME);
  demo.apply(scenario, NAME_STEPS[0]);
  return demo.log().filter((entry) => entry.update === 1);
}

describe('glitchModel', () => {
  it('single write: naive shows one glitch, push-pull none', () => {
    const naive = run('naive', 'single');
    const pushPull = run('pushpull', 'single');
    expect(naive.map((entry) => entry.consistent)).toEqual([false, true]);
    expect(naive[0]).toMatchObject({ fullName: 'Ada Hopper', initials: 'GH' });
    expect(pushPull).toHaveLength(1);
    expect(pushPull[0]).toMatchObject({ fullName: 'Ada Hopper', initials: 'AH', consistent: true });
  });

  it('batch: naive runs the effect four times, push-pull once', () => {
    const naive = run('naive', 'batch');
    const pushPull = run('pushpull', 'batch');
    expect(naive).toHaveLength(4);
    expect(naive.filter((entry) => !entry.consistent)).toHaveLength(2);
    expect(pushPull).toHaveLength(1);
    expect(pushPull[0]).toMatchObject({ fullName: 'Ada Lovelace', initials: 'AL' });
  });

  it('sequential writes without batch: push-pull runs twice but never glitches', () => {
    const naive = run('naive', 'sequential');
    const pushPull = run('pushpull', 'sequential');
    expect(naive).toHaveLength(4);
    expect(naive.some((entry) => !entry.consistent)).toBe(true);
    expect(pushPull).toHaveLength(2);
    expect(pushPull.every((entry) => entry.consistent)).toBe(true);
  });

  it('keeps every push-pull entry consistent across all steps and scenarios', () => {
    for (const scenario of ['single', 'batch', 'sequential'] as const) {
      const demo = createNameDemo(createReactiveCore());
      for (const step of NAME_STEPS)
        demo.apply(scenario, step);
      expect(demo.log().every((entry) => entry.consistent)).toBe(true);
    }
  });

  it('records the initial run as update 0', () => {
    const demo = createNameDemo(createReactiveCore());
    expect(demo.log()).toEqual([{ seq: 1, fullName: 'Grace Hopper', initials: 'GH', consistent: true, update: 0 }]);
  });
});
