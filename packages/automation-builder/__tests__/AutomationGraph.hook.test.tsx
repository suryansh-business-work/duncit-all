import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import { useFlowGraph } from '../src/builder/useFlowGraph';
import { flow } from './automation-fixtures';
import { BRANCHING } from './graph-harness';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

describe('useFlowGraph', () => {
  const loaded = () => {
    const hook = renderHook(() => useFlowGraph('WHATSAPP'));
    act(() => hook.result.current.load(BRANCHING));
    return hook;
  };

  it('loads a flow clean and carries each step issues', () => {
    const hook = renderHook(() => useFlowGraph('WHATSAPP'));
    act(() => hook.result.current.load({ ...BRANCHING, issues: [{ node_id: 'd1', message: 'No amount' }] }));
    expect(hook.result.current.nodes.map((n) => n.id)).toEqual(['trigger', 'c1', 'k1', 'd1']);
    expect(hook.result.current.nodes.find((n) => n.id === 'd1')?.data.issues).toEqual(['No amount']);
    expect(hook.result.current.dirty).toBe(false);
  });

  it('re-points an exit that already leads somewhere instead of doubling it', () => {
    const hook = loaded();
    act(() => hook.result.current.connect('c1', 'yes', 'k1'));
    const fromYes = hook.result.current.edges.filter((e) => e.source === 'c1' && e.sourceHandle === 'yes');
    expect(fromYes.map((e) => e.target)).toEqual(['k1']);
    expect(hook.result.current.dirty).toBe(true);
  });

  it('ignores a connection from a step to itself and a drag with no target', () => {
    const hook = loaded();
    act(() => hook.result.current.connect('c1', 'no', 'c1'));
    act(() => hook.result.current.onConnect({ source: 'c1', sourceHandle: 'no', target: '' }));
    expect(hook.result.current.edges).toHaveLength(3);
    expect(hook.result.current.dirty).toBe(false);
    act(() => hook.result.current.onConnect({ source: 'c1', sourceHandle: null, target: 'd1' }));
    expect(hook.result.current.edges.some((e) => e.source === 'c1' && e.sourceHandle === 'next' && e.target === 'd1')).toBe(true);
  });

  it('drops the arrows of a removed classify label and of a removed step', () => {
    const hook = loaded();
    act(() => hook.result.current.updateConfig('k1', { labels: ['Sales'] }));
    expect(hook.result.current.edges.find((e) => e.id === 'e3')).toBeUndefined();
    act(() => hook.result.current.removeNode('d1'));
    expect(hook.result.current.edges.map((e) => e.id)).toEqual(['e1']);
    expect(hook.result.current.nodes.some((n) => n.id === 'd1')).toBe(false);
  });

  it('keeps selection on another step when one is removed, and clears it for the removed one', () => {
    const hook = loaded();
    act(() => hook.result.current.select('c1'));
    act(() => hook.result.current.removeNode('k1'));
    expect(hook.result.current.selectedId).toBe('c1');
    act(() => hook.result.current.removeNode('c1'));
    expect(hook.result.current.selected).toBeNull();
  });

  it('disconnects one exit, and flags only moves and removals as edits', () => {
    const hook = loaded();
    act(() => hook.result.current.onNodesChange(new NodeChangeset([{ id: 'd1', type: 'select', selected: true }])));
    act(() => hook.result.current.onEdgesChange(new EdgeChangeset([{ id: 'e1', type: 'select', selected: true }])));
    expect(hook.result.current.dirty).toBe(false);
    act(() => hook.result.current.onNodesChange(new NodeChangeset([{ id: 'd1', type: 'position', position: { x: 5, y: 6 } }])));
    expect(hook.result.current.dirty).toBe(true);
    act(() => hook.result.current.markSaved());
    act(() => hook.result.current.onEdgesChange(new EdgeChangeset([{ id: 'e1', type: 'remove' }])));
    expect(hook.result.current.dirty).toBe(true);
    expect(hook.result.current.edges.find((e) => e.id === 'e1')).toBeUndefined();
    act(() => hook.result.current.disconnect('c1', 'yes'));
    expect(hook.result.current.edges.map((e) => e.id)).toEqual(['e3']);
  });
});

describe('useFlowGraph — keyword router exits', () => {
  const ROUTER = flow({
    nodes: [
      { id: 'trigger', kind: 'trigger', x: 0, y: 0, data: '{}' },
      { id: 'r1', kind: 'keyword_router', x: 0, y: 150, data: '{"routes":[{"keywords":"price"},{"keywords":"hours"},{"keywords":"menu"}]}' },
      { id: 'a', kind: 'send_text', x: 0, y: 300, data: '{"text":"A"}' },
      { id: 'b', kind: 'send_text', x: 200, y: 300, data: '{"text":"B"}' },
      { id: 'c', kind: 'send_text', x: 400, y: 300, data: '{"text":"C"}' },
    ],
    edges: [
      { id: 'e0', source: 'r1', source_handle: 'route:0', target: 'a' },
      { id: 'e1', source: 'r1', source_handle: 'route:1', target: 'b' },
      { id: 'e2', source: 'r1', source_handle: 'route:2', target: 'c' },
      { id: 'e3', source: 'r1', source_handle: 'other', target: 'a' },
    ],
  });

  it('moves the later routes’ arrows up when a route is removed, and drops the removed one', () => {
    const hook = renderHook(() => useFlowGraph('WHATSAPP'));
    act(() => hook.result.current.load(ROUTER));
    act(() =>
      hook.result.current.updateConfig('r1', { routes: [{ keywords: 'price' }, { keywords: 'menu' }] }, { 'route:1': null, 'route:2': 'route:1' })
    );
    const fromRouter = hook.result.current.edges.filter((e) => e.source === 'r1').map((e) => [e.sourceHandle, e.target]);
    expect(fromRouter).toEqual([
      ['route:0', 'a'],
      ['route:1', 'c'],
      ['other', 'a'],
    ]);
  });

  it('without a map, keeps arrows by position and drops the ones past the end', () => {
    const hook = renderHook(() => useFlowGraph('WHATSAPP'));
    act(() => hook.result.current.load(ROUTER));
    act(() => hook.result.current.updateConfig('r1', { routes: [{ keywords: 'price' }] }));
    expect(hook.result.current.edges.filter((e) => e.source === 'r1').map((e) => e.sourceHandle)).toEqual(['route:0', 'other']);
  });

  it('drops every arrow of a handover, which ends the flow', () => {
    const hook = renderHook(() => useFlowGraph('WHATSAPP'));
    act(() => hook.result.current.load(ROUTER));
    act(() => hook.result.current.addNode('handover'));
    const id = hook.result.current.selectedId ?? '';
    act(() => hook.result.current.connect(id, 'next', 'a'));
    act(() => hook.result.current.updateConfig(id, { hours: 2, note: '' }));
    expect(hook.result.current.edges.some((e) => e.source === id)).toBe(false);
    expect(hook.result.current.selected?.data.config).toEqual({ hours: 2, note: '' });
  });
});

describe('useFlowGraph — arrows React Flow drew without an exit name', () => {
  /** An arrow added straight from the canvas: React Flow leaves `sourceHandle` unset for a card's only exit. */
  const withBareArrow = () => {
    const hook = renderHook(() => useFlowGraph('WHATSAPP'));
    act(() => hook.result.current.load(BRANCHING));
    act(() => hook.result.current.onEdgesChange(new EdgeChangeset([{ type: 'add', item: { id: 'bare', source: 'd1', target: 'k1' } }])));
    return hook;
  };

  it('treats a bare arrow as the "next" exit when that exit is re-pointed', () => {
    const hook = withBareArrow();
    act(() => hook.result.current.connect('d1', 'next', 'c1'));
    const fromDelay = hook.result.current.edges.filter((edge) => edge.source === 'd1');
    expect(fromDelay.map((edge) => edge.target)).toEqual(['c1']);
  });

  it('treats a bare arrow as the "next" exit when that exit is disconnected', () => {
    const hook = withBareArrow();
    act(() => hook.result.current.disconnect('d1', 'next'));
    expect(hook.result.current.edges.some((edge) => edge.source === 'd1')).toBe(false);
    expect(hook.result.current.dirty).toBe(true);
  });

  it('keeps a bare arrow when the step still has a "next" exit after its settings change', () => {
    const hook = withBareArrow();
    act(() => hook.result.current.updateConfig('d1', { amount: 5, unit: 'DAYS' }));
    expect(hook.result.current.edges.map((edge) => edge.id)).toContain('bare');
    expect(hook.result.current.nodes.find((n) => n.id === 'd1')?.data.config).toEqual({ amount: 5, unit: 'DAYS' });
  });

  it('leaves every arrow alone when the step being changed is no longer on the canvas', () => {
    const hook = withBareArrow();
    const before = hook.result.current.edges;
    act(() => hook.result.current.updateConfig('gone', { labels: [] }));
    expect(hook.result.current.edges).toBe(before);
  });
});
