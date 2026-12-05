import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { AUTOMATION_FLOWS, DELETE_FLOW, DUPLICATE_FLOW } from '../src/queries';
import { answerQuery, mutationOf, queryOptions, resetApollo } from './hooks-mock';
import { en } from './automation-fixtures';
import { FLOWS, mount, rows } from './flows-list-harness';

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

describe('Automation flows list', () => {
  it('lists the channel flows with status, trigger and run count', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mount();
    const [first, second, third] = await rows();
    expect(queryOptions.get(AUTOMATION_FLOWS)?.variables).toEqual({ channel: 'WHATSAPP', provider: null });
    expect(first).toHaveTextContent('Welcome flow');
    expect(first).toHaveTextContent('Greets new people');
    expect(first.querySelector('[data-testid="cell-status"]')).toHaveTextContent(en('ai.automation.status.ACTIVE'));
    expect(first.querySelector('[data-testid="cell-trigger"]')).toHaveTextContent(en('ai.automation.trigger.INBOUND_MESSAGE'));
    expect(first.querySelector('[data-testid="cell-run_count"]')).toHaveTextContent('3');
    expect(second.querySelector('[data-testid="cell-trigger"]')).toHaveTextContent(en('ai.automation.trigger.MANUAL'));
    // A trigger the portal does not know reads as "no trigger" rather than a raw key.
    expect(third.querySelector('[data-testid="cell-trigger"]')).toHaveTextContent(en('ai.automation.trigger.none'));
    expect(screen.getByRole('heading', { name: en('ai.automation.list.titleWhatsapp') })).toBeInTheDocument();
  });

  it('searches by name, description and trigger', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mount();
    await rows();
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'greets' } });
    await waitFor(async () => expect(await rows()).toHaveLength(1));
    expect((await rows())[0]).toHaveTextContent('Welcome flow');
  });

  it('shows the email titles, the empty state and a failed read', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: [] } });
    const first = mount({ channel: 'EMAIL' });
    expect(await screen.findByTestId('table-empty')).toHaveTextContent(en('ai.automation.list.empty'));
    expect(screen.getByRole('heading', { name: en('ai.automation.list.titleEmail') })).toBeInTheDocument();
    expect(queryOptions.get(AUTOMATION_FLOWS)?.variables).toEqual({ channel: 'EMAIL', provider: null });
    first.unmount();

    answerQuery(AUTOMATION_FLOWS, { error: new Error('Flows unavailable') });
    mount();
    expect(screen.getByText('Flows unavailable')).toBeInTheDocument();
    expect(screen.queryByTestId('duncit-table')).not.toBeInTheDocument();
  });

  it('lists one provider’s bots under the host’s own title', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mount({ provider: 'OPENWA', title: 'OpenWA bots' });
    await rows();
    expect(queryOptions.get(AUTOMATION_FLOWS)?.variables).toEqual({ channel: 'WHATSAPP', provider: 'OPENWA' });
    expect(screen.getByRole('heading', { name: 'OpenWA bots' })).toBeInTheDocument();
    expect(screen.getByText(en('ai.automation.list.subtitleOpenwa'))).toBeInTheDocument();
  });

  it('keeps the AiSensy wording for an AiSensy list', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: [] } });
    mount({ provider: 'AISENSY' });
    expect(await screen.findByText(en('ai.automation.list.subtitleWhatsapp'))).toBeInTheDocument();
  });

  it('opens a flow in the builder from its row', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mount();
    fireEvent.click(await screen.findByTestId('open-F2'));
    expect(await screen.findByTestId('builder-route')).toBeInTheDocument();
  });

  it('duplicates a flow and refreshes the list', async () => {
    const refetch = answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mount();
    fireEvent.click((await screen.findAllByRole('button', { name: en('ai.automation.list.duplicate') }))[0]);
    await waitFor(() => expect(mutationOf(DUPLICATE_FLOW)).toHaveBeenCalledWith({ variables: { id: 'F1' } }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.list.duplicated'));
  });

  it('reports a duplicate that failed and does not refresh', async () => {
    const refetch = answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    mutationOf(DUPLICATE_FLOW).mockRejectedValue(new Error('Too many flows'));
    mount();
    fireEvent.click((await screen.findAllByRole('button', { name: en('ai.automation.list.duplicate') }))[0]);
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Too many flows'));
    expect(refetch).not.toHaveBeenCalled();
  });

  it('deletes only after the operator confirms', async () => {
    const refetch = answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mount();
    fireEvent.click(await screen.findByTestId('delete-F1'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(confirm.mock.calls[0][0]).toMatchObject({
      title: en('ai.automation.list.deleteTitle'),
      message: en('ai.automation.list.deleteMessage', { name: 'Welcome flow' }),
      destructive: true,
    });
    expect(mutationOf(DELETE_FLOW)).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByTestId('delete-F1'));
    await waitFor(() => expect(mutationOf(DELETE_FLOW)).toHaveBeenCalledWith({ variables: { id: 'F1' } }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.list.deleted'));
  });

  it('reports a delete that failed', async () => {
    answerQuery(AUTOMATION_FLOWS, { data: { automationFlows: FLOWS } });
    confirm.mockResolvedValue(true);
    mutationOf(DELETE_FLOW).mockRejectedValue(new Error('Flow is running'));
    mount();
    fireEvent.click(await screen.findByTestId('delete-F1'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Flow is running'));
  });
});
