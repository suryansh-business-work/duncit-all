import { describe, expect, it, vi } from 'vitest';
import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { DRAG_TYPE } from '@/pages/call-workflows/builder/NodePalette';
import { nodeSummary } from '@/pages/call-workflows/builder/WorkflowNode';
import { englishT } from '../helpers/englishT';
import { edgeEl, mountWorkspace, nodeCard, nodePanel } from './workspaceHarness';

vi.mock('@xyflow/react', () => import('../helpers/fakeReactFlow'));

describe('Dynamic Content builder — canvas and palette', () => {
  it('draws each step with its type and summary, and each arrow with its condition', async () => {
    mountWorkspace();
    expect(await screen.findByTestId('workflow-node-ask_1')).toHaveTextContent('AskFree on Saturday?');
    expect(nodeCard('data_1')).toHaveTextContent('Read dataLead stage');
    expect(nodeCard('end_1')).toHaveTextContent('EndGoodbye');
    expect(screen.getByRole('application', { name: 'Workflow canvas' })).toBeInTheDocument();
    expect(edgeEl('e_2')).toHaveAttribute('aria-label', 'They say yes');
    expect(edgeEl('e_1')).not.toHaveAttribute('aria-label');
    // No arrow into the start step, none out of an end step.
    expect(within(nodeCard('start')).queryByLabelText('Connect to')).toBeNull();
    expect(nodeCard('end_1').querySelector('[data-handle="source"]')).toBeNull();
    expect(nodeCard('ask_1').querySelector('[data-handle="source"]')).not.toBeNull();
  });

  it('summarises a step by label, text, source, action, or nothing', () => {
    const t = englishT();
    expect(nodeSummary({ label: 'L', text: 'T' }, t)).toBe('L');
    expect(nodeSummary({ action: 'add_note' }, t)).toBe('Add a note');
    expect(nodeSummary({}, t)).toBe('');
  });

  it('adds a step from the palette button and opens it in the side panel', async () => {
    mountWorkspace();
    expect(screen.getByText(/Select a step or an arrow/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Start step' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add Say step' }));
    expect(await screen.findByTestId('workflow-node-say_1')).toBeInTheDocument();
    expect(within(nodePanel()).getByRole('heading', { name: 'Say step · say_1' })).toBeInTheDocument();
  });

  it('adds a dropped step where it lands, ignoring the start step and anything else', async () => {
    const { workflow } = mountWorkspace();
    const canvas = await screen.findByTestId('fake-flow');
    const drop = (type: string) => {
      const dataTransfer = { getData: (kind: string) => (kind === DRAG_TYPE ? type : ''), dropEffect: '' };
      fireEvent.dragOver(canvas, { dataTransfer });
      expect(dataTransfer.dropEffect).toBe('move');
      // jsdom has no DragEvent, so the pointer position is set on the event by hand.
      const event = createEvent.drop(canvas, { dataTransfer });
      Object.defineProperties(event, { clientX: { value: 120 }, clientY: { value: 60 } });
      fireEvent(canvas, event);
    };
    drop('start');
    drop('not-a-step');
    expect(workflow().nodes).toHaveLength(4);
    drop('condition');
    await waitFor(() => expect(workflow().nodes).toHaveLength(5));
    expect(workflow().nodes[4]).toMatchObject({ id: 'condition_1', position: { x: 120, y: 60 } });
  });

  it('marks the palette item as draggable with its step type', () => {
    mountWorkspace();
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(screen.getByRole('button', { name: 'Add Action step' }), { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(DRAG_TYPE, 'action');
    expect(dataTransfer.effectAllowed).toBe('move');
  });

  it('selects a step or an arrow with Enter or a click, and clears it on the pane', async () => {
    mountWorkspace();
    const step = (await screen.findByTestId('workflow-node-ask_1')).closest<HTMLElement>('.react-flow__node');
    if (!step) throw new Error('No step wrapper');
    fireEvent.keyDown(step, { key: 'Tab' });
    expect(screen.queryByTestId('workflow-node-panel')).toBeNull();
    fireEvent.keyDown(step, { key: 'Enter' });
    expect(within(nodePanel()).getByRole('heading', { name: 'Ask step · ask_1' })).toBeInTheDocument();

    fireEvent.keyDown(edgeEl('e_2'), { key: 'Enter' });
    expect(screen.getByRole('heading', { name: 'Arrow Ask (ask_1) → Goodbye' })).toBeInTheDocument();
    // Enter anywhere else on the canvas keeps the selection.
    fireEvent.keyDown(screen.getByTestId('fake-flow'), { key: 'Enter' });
    expect(screen.getByTestId('workflow-edge-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'pane' }));
    expect(screen.getByText(/Select a step or an arrow/)).toBeInTheDocument();
    fireEvent.click(step);
    expect(nodePanel()).toBeInTheDocument();
    fireEvent.click(edgeEl('e_1'));
    expect(screen.getByRole('heading', { name: 'Arrow Start (start) → Ask (ask_1)' })).toBeInTheDocument();
  });
});
