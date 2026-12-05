import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AUTOMATION_FLOWS } from '@duncit/automation-builder';
import { AGENTS_CHECK_AISENSY_NUMBER, AGENTS_REMOVE_AISENSY_NUMBER } from '../../../src/pages/whatsapp-bots/queries';
import { fail, menu, open } from './aisensy-fixtures';
import { flowRow } from './harness';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('./harness')).TableStandIn }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifySuccess: notify.success, notifyError: notify.error }));

beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
});

describe('AisensyNumbersTab actions', () => {
  it('removes a number after asking, and keeps asking when the removal fails', async () => {
    await open([fail(AGENTS_REMOVE_AISENSY_NUMBER, { key: 'n1' }), { request: { query: AGENTS_REMOVE_AISENSY_NUMBER, variables: { key: 'n1' } }, result: { data: { removeAisensyNumber: true } } }]);
    menu('Support line', 'Remove');
    const confirm = within(screen.getByRole('dialog', { name: 'Remove Support line?' }));
    expect(confirm.getByText(/Its bots stop answering on this number/)).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    expect(screen.getByRole('dialog', { name: 'Remove Support line?' })).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Number removed.'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Remove Support line?' })).toBeNull());
  });

  it('lets a removal be called off', async () => {
    await open();
    menu('Support line', 'Remove');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('checks a number with AiSensy and shows what it says, "Not known" for what it leaves out', async () => {
    const check = { __typename: 'AisensyNumberCheck', key: 'n1', phone: '919800000001', name: 'Duncit Support', quality: 'GREEN', tier: '', status: '', balance: 120.5, currency: 'INR' };
    await open([{ request: { query: AGENTS_CHECK_AISENSY_NUMBER, variables: { key: 'n1' } }, result: { data: { checkAisensyNumber: check } } }]);
    menu('Support line', 'Check number');
    const dialog = within(await screen.findByRole('dialog', { name: 'Number check' }));
    expect(dialog.getByText('Duncit Support')).toBeInTheDocument();
    expect(dialog.getByText('GREEN')).toBeInTheDocument();
    expect(dialog.getAllByText('Not known')).toHaveLength(2);
    expect(dialog.getByText('120.5 INR')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says why a check failed, and opens nothing when AiSensy answers with nothing', async () => {
    await open([fail(AGENTS_CHECK_AISENSY_NUMBER, { key: 'n1' }), { request: { query: AGENTS_CHECK_AISENSY_NUMBER, variables: { key: 'gone' } }, result: { data: { checkAisensyNumber: null } } }]);
    menu('Support line', 'Check number');
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    menu('Old number', 'Check number');
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(screen.queryByRole('dialog', { name: 'Number check' })).toBeNull();
  });

  it('shows the bots of a number and closes them', async () => {
    await open([{ request: { query: AUTOMATION_FLOWS, variables: { channel: 'WHATSAPP', provider: 'AISENSY' } }, result: { data: { automationFlows: [flowRow('f1', 'Welcome bot')] } } }]);
    menu('Support line', 'Bots on this number');
    const dialog = within(screen.getByRole('dialog', { name: 'Bots on Support line' }));
    expect(await dialog.findByLabelText('Welcome bot')).toBeChecked();
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
