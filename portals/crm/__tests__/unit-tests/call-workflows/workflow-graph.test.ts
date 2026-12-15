import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import type { CallWorkflowGraphDraft } from '@duncit/forms/schemas';
import { conditionOf, edgeIssuesOf, issueFor, nextPosition, sortIssues, toCanvas, toDraft, type WorkflowCanvasEdge, type WorkflowCanvasNode } from '@/pages/call-workflows/builder/graph-io';
import { useWorkflowGraph } from '@/pages/call-workflows/builder/useWorkflowGraph';

const drawing: CallWorkflowGraphDraft = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 10, y: 0 }, data: {} },
    { id: 'ask_1', type: 'ask', position: { x: 10, y: 140 }, data: { text: 'Free on Saturday?' } },
    { id: 'end_1', type: 'end', position: { x: 10, y: 280 }, data: {} },
  ],
  edges: [
    { id: 'e_1', source: 'start', target: 'ask_1', data: {} },
    { id: 'e_2', source: 'ask_1', target: 'end_1', data: { condition: 'They say yes' } },
  ],
};

describe('graph-io', () => {
  it('turns a saved drawing into canvas nodes and edges and back unchanged', () => {
    const canvas = toCanvas(drawing);
    expect(canvas.nodes[0]).toMatchObject({ id: 'start', deletable: false, data: { type: 'start', settings: {}, issues: [] } });
    expect(canvas.nodes[1]).toMatchObject({ id: 'ask_1', deletable: true, data: { settings: { text: 'Free on Saturday?' } } });
    expect(canvas.edges.map(conditionOf)).toEqual(['', 'They say yes']);
    expect(toDraft(canvas.nodes, canvas.edges)).toEqual({
      nodes: drawing.nodes,
      edges: [
        { id: 'e_1', source: 'start', target: 'ask_1', data: { condition: '' } },
        { id: 'e_2', source: 'ask_1', target: 'end_1', data: { condition: 'They say yes' } },
      ],
    });
  });

  it('reads an arrow without data as having no condition and no issues', () => {
    const bare: WorkflowCanvasEdge = { id: 'e', source: 'a', target: 'b' };
    expect(conditionOf(bare)).toBe('');
    expect(edgeIssuesOf(bare)).toEqual([]);
    expect(toCanvas({ nodes: [], edges: [{ id: 'e', source: 'a', target: 'b' }] }).edges[0].data).toEqual({ condition: '', issues: [] });
  });

  it('hangs each issue on the step, arrow, field or drawing its path names', () => {
    const sorted = sortIssues(
      [
        { field: 'graph.nodes.1.data.text', message: 'Needs a question' },
        { field: 'graph.nodes.1', message: 'Unreachable' },
        { field: 'graph.edges.1.data.condition', message: 'Say when' },
        { field: 'graph.edges.9', message: 'Gone arrow' },
        { field: 'graph.nodes', message: 'One start' },
        { field: 'name', message: 'Name taken' },
      ],
      drawing,
    );
    expect(sorted.nodes.get('ask_1')).toEqual([
      { field: 'text', message: 'Needs a question' },
      { field: null, message: 'Unreachable' },
    ]);
    expect(sorted.edges.get('e_2')).toEqual([{ field: 'condition', message: 'Say when' }]);
    expect(sorted.fields).toEqual({ name: 'Name taken' });
    expect(sorted.graph).toEqual(['Gone arrow', 'One start']);
  });

  it('places a keyboard-added step under the lowest one, or at the origin on an empty canvas', () => {
    expect(nextPosition([])).toEqual({ x: 0, y: 0 });
    expect(nextPosition(toCanvas(drawing).nodes)).toEqual({ x: 10, y: 420 });
  });

  it('finds the message for one setting', () => {
    const issues = [{ field: 'condition', message: 'Say when' }];
    expect(issueFor(issues, 'condition')).toBe('Say when');
    expect(issueFor(issues, 'text')).toBeUndefined();
  });
});

const setup = () => {
  const hook = renderHook(() => useWorkflowGraph());
  act(() => hook.result.current.load(drawing));
  return hook;
};

const ids = (items: readonly (WorkflowCanvasNode | WorkflowCanvasEdge)[]) => items.map((item) => item.id);

describe('useWorkflowGraph', () => {
  it('loads a drawing with nothing selected', () => {
    const { result } = setup();
    expect(ids(result.current.nodes)).toEqual(['start', 'ask_1', 'end_1']);
    expect(result.current.selectedNode).toBeUndefined();
    expect(result.current.selectedEdge).toBeUndefined();
  });

  it('adds a step under the lowest one, or where it was dropped, and selects it', () => {
    const { result } = setup();
    act(() => result.current.addNode('say'));
    expect(result.current.selectedNode).toMatchObject({ id: 'say_1', position: { x: 10, y: 420 }, data: { type: 'say', settings: {} } });
    act(() => result.current.addNode('say', { x: 300, y: 50 }));
    expect(result.current.selectedNode).toMatchObject({ id: 'say_2', position: { x: 300, y: 50 } });
  });

  it('connects two steps once, never a step to itself', () => {
    const { result } = setup();
    act(() => result.current.connect('start', 'end_1'));
    act(() => result.current.connect('start', 'end_1'));
    act(() => result.current.onConnect({ source: 'ask_1', target: 'ask_1', sourceHandle: null, targetHandle: null }));
    expect(ids(result.current.edges)).toEqual(['e_1', 'e_2', 'e_3']);
    expect(result.current.edges[2]).toMatchObject({ source: 'start', target: 'end_1', data: { condition: '', issues: [] } });
  });

  it('edits a step or an arrow and clears the problems hung on it', () => {
    const { result } = setup();
    act(() => {
      result.current.applyIssues([
        { field: 'graph.nodes.1.data.text', message: 'Bad' },
        { field: 'graph.edges.1.data.condition', message: 'Bad arrow' },
      ]);
    });
    expect(result.current.nodes[1].data.issues).toHaveLength(1);
    act(() => result.current.updateNode('ask_1', { text: 'Free on Sunday?' }));
    act(() => result.current.updateEdge('e_2', 'They say no'));
    expect(result.current.nodes[1].data).toMatchObject({ settings: { text: 'Free on Sunday?' }, issues: [] });
    expect(result.current.nodes[0].data.settings).toEqual({});
    expect(result.current.edges[1].data).toEqual({ condition: 'They say no', issues: [] });
    expect(result.current.edges[0].data).toEqual({ condition: '', issues: [] });
  });

  it('returns the workflow-field and drawing problems after hanging the rest', () => {
    const { result } = setup();
    let left: ReturnType<typeof result.current.applyIssues> | undefined;
    act(() => {
      left = result.current.applyIssues([
        { field: 'name', message: 'Name taken' },
        { field: 'graph.nodes', message: 'One start' },
      ]);
    });
    expect(left).toEqual({ fields: { name: 'Name taken' }, graph: ['One start'] });
  });

  it('removes a step with its arrows, but never the start step', () => {
    const { result } = setup();
    act(() => result.current.select({ kind: 'node', id: 'ask_1' }));
    act(() => result.current.removeNode('ask_1'));
    expect(ids(result.current.nodes)).toEqual(['start', 'end_1']);
    expect(result.current.edges).toEqual([]);
    expect(result.current.selectedNode).toBeUndefined();
    act(() => result.current.removeNode('start'));
    expect(ids(result.current.nodes)).toEqual(['start', 'end_1']);
  });

  it('removes an arrow and drops the selection', () => {
    const { result } = setup();
    act(() => result.current.select({ kind: 'edge', id: 'e_1' }));
    expect(result.current.selectedEdge?.id).toBe('e_1');
    act(() => result.current.removeEdge('e_1'));
    expect(ids(result.current.edges)).toEqual(['e_2']);
    expect(result.current.selectedEdge).toBeUndefined();
  });

  it('applies canvas changes and forgets a selection the canvas deleted', () => {
    const { result } = setup();
    act(() => result.current.select({ kind: 'node', id: 'end_1' }));
    act(() => result.current.onNodesChange(new NodeChangeset<WorkflowCanvasNode>([{ id: 'ask_1', type: 'position', position: { x: 99, y: 99 } }])));
    expect(result.current.nodes[1].position).toEqual({ x: 99, y: 99 });
    expect(result.current.selectedNode?.id).toBe('end_1');
    act(() => result.current.onNodesChange(new NodeChangeset<WorkflowCanvasNode>([{ id: 'ask_1', type: 'remove' }])));
    expect(result.current.selectedNode?.id).toBe('end_1');
    act(() => result.current.onNodesChange(new NodeChangeset<WorkflowCanvasNode>([{ id: 'end_1', type: 'remove' }])));
    expect(result.current.selectedNode).toBeUndefined();

    act(() => result.current.select({ kind: 'edge', id: 'e_2' }));
    act(() => result.current.onEdgesChange(new EdgeChangeset<WorkflowCanvasEdge>([{ id: 'e_2', type: 'select', selected: true }])));
    act(() => result.current.onEdgesChange(new EdgeChangeset<WorkflowCanvasEdge>([{ id: 'e_1', type: 'remove' }])));
    expect(result.current.selectedEdge?.id).toBe('e_2');
    act(() => result.current.onEdgesChange(new EdgeChangeset<WorkflowCanvasEdge>([{ id: 'e_2', type: 'remove' }])));
    expect(result.current.edges).toEqual([]);
    expect(result.current.selectedEdge).toBeUndefined();
  });

  it('keeps a step selection when an arrow is deleted, and an arrow selection when a step is', () => {
    const { result } = setup();
    act(() => result.current.select({ kind: 'node', id: 'ask_1' }));
    act(() => result.current.onEdgesChange(new EdgeChangeset<WorkflowCanvasEdge>([{ id: 'e_1', type: 'remove' }])));
    expect(result.current.selectedNode?.id).toBe('ask_1');
    act(() => result.current.select({ kind: 'edge', id: 'e_2' }));
    act(() => result.current.onNodesChange(new NodeChangeset<WorkflowCanvasNode>([{ id: 'start', type: 'remove' }])));
    expect(result.current.selectedEdge?.id).toBe('e_2');
  });

  it('gives the drawing back as the saved shape', () => {
    const { result } = setup();
    expect(result.current.draft().nodes).toEqual(drawing.nodes);
  });
});
