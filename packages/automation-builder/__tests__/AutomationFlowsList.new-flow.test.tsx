import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { AUTOMATION_FLOWS, SAVE_FLOW } from '../src/queries';
import { answerQuery, mutationOf, resetApollo, setMutationBusy } from './hooks-mock';
import { en, flow } from './automation-fixtures';
import { FLOWS, mount } from './flows-list-harness';

const confirm = vi.hoisted(() => vi.fn());

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useConfirm: () => confirm,
}));

vi.mock('@duncit/table', () => import('./flows-table-mock'));

beforeEach(() => {
  resetApollo();
  confirm.mockReset();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('New flow dialog', () => {
  it('creates a flow with just its trigger and opens the builder', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: [] } });
    mutationOf(SAVE_FLOW).mockResolvedValue({ data: { saveAutomationFlow: flow({ id: 'NEW' }) } });
    mount();
    fireEvent.click(screen.getByTestId('automation-new-flow'));
    const submit = await screen.findByTestId('automation-flow-submit');
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId('automation-flow-name'), { target: { value: '  Onboarding  ' } });
    fireEvent.change(screen.getByTestId('automation-flow-description'), { target: { value: 'Day one' } });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    expect(await screen.findByTestId('builder-route')).toBeInTheDocument();
    const input = mutationOf(SAVE_FLOW).mock.calls[0][0]?.variables?.input as { name: string; nodes: { data: string }[] };
    expect(input).toMatchObject({ name: 'Onboarding', description: 'Day one', channel: 'WHATSAPP', edges: [] });
    expect(JSON.parse(input.nodes[0].data)).toMatchObject({ trigger: 'INBOUND_MESSAGE' });
    expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.form.created'));
  });

  it('creates a bot on the list’s provider', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: [] } });
    mutationOf(SAVE_FLOW).mockResolvedValue({ data: { saveAutomationFlow: flow({ id: 'NEW', provider: 'OPENWA' }) } });
    mount({ provider: 'OPENWA' });
    fireEvent.click(screen.getByTestId('automation-new-flow'));
    fireEvent.change(await screen.findByTestId('automation-flow-name'), { target: { value: 'Front desk' } });
    await waitFor(() => expect(screen.getByTestId('automation-flow-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('automation-flow-submit'));
    expect(await screen.findByTestId('builder-route')).toBeInTheDocument();
    expect(mutationOf(SAVE_FLOW).mock.calls[0][0]?.variables?.input).toMatchObject({ name: 'Front desk', channel: 'WHATSAPP', provider: 'OPENWA' });
  });

  it('rejects an over-long name and stays closed-able; a failed save keeps the dialog', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: [] } });
    mutationOf(SAVE_FLOW).mockRejectedValue(new Error('Name already taken'));
    mount();
    fireEvent.click(screen.getByTestId('automation-new-flow'));
    const name = await screen.findByTestId('automation-flow-name');
    fireEvent.change(name, { target: { value: 'x'.repeat(81) } });
    expect(await screen.findByText(en('ai.automation.form.nameMax'))).toBeInTheDocument();
    expect(screen.getByTestId('automation-flow-submit')).toBeDisabled();

    fireEvent.change(name, { target: { value: 'Welcome flow' } });
    await waitFor(() => expect(screen.getByTestId('automation-flow-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('automation-flow-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Name already taken'));
    expect(screen.getByTestId('automation-flow-form')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('automation-flow-cancel'));
    await waitFor(() => expect(screen.queryByTestId('automation-flow-form')).not.toBeInTheDocument());
  });

  it('blocks a second submit while the first save is in flight', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: [] } });
    setMutationBusy(SAVE_FLOW, true);
    mount();
    fireEvent.click(screen.getByTestId('automation-new-flow'));
    fireEvent.change(await screen.findByTestId('automation-flow-name'), { target: { value: 'Busy' } });
    await waitFor(() => expect(screen.getByTestId('automation-flow-name')).toHaveValue('Busy'));
    expect(screen.getByTestId('automation-flow-submit')).toBeDisabled();
  });
});

describe('Automation flows list — waiting and naming', () => {
  it('waits for the first read before drawing the table', () => {
    answerQuery(AUTOMATION_FLOWS, { loading: true });
    mount();
    expect(screen.getByTestId('loader')).toHaveAttribute('role', 'status');
    expect(screen.queryByTestId('duncit-table')).not.toBeInTheDocument();
  });

  it('names each row’s open action after its flow, for a screen reader', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mount();
    expect(await screen.findByTestId('open-F2')).toHaveAccessibleName(en('ai.automation.list.actionsFor', { name: 'Win-back' }));
  });
});
