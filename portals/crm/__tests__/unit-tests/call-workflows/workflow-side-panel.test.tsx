import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { NodeChangeset } from '@xyflow/react';
import type { WorkflowCanvasNode } from '@/pages/call-workflows/builder/graph-io';
import { drawing, edgeEl, mountWorkspace, nodeCard, nodePanel } from './workspaceHarness';

// The canvas is faked; the change sets React Flow hands the page stay real.
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return { ...(await import('../helpers/fakeReactFlow')), NodeChangeset: actual.NodeChangeset };
});

const edgeIds = (workflow: () => { edges: { id: string }[] }) => workflow().edges.map((edge) => edge.id);

describe('Dynamic Content builder — side panel', () => {
  it('edits a step and shows the change on the canvas', async () => {
    mountWorkspace();
    fireEvent.click(await screen.findByTestId('workflow-node-ask_1'));
    fireEvent.change(within(nodePanel()).getByLabelText(/Question/), { target: { value: 'Free on Sunday?' } });
    await waitFor(() => expect(nodeCard('ask_1')).toHaveTextContent('Free on Sunday?'));
  });

  it('lists the arrows out of a step, opens one, and deletes one', async () => {
    const { workflow } = mountWorkspace();
    fireEvent.click(await screen.findByTestId('workflow-node-ask_1'));
    expect(within(nodePanel()).getByText('They say yes')).toBeInTheDocument();
    fireEvent.click(within(nodePanel()).getByRole('button', { name: 'Edit arrow to Goodbye' }));
    expect(screen.getByTestId('workflow-edge-panel')).toBeInTheDocument();

    fireEvent.click(nodeCard('ask_1'));
    fireEvent.click(within(nodePanel()).getByRole('button', { name: 'Delete arrow · Goodbye' }));
    await waitFor(() => expect(edgeIds(workflow)).toEqual(['e_1']));
  });

  it('connects a step from the keyboard, offering neither the start nor a step already linked', async () => {
    const { workflow } = mountWorkspace();
    fireEvent.click(await screen.findByTestId('workflow-node-ask_1'));
    expect(within(nodePanel()).getByRole('button', { name: 'Add arrow' })).toBeDisabled();
    fireEvent.mouseDown(within(nodePanel()).getByRole('combobox', { name: 'Connect to' }));
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Read data (data_1)']);
    fireEvent.click(options[0]);
    fireEvent.click(within(nodePanel()).getByRole('button', { name: 'Add arrow' }));
    await waitFor(() => expect(workflow().edges.map((edge) => [edge.source, edge.target])).toContainEqual(['ask_1', 'data_1']));
    // Every other step is now linked: nothing is left to connect to.
    expect(within(nodePanel()).queryByRole('combobox', { name: 'Connect to' })).toBeNull();
  });

  it('says a step has no arrows yet, and offers none on an end step', async () => {
    mountWorkspace();
    fireEvent.click(await screen.findByTestId('workflow-node-data_1'));
    expect(within(nodePanel()).getByText('No arrows out yet.')).toBeInTheDocument();
    fireEvent.click(nodeCard('end_1'));
    expect(within(nodePanel()).queryByText('Arrows out')).toBeNull();
  });

  it('names an arrow to a missing step by its id', async () => {
    mountWorkspace({ ...drawing, edges: [...drawing.edges, { id: 'e_9', source: 'data_1', target: 'ghost', data: {} }] });
    fireEvent.click(await screen.findByTestId('workflow-node-data_1'));
    expect(within(nodePanel()).getByRole('button', { name: 'Edit arrow to ghost' })).toBeInTheDocument();
    fireEvent.click(edgeEl('e_9'));
    expect(screen.getByRole('heading', { name: 'Arrow Read data (data_1) → ghost' })).toBeInTheDocument();
  });

  it('deletes a step but keeps the start step', async () => {
    mountWorkspace();
    fireEvent.click(await screen.findByTestId('workflow-node-start'));
    expect(within(nodePanel()).getByText(/cannot be deleted/)).toBeInTheDocument();
    expect(within(nodePanel()).queryByRole('button', { name: 'Delete step' })).toBeNull();
    fireEvent.click(nodeCard('data_1'));
    fireEvent.click(within(nodePanel()).getByRole('button', { name: 'Delete step' }));
    await waitFor(() => expect(screen.queryByTestId('workflow-node-data_1')).toBeNull());
  });

  it('edits and deletes an arrow from its panel', async () => {
    const { workflow } = mountWorkspace();
    await screen.findByTestId('workflow-node-ask_1');
    fireEvent.click(edgeEl('e_2'));
    const edgePanel = screen.getByTestId('workflow-edge-panel');
    fireEvent.change(within(edgePanel).getByLabelText(/^Condition/), { target: { value: 'They say no' } });
    await waitFor(() => expect(edgeEl('e_2')).toHaveAttribute('aria-label', 'They say no'));
    fireEvent.click(within(edgePanel).getByRole('button', { name: 'Delete arrow' }));
    await waitFor(() => expect(edgeIds(workflow)).toEqual(['e_1']));
  });

  it('raises the selected step above the rest, whether or not it has problems', async () => {
    const { workflow } = mountWorkspace();
    await screen.findByTestId('workflow-node-ask_1');
    act(() => void workflow().applyIssues([{ field: 'graph.nodes.1', message: 'Unreachable' }]));
    expect(within(nodeCard('ask_1')).getByRole('alert')).toHaveTextContent('Unreachable');
    expect(nodeCard('ask_1')).toHaveClass('MuiPaper-elevation1');
    act(() => workflow().onNodesChange(new NodeChangeset<WorkflowCanvasNode>([{ id: 'ask_1', type: 'select', selected: true }])));
    expect(nodeCard('ask_1')).toHaveClass('MuiPaper-elevation6');
    expect(nodeCard('data_1')).toHaveClass('MuiPaper-elevation1');
  });

  it('marks the steps and arrows with problems, in words and colour, and in the panel', async () => {
    const { workflow } = mountWorkspace();
    await screen.findByTestId('workflow-node-ask_1');
    const cleanStroke = edgeEl('e_2').dataset.stroke;
    act(() => {
      workflow().applyIssues([
        { field: 'graph.nodes.1.data.text', message: 'An ask step needs its question' },
        { field: 'graph.nodes.2', message: 'Step "data_1" cannot be reached from the start' },
        { field: 'graph.edges.1.data.condition', message: 'Say when to take this one' },
        { field: 'graph.edges.0', message: 'Two arrows' },
      ]);
    });
    expect(within(nodeCard('ask_1')).getByRole('alert')).toHaveTextContent('An ask step needs its question');
    expect(edgeEl('e_2')).toHaveAttribute('aria-label', 'They say yes · Say when to take this one');
    expect(edgeEl('e_2').dataset.stroke).not.toBe(cleanStroke);

    fireEvent.click(nodeCard('data_1'));
    expect(within(nodePanel()).getByRole('alert')).toHaveTextContent('cannot be reached');
    fireEvent.click(nodeCard('ask_1'));
    // A field's problem shows on the field, not as a whole-step alert.
    expect(within(nodePanel()).getByText('An ask step needs its question')).toBeInTheDocument();
    expect(nodePanel().querySelectorAll('.MuiAlert-root')).toHaveLength(0);

    fireEvent.click(edgeEl('e_1'));
    expect(within(screen.getByTestId('workflow-edge-panel')).getByRole('alert')).toHaveTextContent('Two arrows');
    fireEvent.click(edgeEl('e_2'));
    expect(await within(screen.getByTestId('workflow-edge-panel')).findByText('Say when to take this one')).toBeInTheDocument();
  });
});
