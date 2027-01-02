import { describe, expect, it } from 'vitest';
import {
  createEmptyLoopState,
  createPresetLoopState,
  enqueueTask,
  hasPendingWork,
  stepEventLoop,
} from './eventLoopModel';

function drainLoop(initial: ReturnType<typeof createEmptyLoopState>, maxSteps = 40) {
  let state = initial;
  let steps = 0;
  while (hasPendingWork(state) && steps < maxSteps) {
    state = stepEventLoop(state);
    steps += 1;
  }
  return state;
}

describe('eventLoopModel', () => {
  it('computes INP 3-part breakdown with Long Task input delay', () => {
    const start = createPresetLoopState('long-task-delay');
    const finalState = drainLoop(start);

    expect(finalState.inp).not.toBeNull();
    expect(finalState.inp?.complete).toBe(true);
    // Long task (80ms) runs before click handler -> inputDelay = 80ms
    expect(finalState.inp?.inputDelayMs).toBe(80);
    // Click handler = 28ms
    expect(finalState.inp?.processingDurationMs).toBe(28);
    // Microtask (12ms) + rAF (10ms) + Paint (12ms) = 34ms presentationDelay
    expect(finalState.inp?.presentationDelayMs).toBe(34);
    expect(finalState.inp?.totalMs).toBe(80 + 28 + 34);
    expect(finalState.inp?.rating).toBe('good');
  });

  it('drains chained microtasks completely before rAF and Paint (Microtask Starvation)', () => {
    const start = createPresetLoopState('microtask-starvation');
    const finalState = drainLoop(start);

    expect(finalState.inp?.complete).toBe(true);
    expect(finalState.starvationCount).toBeGreaterThanOrEqual(5);

    const firstMicroIdx = finalState.timeline.findIndex((s) => s.kind === 'microtask');
    const lastMicroIdx = finalState.timeline.findLastIndex((s) => s.kind === 'microtask');
    const rafIdx = finalState.timeline.findIndex((s) => s.kind === 'raf');
    const paintIdx = finalState.timeline.findIndex((s) => s.kind === 'paint');
    const timeoutIdx = finalState.timeline.findIndex((s) => s.kind === 'timeout');

    expect(firstMicroIdx).toBeGreaterThan(0);
    expect(lastMicroIdx).toBeGreaterThan(firstMicroIdx);
    // All chained microtasks must drain before rAF, Paint, and setTimeout
    expect(lastMicroIdx).toBeLessThan(rafIdx);
    expect(rafIdx).toBeLessThan(paintIdx);
    expect(paintIdx).toBeLessThan(timeoutIdx);

    // 6 microtasks * 36ms + 8ms rAF + 12ms paint = 236ms presentation delay -> needs-improvement
    expect(finalState.inp?.presentationDelayMs).toBe(236);
    expect(finalState.inp?.totalMs).toBe(18 + 236);
    expect(finalState.inp?.rating).toBe('needs-improvement');
  });

  it('keeps balanced frame within Good INP budget', () => {
    const finalState = drainLoop(createPresetLoopState('balanced-frame'));
    expect(finalState.inp?.totalMs).toBe(22);
    expect(finalState.inp?.rating).toBe('good');
  });

  it('executes manually enqueued microtasks ahead of queued macrotasks', () => {
    let state = createEmptyLoopState();
    state = enqueueTask(state, 'timeout', { label: 'timeout', durationMs: 10 });
    state = enqueueTask(state, 'microtask', { label: 'micro', durationMs: 5 });

    const afterStep1 = stepEventLoop(state);
    expect(afterStep1.activeTask?.kind).toBe('microtask');
    expect(afterStep1.clockMs).toBe(5);

    const afterStep2 = stepEventLoop(afterStep1);
    expect(afterStep2.activeTask?.kind).toBe('timeout');
    expect(afterStep2.clockMs).toBe(15);
  });
});
