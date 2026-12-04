import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import SeatCanvas from '../../../src/pages/team-structure/SeatCanvas';
import { seat } from './support';

vi.mock('@duncit/app-settings', async (io) => (await import('./support')).withKeys(await io<typeof import('@duncit/app-settings')>()));

interface FlowNode {
  id: string;
  position: { x: number; y: number };
  measured?: { width: number; height: number };
  data: { dropTarget?: boolean } & Record<string, unknown>;
}
const flow = vi.hoisted(() => ({ props: {} as Record<string, any> }));

// React Flow needs real layout; this stand-in renders each seat card and keeps the
// props the canvas hands it, so the drag handlers can be driven as React Flow would.
vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: any) => <>{children}</>,
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null,
  Handle: () => null,
  Position: { Top: 'top', Bottom: 'bottom' },
  ReactFlow: (props: any) => {
    flow.props = props;
    const Seat = props.nodeTypes.seat;
    return props.nodes.map((n: any) => (
      <div key={n.id} data-testid={`node-${n.id}`}>
        <Seat data={n.data} selected={false} />
      </div>
    ));
  },
}));

// root ─┬─ a ── a1        laid out at: root (134, 0), a (0, 176), b (268, 176), a1 (0, 352)
//       └─ b               every card is 240 × 104 until React Flow measures it
const chart = [seat('root', { kind: 'HEAD' }), seat('a', { parent_id: 'root' }), seat('b', { parent_id: 'root' }), seat('a1', { parent_id: 'a' })];

const node = (id: string): FlowNode => (flow.props.nodes as FlowNode[]).find((n) => n.id === id) as FlowNode;
const dragTo = (id: string, x: number, y: number) => act(() => flow.props.onNodeDrag({}, { ...node(id), position: { x, y } }));
const dropAt = (id: string, x: number, y: number) => act(() => flow.props.onNodeDragStop({}, { ...node(id), position: { x, y } }));
const cardStyle = (id: string) => getComputedStyle(screen.getByTestId(`node-${id}`).firstElementChild as Element).backgroundColor;

function mount(onReparent?: (childId: string, parentId: string) => void) {
  render(<SeatCanvas nodes={chart} currency="INR" selectedId={null} onSelect={vi.fn()} onReparent={onReparent} />);
}

describe('SeatCanvas connections', () => {
  it('offers a connection only where the seat could really move', () => {
    mount(vi.fn());
    expect(flow.props.isValidConnection({ source: 'b', target: 'a' })).toBe(true);
    expect(flow.props.isValidConnection({ source: 'root', target: 'a' })).toBe(false);
    expect(flow.props.isValidConnection({ source: 'a1', target: 'a' })).toBe(false);
    expect(flow.props.isValidConnection({ source: 'a', target: 'a' })).toBe(false);
  });
});

describe('dragging a seat', () => {
  it('follows the pointer, lights up the seat it would land under, and moves it there on release', () => {
    const onReparent = vi.fn();
    mount(onReparent);
    const idle = cardStyle('a');
    dragTo('b', 10, 180);
    expect(node('b').position).toEqual({ x: 10, y: 180 });
    expect(node('a').data.dropTarget).toBe(true);
    expect(node('root').data.dropTarget).toBeUndefined();
    expect(cardStyle('a')).not.toBe(idle);
    dropAt('b', 10, 180);
    expect(onReparent).toHaveBeenCalledWith('b', 'a');
    expect(node('b').position).toEqual({ x: 268, y: 176 });
    expect(node('a').data.dropTarget).toBeUndefined();
    expect(cardStyle('a')).toBe(idle);
  });

  it('lights nothing and moves nothing over one of the seat’s own reports or its own manager', () => {
    const onReparent = vi.fn();
    mount(onReparent);
    dragTo('a', 0, 352);
    expect(node('a1').data.dropTarget).toBeUndefined();
    dropAt('a', 0, 352);
    dragTo('a1', 0, 176);
    expect(node('a').data.dropTarget).toBeUndefined();
    dropAt('a1', 0, 176);
    expect(onReparent).not.toHaveBeenCalled();
  });

  it('springs back to its slot when dropped on empty canvas', () => {
    const onReparent = vi.fn();
    mount(onReparent);
    dropAt('b', 2000, 2000);
    expect(onReparent).not.toHaveBeenCalled();
    expect(node('b').position).toEqual({ x: 268, y: 176 });
  });

  it('keeps each card’s measured size and uses it to tell what is under the dragged seat', () => {
    const onReparent = vi.fn();
    mount(onReparent);
    const changes = [
      { type: 'dimensions', id: 'a', dimensions: { width: 100, height: 50 } },
      { type: 'dimensions', id: 'b' },
      { type: 'select', id: 'root', selected: true },
    ];
    act(() => flow.props.onNodesChange({ toArray: () => changes }));
    expect(node('a').measured).toEqual({ width: 100, height: 50 });
    expect(node('b').measured).toBeUndefined();
    // b's centre (130, 232) is inside a's 240 × 104 slot but outside its measured 100 × 50 card.
    dropAt('b', 10, 180);
    expect(onReparent).not.toHaveBeenCalled();
    dropAt('b', -60, 160);
    expect(onReparent).toHaveBeenCalledWith('b', 'a');
  });

  it('ignores a change list with no new sizes', () => {
    mount(vi.fn());
    const before = flow.props.nodes;
    act(() => flow.props.onNodesChange({ toArray: () => [{ type: 'select', id: 'a', selected: true }] }));
    expect(flow.props.nodes).toBe(before);
  });

  it('does nothing on release on a read-only chart', () => {
    mount();
    dragTo('b', 10, 180);
    expect(node('a').data.dropTarget).toBe(true);
    dropAt('b', 10, 180);
    expect(node('a').data.dropTarget).toBeUndefined();
    expect(node('b').position).toEqual({ x: 268, y: 176 });
  });
});
