import { newCallWorkflowGraph, type CallWorkflowGraphDraft } from '@duncit/forms/schemas';

import {
  STEP_SPACING,
  addStep,
  branchTargets,
  branchesOf,
  connect,
  groupIssues,
  removeBranch,
  removeStep,
  updateBranch,
  updateStep,
} from '../graphOps';

/** The phone's edits to a call workflow's drawing: steps and branches without a canvas. */

/** start → ask_1 → say_1, and ask_1 → end_1. */
const drawing = (): CallWorkflowGraphDraft => {
  let graph = newCallWorkflowGraph();
  graph = addStep(graph, 'ask', 'start').graph;
  graph = addStep(graph, 'say', 'ask_1').graph;
  return addStep(graph, 'end', 'ask_1').graph;
};

describe('addStep', () => {
  it('puts a new step under the others with a fresh id, connected from the step it follows', () => {
    const { graph, id } = addStep(newCallWorkflowGraph(), 'say', 'start');
    expect(id).toBe('say_1');
    expect(graph.nodes[1]).toEqual({
      id: 'say_1',
      type: 'say',
      position: { x: 0, y: STEP_SPACING },
      data: {},
    });
    expect(graph.edges).toEqual([{ id: 'edge_1', source: 'start', target: 'say_1', data: {} }]);
    const next = addStep(graph, 'say', 'say_1');
    expect(next.id).toBe('say_2');
    expect(next.graph.nodes[2]?.position).toEqual({ x: 0, y: 2 * STEP_SPACING });
    expect(next.graph.edges.map((edge) => edge.id)).toEqual(['edge_1', 'edge_2']);
  });
});

describe('connect and branches', () => {
  it('adds a branch with its condition trimmed, or none when blank', () => {
    const graph = connect(drawing(), 'say_1', 'end_1', '  if they agree ');
    expect(graph.edges.at(-1)).toEqual({
      id: 'edge_4',
      source: 'say_1',
      target: 'end_1',
      data: { condition: 'if they agree' },
    });
    expect(connect(drawing(), 'say_1', 'end_1', '   ').edges.at(-1)?.data).toEqual({});
  });

  it('changes where a branch leads and its condition, and removes one', () => {
    const changed = updateBranch(drawing(), 'edge_3', 'say_1', ' no ');
    expect(changed.edges[2]).toEqual({
      id: 'edge_3',
      source: 'ask_1',
      target: 'say_1',
      data: { condition: 'no' },
    });
    expect(updateBranch(drawing(), 'edge_3', 'end_1', '').edges[2]?.data).toEqual({});
    expect(changed.edges[0]).toEqual(drawing().edges[0]);
    expect(removeBranch(drawing(), 'edge_2').edges.map((edge) => edge.id)).toEqual([
      'edge_1',
      'edge_3',
    ]);
  });

  it('lists a step’s branches and the steps a branch may still lead to', () => {
    const graph = drawing();
    expect(branchesOf(graph, 'ask_1').map((edge) => edge.target)).toEqual(['say_1', 'end_1']);
    // Not itself, not the start, not a step it already leads to.
    expect(branchTargets(graph, 'ask_1').map((step) => step.id)).toEqual([]);
    expect(branchTargets(graph, 'say_1').map((step) => step.id)).toEqual(['ask_1', 'end_1']);
    // A branch being edited may keep its own target.
    expect(branchTargets(graph, 'ask_1', graph.edges[1]).map((step) => step.id)).toEqual(['say_1']);
  });
});

describe('updateStep and removeStep', () => {
  it('replaces one step’s settings and leaves the others', () => {
    const graph = updateStep(drawing(), 'say_1', { text: 'Hello' });
    expect(graph.nodes.find((step) => step.id === 'say_1')?.data).toEqual({ text: 'Hello' });
    expect(graph.nodes.find((step) => step.id === 'ask_1')?.data).toEqual({});
  });

  it('removes a step with every branch into or out of it', () => {
    const graph = removeStep(drawing(), 'ask_1');
    expect(graph.nodes.map((step) => step.id)).toEqual(['start', 'say_1', 'end_1']);
    expect(graph.edges).toEqual([]);
  });
});

describe('groupIssues', () => {
  it('puts each issue on the step or branch its path names, the drawing’s own on top, and skips the workflow’s fields', () => {
    const graph = drawing();
    const grouped = groupIssues(
      [
        { field: 'name', message: 'Give the workflow a name' },
        { field: 'graph.nodes.2.data.text', message: 'A say step needs the line' },
        { field: 'graph.nodes.2', message: 'Unreachable' },
        { field: 'graph.edges.1.data.condition', message: 'Say when' },
        { field: 'graph.nodes', message: 'One start' },
        { field: 'graph.edges.9.target', message: 'No such arrow' },
      ],
      graph,
    );
    expect(grouped).toEqual({
      general: ['One start', 'No such arrow'],
      steps: { say_1: ['A say step needs the line', 'Unreachable'] },
      branches: { edge_2: ['Say when'] },
    });
  });
});
