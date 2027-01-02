import { describe, expect, it } from 'vitest';
import {
  buildSpeculationRulesJson,
  COLD_NAVIGATION_TOTAL_MS,
  evaluateSpeculation,
  simulateAbortableRouteFetch,
} from './speculationNavModel';

describe('speculationNavModel', () => {
  it('reduces click wait monotonically as eagerness increases on a 320ms hover', () => {
    const conservative = evaluateSpeculation('conservative', 'prerender', 320);
    const moderate = evaluateSpeculation('moderate', 'prerender', 320);
    const eager = evaluateSpeculation('eager', 'prerender', 320);
    const immediate = evaluateSpeculation('immediate', 'prerender', 320);

    expect(conservative.clickWaitMs).toBeGreaterThan(moderate.clickWaitMs);
    expect(moderate.clickWaitMs).toBeGreaterThan(eager.clickWaitMs);
    expect(eager.clickWaitMs).toBeGreaterThanOrEqual(immediate.clickWaitMs);
    expect(immediate.clickWaitMs).toBe(0);
    expect(immediate.savedMs).toBe(COLD_NAVIGATION_TOTAL_MS);
  });

  it('leaves the render phase pending on click for prefetch rules', () => {
    const prefetchImmediate = evaluateSpeculation('immediate', 'prefetch', 300);
    const renderPhase = prefetchImmediate.phases.find((p) => p.id === 'render');

    expect(renderPhase?.completedBeforeClick).toBe(false);
    expect(prefetchImmediate.clickWaitMs).toBe(220);
    expect(prefetchImmediate.memoryMb).toBeLessThan(
      evaluateSpeculation('immediate', 'prerender', 300).memoryMb,
    );
  });

  it('generates valid speculationrules JSON excluding both bare and wildcard mutating paths', () => {
    const json = buildSpeculationRulesJson('moderate', 'prerender');
    const parsed = JSON.parse(json) as {
      prerender: Array<{
        tag: string;
        eagerness: string;
        where: { and: Array<Record<string, unknown>> };
      }>;
    };

    expect(parsed.prerender).toHaveLength(1);
    expect(parsed.prerender[0].eagerness).toBe('moderate');
    expect(json).toContain('"/logout"');
    expect(json).toContain('"/logout/*"');
    expect(json).toContain('"/admin"');
    expect(json).toContain('"/admin/*"');
  });

  it('rejects simulated route fetch immediately with AbortError when signal aborts', async () => {
    const controller = new AbortController();
    const promise = simulateAbortableRouteFetch('route-a', controller.signal);
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });
});
