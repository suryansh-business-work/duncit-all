import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { AUTOMATION_FLOW, AUTOMATION_OPTIONS, SAVE_FLOW, SET_FLOW_STATUS } from '../src/queries';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from './hooks-mock';
import { OPTIONS, en, flow } from './automation-fixtures';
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

describe('Automation builder — loading', () => {
  it('draws the saved steps and names the flow', async () => {
    load();
    mount();
    expect(await screen.findByTestId('automation-builder')).toBeInTheDocument();
    expect(nameField()).toHaveValue('Welcome flow');
    expect(await screen.findByTestId('automation-node-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('automation-node-delay')).toHaveTextContent('2');
    expect(screen.getByTestId('automation-issues')).toHaveTextContent(en('ai.automation.builder.noIssues'));
    expect(screen.getByTestId('automation-toggle-active')).toHaveTextContent(en('ai.automation.builder.activate'));
    expect(screen.queryByText(en('ai.automation.builder.unsaved'))).not.toBeInTheDocument();
  });

  it('counts the issues the server reported and marks the step', async () => {
    load({ issues: [{ node_id: 'n1', message: 'Delay is too long' }] });
    mount();
    const card = await screen.findByTestId('automation-node-delay');
    expect(within(card).getByLabelText('Delay is too long')).toBeInTheDocument();
    expect(screen.getByTestId('automation-issues')).toHaveTextContent(en('ai.automation.builder.issues', { count: 1 }));
  });

  it('says so when the flow does not exist', async () => {
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: null } });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS } });
    mount();
    expect(await screen.findByText(en('ai.automation.builder.notFound'))).toBeInTheDocument();
    // Nothing to ask options for until there is a flow.
    expect(queryOptions.get(AUTOMATION_OPTIONS)?.skip).toBe(true);
  });

  it('reports a flow that could not be read', () => {
    answerQuery(AUTOMATION_FLOW, { error: new Error('Flow read failed') });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS } });
    mount();
    expect(screen.getByText('Flow read failed')).toBeInTheDocument();
    expect(screen.queryByTestId('automation-builder')).not.toBeInTheDocument();
  });

  it('goes back to the list at the base path', async () => {
    load();
    mount();
    fireEvent.click(await screen.findByTestId('automation-back'));
    expect(await screen.findByTestId('list-route')).toBeInTheDocument();
  });

  it('lets the host decide what Back does', async () => {
    load();
    const onBack = vi.fn();
    mount({ onBack });
    fireEvent.click(await screen.findByTestId('automation-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('list-route')).not.toBeInTheDocument();
  });
});

describe('Automation builder — waiting, pausing and quiet answers', () => {
  it('waits on the flow, then on the options, before drawing anything', () => {
    answerQuery(AUTOMATION_FLOW, { loading: true });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS } });
    const first = mount();
    expect(screen.getByTestId('loader')).toHaveAttribute('role', 'status');
    expect(screen.queryByTestId('automation-builder')).not.toBeInTheDocument();
    first.unmount();

    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow() } });
    answerQuery(AUTOMATION_OPTIONS, { loading: true });
    mount();
    expect(screen.getByTestId('loader')).toHaveAttribute('role', 'status');
    expect(screen.queryByTestId('automation-builder')).not.toBeInTheDocument();
  });

  it('keeps the builder drawn while both queries refetch over data it already has', async () => {
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow() }, loading: true });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS }, loading: true });
    mount();
    expect(await screen.findByTestId('automation-builder')).toBeInTheDocument();
    expect(screen.queryByTestId('loader')).not.toBeInTheDocument();
    expect(nameField()).toHaveValue('Welcome flow');
  });

  it('reports options that could not be read', () => {
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow() } });
    answerQuery(AUTOMATION_OPTIONS, { error: new Error('Options read failed') });
    mount();
    expect(screen.getByText('Options read failed')).toBeInTheDocument();
    expect(screen.queryByTestId('automation-builder')).not.toBeInTheDocument();
  });

  it('pauses a live flow', async () => {
    load({ status: 'ACTIVE' });
    mutationOf(SET_FLOW_STATUS).mockResolvedValue({ data: { setAutomationFlowStatus: flow({ status: 'PAUSED' }) } });
    mount();
    const toggle = await screen.findByTestId('automation-toggle-active');
    expect(toggle).toHaveTextContent(en('ai.automation.builder.pause'));
    fireEvent.click(toggle);
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.builder.paused')));
    expect(mutationOf(SET_FLOW_STATUS)).toHaveBeenCalledWith({ variables: { id: 'F1', status: 'PAUSED' } });
    await waitFor(() => expect(screen.getByTestId('automation-toggle-active')).toHaveTextContent(en('ai.automation.builder.activate')));
  });

  it('claims nothing when a save comes back without the flow', async () => {
    load();
    mutationOf(SAVE_FLOW).mockResolvedValue({ data: {} });
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-palette-delay'));
    fireEvent.click(screen.getByTestId('automation-save'));
    await waitFor(() => expect(mutationOf(SAVE_FLOW)).toHaveBeenCalledTimes(1));
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
    // The work is still unsaved, because nothing confirmed it was.
    expect(screen.getByText(en('ai.automation.builder.unsaved'))).toBeInTheDocument();
  });

  it('shows a save in flight and holds the button', async () => {
    load();
    setMutationBusy(SAVE_FLOW, true);
    mount();
    const saveButton = await screen.findByTestId('automation-save');
    expect(saveButton).toHaveTextContent(en('ai.automation.builder.saving'));
    expect(saveButton).toBeDisabled();
  });

  it('closes the test chat from its own toolbar toggle', async () => {
    load();
    mount();
    await screen.findByTestId('automation-builder');
    const toggle = screen.getByTestId('automation-test-toggle');
    fireEvent.click(toggle);
    expect(await screen.findByTestId('automation-test-panel')).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(screen.queryByTestId('automation-test-panel')).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });
});
