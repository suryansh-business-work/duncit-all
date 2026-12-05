import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { AUTOMATION_RUNS, SAVE_FLOW, SET_FLOW_STATUS } from '../src/queries';
import { answerQuery, mutationOf, resetApollo } from './hooks-mock';
import { en, flow } from './automation-fixtures';
import { load, mount, nameField } from './builder-harness';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('Automation builder — editing and saving', () => {
  it('marks unsaved work, saves the graph as drawn and clears the mark', async () => {
    load();
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-palette-send_whatsapp'));
    expect(await screen.findByText(en('ai.automation.builder.unsaved'))).toBeInTheDocument();
    expect(screen.getByTestId('automation-node-send_whatsapp')).toBeInTheDocument();
    // A dirty flow cannot be activated or run until it is saved.
    expect(screen.getByTestId('automation-toggle-active')).toBeDisabled();
    expect(screen.getByTestId('automation-run-now')).toBeDisabled();

    fireEvent.change(nameField(), { target: { value: 'Renamed' } });
    mutationOf(SAVE_FLOW).mockResolvedValue({ data: { saveAutomationFlow: flow({ name: 'Renamed' }) } });
    fireEvent.click(screen.getByTestId('automation-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.builder.saved')));
    const input = mutationOf(SAVE_FLOW).mock.calls[0][0]?.variables?.input as { id: string; name: string; nodes: { kind: string }[]; edges: unknown[] };
    expect(input).toMatchObject({ id: 'F1', name: 'Renamed', channel: 'WHATSAPP' });
    expect(input.nodes.map((n) => n.kind)).toEqual(['trigger', 'delay', 'send_whatsapp']);
    expect(input.edges).toHaveLength(1);
    await waitFor(() => expect(screen.queryByText(en('ai.automation.builder.unsaved'))).not.toBeInTheDocument());
  });

  it('refuses to save a blank name', async () => {
    load();
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.change(nameField(), { target: { value: '   ' } });
    expect(screen.getByTestId('automation-save')).toBeDisabled();
    expect(screen.getByText(en('ai.automation.builder.nameRequired'))).toBeInTheDocument();
  });

  it('reports a failed save and keeps the work', async () => {
    load();
    mutationOf(SAVE_FLOW).mockRejectedValue(new Error('Server busy'));
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-palette-delay'));
    fireEvent.click(screen.getByTestId('automation-save'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Server busy'));
    expect(screen.getByText(en('ai.automation.builder.unsaved'))).toBeInTheDocument();
  });

  it('asks the browser to confirm leaving with unsaved work', async () => {
    load();
    mount();
    await screen.findByTestId('automation-builder');
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    fireEvent.click(screen.getByTestId('automation-palette-delay'));
    const dirty = new Event('beforeunload', { cancelable: true });
    await waitFor(() => {
      window.dispatchEvent(dirty);
      expect(dirty.defaultPrevented).toBe(true);
    });
  });
});

describe('Automation builder — activation, panels and canvas', () => {
  it('activates a clean flow and shows the new state', async () => {
    load();
    mutationOf(SET_FLOW_STATUS).mockResolvedValue({ data: { setAutomationFlowStatus: flow({ status: 'ACTIVE' }) } });
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-toggle-active'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.builder.activated')));
    expect(mutationOf(SET_FLOW_STATUS)).toHaveBeenCalledWith({ variables: { id: 'F1', status: 'ACTIVE' } });
    await waitFor(() => expect(screen.getByTestId('automation-toggle-active')).toHaveTextContent(en('ai.automation.builder.pause')));
  });

  it('paints the issues when activation is refused', async () => {
    load();
    mutationOf(SET_FLOW_STATUS).mockRejectedValue({
      message: 'Fix the flow first',
      errors: [{ message: 'Fix the flow first', extensions: { issues: [{ node_id: 'n1', message: 'No amount' }] } }],
    });
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-toggle-active'));
    await waitFor(() => expect(screen.getByTestId('automation-issues')).toHaveTextContent(en('ai.automation.builder.issues', { count: 1 })));
    expect(notifyError).toHaveBeenCalledWith('Fix the flow first');
    // React Flow repaints the node a tick after the toolbar count updates.
    expect(await within(screen.getByTestId('automation-node-delay')).findByLabelText('No amount')).toBeInTheDocument();
  });

  it('switches the side panel between inspector, test chat and runs', async () => {
    load();
    answerQuery(AUTOMATION_RUNS, { data: { automationRuns: [] } });
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-test-toggle'));
    expect(await screen.findByTestId('automation-test-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('automation-test-close'));
    expect(screen.queryByTestId('automation-test-panel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('automation-runs-toggle'));
    expect(await screen.findByTestId('automation-runs-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('automation-runs-toggle'));
    expect(screen.queryByTestId('automation-runs-panel')).not.toBeInTheDocument();
  });

  it('opens the run-now dialog and lands on the runs panel when a run starts', async () => {
    load();
    answerQuery(AUTOMATION_RUNS, { data: { automationRuns: [] } });
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-run-now'));
    fireEvent.change(await screen.findByTestId('automation-contact-name'), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByTestId('automation-contact-phone'), { target: { value: '+919999900000' } });
    await waitFor(() => expect(screen.getByTestId('automation-contact-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('automation-contact-submit'));
    expect(await screen.findByTestId('automation-runs-panel')).toBeInTheDocument();
  });

  it('selects a step on click and shows its settings, then drops it on pane click', async () => {
    load();
    mount();
    fireEvent.click(await screen.findByTestId('automation-node-delay'));
    expect(await screen.findByTestId('automation-inspector')).toBeInTheDocument();
    expect(screen.getByLabelText(en('ai.automation.inspector.delay.amount'))).toHaveValue(2);
    fireEvent.click(screen.getByTestId('automation-inspector-delete'));
    await waitFor(() => expect(screen.queryByTestId('automation-node-delay')).not.toBeInTheDocument());
    expect(screen.getByText(en('ai.automation.builder.unsaved'))).toBeInTheDocument();
  });

  it('drives the zoom and full-screen controls from the keyboard-reachable buttons', async () => {
    load();
    mount();
    await screen.findByTestId('automation-canvas');
    fireEvent.click(screen.getByTestId('automation-canvas-in'));
    fireEvent.click(screen.getByTestId('automation-canvas-out'));
    fireEvent.click(screen.getByTestId('automation-canvas-fit'));
    fireEvent.click(screen.getByTestId('automation-canvas-full'));
    expect(screen.getByTestId('automation-canvas-full')).toHaveAccessibleName(en('ai.automation.builder.exitFullScreen'));
    fireEvent.click(screen.getByTestId('automation-canvas-full'));
    expect(screen.getByTestId('automation-canvas-full')).toHaveAccessibleName(en('ai.automation.builder.fullScreen'));
  });
});
