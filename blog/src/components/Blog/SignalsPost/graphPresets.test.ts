import type { PresetGraph, PresetId } from './graphPresets';
import { describe, expect, it } from 'vitest';
import { createPreset } from './graphPresets';
import { applyEvent, beginAction, phaseAt, replay } from './traceReplay';

function run(graph: PresetGraph, actionId: string) {
  const action = graph.actions.find((candidate) => candidate.id === actionId);
  if (!action)
    throw new Error(`unknown action ${actionId}`);
  return graph.perform(action.run);
}

function labelOf(graph: PresetGraph, id: number): string {
  return graph.nodes.find((node) => node.id === id)?.label ?? `#${id}`;
}

function assertReplayMatchesCore(graph: PresetGraph, actionId: string) {
  const events = run(graph, actionId);
  const view = replay(beginAction(graph.baseView), events);
  const live = graph.snapshot();
  expect(view.colors).toEqual(live.colors);
  expect([...view.edges].sort()).toEqual([...live.edges].sort());
  return { events, view };
}

describe('graph presets and trace replay', () => {
  const cases: [PresetId, string][] = [
    ['diamond', 'a-inc'],
    ['diamond', 'b-inc'],
    ['cutoff', 'a-inc1'],
    ['cutoff', 'a-inc2'],
    ['dynamic', 'toggle'],
    ['dynamic', 'a-inc'],
    ['dynamic', 'b-inc'],
  ];

  it.each(cases)('%s / %s: replayed colors and edges equal the live graph', (preset, actionId) => {
    assertReplayMatchesCore(createPreset(preset), actionId);
  });

  it('keeps replay and graph in sync across a sequence of actions', () => {
    const graph = createPreset('dynamic');
    let view = graph.baseView;
    for (const actionId of ['toggle', 'b-inc', 'a-inc', 'toggle', 'a-inc']) {
      const events = run(graph, actionId);
      view = replay(beginAction(view), events);
      const live = graph.snapshot();
      expect(view.colors).toEqual(live.colors);
      expect([...view.edges].sort()).toEqual([...live.edges].sort());
    }
  });

  it('diamond: total recomputes once and the unread node stays dirty', () => {
    const graph = createPreset('diamond');
    const { view } = assertReplayMatchesCore(graph, 'a-inc');
    const total = graph.nodes.find((node) => node.label === 'total');
    const unread = graph.nodes.find((node) => node.label === 'unread');
    const render = graph.nodes.find((node) => node.label === 'render');
    expect(view.runs[total?.id ?? -1]).toBe(1);
    expect(view.runs[render?.id ?? -1]).toBe(1);
    expect(view.colors[unread?.id ?? -1]).toBe('dirty');
    expect(view.values[total?.id ?? -1]).toBe('16');
  });

  it('diamond: reading the unread node recomputes it on demand', () => {
    const graph = createPreset('diamond');
    run(graph, 'a-inc');
    const unread = graph.nodes.find((node) => node.label === 'unread');
    const events = graph.perform(() => unread?.read?.());
    expect(events.map((event) => event.type)).toEqual(['recompute']);
    expect(graph.snapshot().colors[unread?.id ?? -1]).toBe('clean');
  });

  it('cutoff: a +2 stops at parity while the other branch keeps going', () => {
    const graph = createPreset('cutoff');
    const { view, events } = assertReplayMatchesCore(graph, 'a-inc2');
    const byLabel = (label: string) => graph.nodes.find((node) => node.label === label)?.id ?? -1;
    expect(view.runs[byLabel('parity')]).toBe(1);
    expect(view.skipped[byLabel('parity')]).toBe('equal');
    expect(view.runs[byLabel('label')]).toBeUndefined();
    expect(view.skipped[byLabel('label')]).toBe('unchanged');
    expect(view.skipped[byLabel('render')]).toBe('unchanged');
    expect(view.runs[byLabel('render')]).toBeUndefined();
    expect(view.runs[byLabel('log')]).toBe(1);
    expect(events.some((event) => event.type === 'effect-run' && labelOf(graph, event.id) === 'render')).toBe(false);
  });

  it('cutoff: a +1 flips parity and reaches render', () => {
    const graph = createPreset('cutoff');
    const { view } = assertReplayMatchesCore(graph, 'a-inc1');
    const render = graph.nodes.find((node) => node.label === 'render');
    const label = graph.nodes.find((node) => node.label === 'label');
    expect(view.runs[render?.id ?? -1]).toBe(1);
    expect(view.values[label?.id ?? -1]).toBe('even');
  });

  it('dynamic: toggling show swaps the a and b edges', () => {
    const graph = createPreset('dynamic');
    const byLabel = (label: string) => graph.nodes.find((node) => node.label === label)?.id ?? -1;
    const picked = byLabel('picked');
    expect(graph.baseView.edges).toContain(`${byLabel('a')}>${picked}`);
    expect(graph.baseView.edges).not.toContain(`${byLabel('b')}>${picked}`);

    const { events, view } = assertReplayMatchesCore(graph, 'toggle');
    expect(events.map((event) => event.type)).toContain('unlink');
    expect(view.edges).toContain(`${byLabel('b')}>${picked}`);
    expect(view.edges).not.toContain(`${byLabel('a')}>${picked}`);
  });

  it('dynamic: a write to a source that is not linked produces no propagation', () => {
    const graph = createPreset('dynamic');
    const events = run(graph, 'b-inc');
    expect(events.map((event) => event.type)).toEqual(['set']);
  });

  it('applyEvent is pure', () => {
    const graph = createPreset('diamond');
    const before = JSON.stringify(graph.baseView);
    const events = run(graph, 'a-inc');
    applyEvent(graph.baseView, events[0]);
    expect(JSON.stringify(graph.baseView)).toBe(before);
  });

  it('phaseAt splits push marks from pull recomputes', () => {
    const graph = createPreset('diamond');
    const events = run(graph, 'a-inc');
    const phases = events.map((_, index) => phaseAt(events, index));
    expect(phases[0]).toBe('push');
    expect(events[phases.indexOf('pull')].type).toBe('recompute');
    expect(phases.lastIndexOf('push')).toBeLessThan(phases.indexOf('pull'));
  });
});
