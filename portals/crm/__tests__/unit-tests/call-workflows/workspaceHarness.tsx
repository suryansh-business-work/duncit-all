import { useEffect } from 'react';
import { render, screen } from '@testing-library/react';
import type { CallWorkflowGraphDraft } from '@duncit/forms/schemas';
import { useWorkflowGraph, type WorkflowGraph } from '@/pages/call-workflows/builder/useWorkflowGraph';
import BuilderWorkspace from '@/pages/call-workflows/builder/BuilderWorkspace';

/** start → ask (→ end on "They say yes"), and a data step nothing reaches yet. */
export const drawing: CallWorkflowGraphDraft = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: {} },
    { id: 'ask_1', type: 'ask', position: { x: 0, y: 140 }, data: { text: 'Free on Saturday?' } },
    { id: 'data_1', type: 'data', position: { x: 0, y: 280 }, data: { source: 'lead_stage' } },
    { id: 'end_1', type: 'end', position: { x: 0, y: 420 }, data: { label: 'Goodbye' } },
  ],
  edges: [
    { id: 'e_1', source: 'start', target: 'ask_1', data: {} },
    { id: 'e_2', source: 'ask_1', target: 'end_1', data: { condition: 'They say yes' } },
  ],
};

/**
 * The builder's palette, canvas and side panel around the real drawing hook,
 * loaded with `graph`. `workflow()` is the hook as last rendered, for
 * asserting on the drawing and for handing it canvas changes or problems.
 * Use with the fake canvas: `vi.mock('@xyflow/react', …fakeReactFlow)`.
 */
export function mountWorkspace(graph: CallWorkflowGraphDraft = drawing) {
  let current: WorkflowGraph | undefined;
  function Harness() {
    const workflow = useWorkflowGraph();
    current = workflow;
    const { load } = workflow;
    useEffect(() => load(graph), [load]);
    return <BuilderWorkspace graph={workflow} />;
  }
  render(<Harness />);
  return {
    workflow: (): WorkflowGraph => {
      if (!current) throw new Error('The workspace has not rendered');
      return current;
    },
  };
}

export const nodeCard = (id: string) => screen.getByTestId(`workflow-node-${id}`);
export const nodePanel = () => screen.getByTestId('workflow-node-panel');
export function edgeEl(id: string): HTMLElement {
  const edge = document.querySelector<HTMLElement>(`.react-flow__edge[data-id="${id}"]`);
  if (!edge) throw new Error(`No arrow ${id} on the canvas`);
  return edge;
}
