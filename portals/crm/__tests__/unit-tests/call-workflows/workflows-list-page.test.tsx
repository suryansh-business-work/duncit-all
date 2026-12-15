import '../helpers/agGridEnv';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CRM_CALL_WORKFLOWS, DELETE_CRM_CALL_WORKFLOW, SET_CRM_CALL_WORKFLOW_ACTIVE, type CallWorkflowRow } from '@/api/callWorkflow.gql';
import CallWorkflowsPage from '@/pages/call-workflows';
import { renderWithApollo } from '../helpers/renderWithApollo';

const notify = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), notifyError: notify.error }));

const row: CallWorkflowRow = {
  id: 'wf1',
  name: 'Venue follow-up',
  description: 'Second call',
  entry_conditions: 'Venue owners who asked for a callback',
  is_active: true,
  updated_at: '2026-12-10T10:00:00.000Z',
};
const plain: CallWorkflowRow = { ...row, id: 'wf2', name: 'Host pitch', description: '', is_active: false };

const listMock = (rows: CallWorkflowRow[]): MockedResponse => ({ request: { query: CRM_CALL_WORKFLOWS, variables: {} }, result: { data: { crmCallWorkflows: rows } } });
const toggleMock = (outcome: Omit<MockedResponse, 'request'>): MockedResponse => ({
  request: { query: SET_CRM_CALL_WORKFLOW_ACTIVE, variables: { id: 'wf1', is_active: false } },
  ...outcome,
});
const deleteMock = (outcome: Omit<MockedResponse, 'request'>): MockedResponse => ({ request: { query: DELETE_CRM_CALL_WORKFLOW, variables: { id: 'wf1' } }, ...outcome });

const open = (mocks: MockedResponse[]) => renderWithApollo(<CallWorkflowsPage />, mocks, { route: '/call-workflows', path: '/call-workflows' });

beforeEach(() => {
  window.localStorage.clear();
  notify.error.mockClear();
});

describe('Dynamic Content list', () => {
  it('lists each workflow with its entry conditions and switch, and opens one or a new one', async () => {
    open([listMock([row, plain])]);
    expect(await screen.findByText('Venue follow-up')).toBeInTheDocument();
    expect(screen.getByText('Second call')).toBeInTheDocument();
    expect(screen.getAllByText('Venue owners who asked for a callback').length).toBeGreaterThan(0);
    expect(screen.getByRole('switch', { name: 'Offer Venue follow-up on AI calls' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Offer Host pitch on AI calls' })).not.toBeChecked();

    fireEvent.click(screen.getByLabelText('Edit Venue follow-up'));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/call-workflows\/wf1$/);
  });

  it('finds a workflow by its name, description or entry conditions', async () => {
    open([listMock([row, plain])]);
    await screen.findByText('Venue follow-up');
    fireEvent.change(screen.getByPlaceholderText('Search name, description or entry conditions'), { target: { value: 'second call' } });
    await waitFor(() => expect(screen.queryByText('Host pitch')).toBeNull());
    expect(screen.getByText('Venue follow-up')).toBeInTheDocument();
  });

  it('opens a new workflow from the toolbar', async () => {
    open([listMock([])]);
    expect(await screen.findByText(/No Dynamic Content yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Dynamic Content' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/call-workflows\/new$/);
  });

  it('switches a workflow off and reads the list again', async () => {
    open([listMock([row]), toggleMock({ result: { data: { setCrmCallWorkflowActive: { id: 'wf1', is_active: false } } } }), listMock([{ ...row, is_active: false }])]);
    fireEvent.click(await screen.findByRole('switch', { name: 'Offer Venue follow-up on AI calls' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Offer Venue follow-up on AI calls' })).not.toBeChecked());
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('says why a switch could not be changed and frees it again', async () => {
    open([listMock([row]), toggleMock({ error: new Error('Not allowed') })]);
    const toggle = await screen.findByRole('switch', { name: 'Offer Venue follow-up on AI calls' });
    fireEvent.click(toggle);
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(expect.stringContaining('Not allowed')));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Offer Venue follow-up on AI calls' })).toBeEnabled());
  });

  it('deletes a workflow only after it is confirmed', async () => {
    open([listMock([row]), deleteMock({ result: { data: { deleteCrmCallWorkflow: true } } }), listMock([])]);
    fireEvent.click(await screen.findByLabelText('Delete Venue follow-up'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Delete "Venue follow-up"\? Calls already running keep their copy/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/No Dynamic Content yet/, {}, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the dialog open with the reason when a delete fails, and clears it on cancel', async () => {
    open([listMock([row]), deleteMock({ error: new Error('Still in use') })]);
    fireEvent.click(await screen.findByLabelText('Delete Venue follow-up'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText(/Still in use/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Venue follow-up')).toBeInTheDocument();
  });

  it('sends one delete when Delete is pressed again while the dialog is closing', async () => {
    const deleted = vi.fn(() => ({ data: { deleteCrmCallWorkflow: true } }));
    open([listMock([row]), { request: { query: DELETE_CRM_CALL_WORKFLOW, variables: { id: 'wf1' } }, result: deleted }, listMock([])]);
    fireEvent.click(await screen.findByLabelText('Delete Venue follow-up'));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' });
    fireEvent.click(confirm);
    await waitFor(() => expect(deleted).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(confirm).not.toBeDisabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleted).toHaveBeenCalledTimes(1);
  });

  it('says why the list could not be read', async () => {
    open([{ request: { query: CRM_CALL_WORKFLOWS, variables: {} }, error: new Error('Server down') }]);
    expect(screen.getByRole('progressbar', { name: 'Dynamic Content' })).toBeInTheDocument();
    expect(await screen.findByText(/Server down/)).toBeInTheDocument();
  });
});
