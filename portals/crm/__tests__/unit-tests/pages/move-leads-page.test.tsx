import '../helpers/agGridEnv';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import type { CrmLeadMoveInput } from '@duncit/gql-types';
import { CRM_LEADS_TO_MOVE, MOVE_CRM_LEADS, type CrmLeadMoveResult, type CrmLeadToMove } from '@/api/leadMove.gql';
import { appConfig } from '@/config/app-config';
import MoveLeadsPage from '@/pages/tools/move-leads';
import { renderWithApollo } from '../helpers/renderWithApollo';

const { notify, notifyError, grid } = vi.hoisted(() => ({
  notify: vi.fn(),
  notifyError: vi.fn(),
  grid: { selection: null as { onChange: (rows: unknown[]) => void } | null },
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify,
  notifyError,
}));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1' } }),
}));
// The real table, with its tick-box handler kept so a test can tick rows.
vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  const DuncitTable = (props: ComponentProps<typeof actual.DuncitTable>) => {
    grid.selection = props.selection as typeof grid.selection;
    return <actual.DuncitTable {...props} />;
  };
  return { ...actual, DuncitTable };
});

const lead = (over: Partial<CrmLeadToMove> = {}): CrmLeadToMove => ({
  id: 'l1',
  entity_type: 'VENUE_LEAD',
  name: 'Clay Studio',
  city: 'Pune',
  area: 'Baner',
  lead_status: 'Follow-up',
  assigned_to: 'Ravi',
  quality_score: 72.4,
  created_at: '2026-11-01T10:00:00.000Z',
  ...over,
});
const bare = lead({ id: 'l2', name: 'Nomad', city: '', area: '', assigned_to: '', quality_score: null });

const tableVariables = vi.fn((_variables: Record<string, unknown>) => true);
const tableMock = (rows: CrmLeadToMove[]): MockedResponse => ({
  request: { query: CRM_LEADS_TO_MOVE, variables: tableVariables },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: { crmLeadsToMove: { __typename: 'CrmLeadsToMovePage', total: rows.length, rows: rows.map((row) => ({ __typename: 'CrmLeadToMove', ...row })) } },
  },
});
const moveMock = (input: CrmLeadMoveInput, result: CrmLeadMoveResult): MockedResponse => ({
  request: { query: MOVE_CRM_LEADS, variables: { input } },
  result: {
    data: { moveCrmLeads: { __typename: 'CrmLeadMoveResult', ...result, rows: result.rows.map((row) => ({ __typename: 'CrmLeadMoveRow', ...row })) } },
  },
});

const renderPage = async (mocks: MockedResponse[] = []) => {
  renderWithApollo(<MoveLeadsPage />, [tableMock([lead(), bare]), ...mocks], { route: '/tools/move-leads' });
  await screen.findByText('Clay Studio');
};
const pickTo = async (label: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Move to/ }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: label }));
};
const tick = (rows: CrmLeadToMove[]) => act(() => grid.selection?.onChange(rows));
const submit = () => screen.getByTestId('move-leads-submit');
const entityTypes = () => tableVariables.mock.calls.map(([variables]) => variables.entity_type);

beforeEach(() => {
  window.localStorage.clear();
  // The first-run tour was already shown to u1, so it does not cover the page.
  window.localStorage.setItem('duncit.tours.completed.u1', '["crm.moveLeads"]');
  notify.mockClear();
  notifyError.mockClear();
  tableVariables.mockClear();
});

describe('CRM › Tools › Move leads', () => {
  it('is in the sidebar under Tools, after the Email Verifier', () => {
    const tools = appConfig.nav.find((item) => item.labelKey === 'shell.nav.tools');
    expect(tools?.children?.map((child) => ('to' in child ? child.to : ''))).toEqual(['/tools/whatsapp', '/tools/whatsapp-groups', '/tools/email-verifier', '/tools/move-leads']);
  });

  it('opens on venue leads, newest first, and cannot move until a lead is ticked', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Move leads' })).toBeInTheDocument();
    expect(within(screen.getByTestId('page-intro')).getByText(/A host saved as a venue lead/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Move from/ })).toHaveTextContent('Venue leads');
    expect(tableVariables).toHaveBeenCalledWith(
      expect.objectContaining({ entity_type: 'VENUE_LEAD', query: expect.objectContaining({ sort_by: 'created_at', sort_dir: 'desc' }) })
    );
    expect(screen.getByText('Baner, Pune')).toBeInTheDocument();
    expect(screen.getByText('72')).toBeInTheDocument();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('Tick the leads to move in the list below.');
  });

  it('shows the tour on a first visit', async () => {
    window.localStorage.clear();
    await renderPage();
    expect(await screen.findByText('From and to')).toBeInTheDocument();
  });

  it('lists the leads of the From type and drops the ticks made in the last one', async () => {
    await renderPage();
    tick([lead()]);
    expect(submit()).toHaveTextContent('Move 1 lead');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Move from/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Host leads' }));
    await waitFor(() => expect(entityTypes().at(-1)).toBe('HOST_LEAD'));
    expect(submit()).toBeDisabled();
  });

  it('asks for a target before it asks for a yes', async () => {
    await renderPage();
    tick([lead()]);
    fireEvent.click(submit());
    expect(await screen.findByText('Pick the lead type to move them to.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves the ticked leads after a yes, reloads the list, and shows how each one went', async () => {
    const input: CrmLeadMoveInput = { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1', 'l2', 'l3'], reason: 'They host workshops' };
    const result: CrmLeadMoveResult = {
      from: 'VENUE_LEAD',
      to: 'HOST_LEAD',
      moved: 1,
      skipped: 1,
      failed: 1,
      rows: [
        { lead_id: 'l1', name: 'Clay Studio', outcome: 'MOVED', reason: '', carried_fields: ['Capacity min', 'Amenities'] },
        { lead_id: 'l2', name: 'Nomad', outcome: 'SKIPPED', reason: 'Already one of the host leads.', carried_fields: [] },
        { lead_id: 'l3', name: '', outcome: 'FAILED', reason: 'Not found among the venue leads.', carried_fields: [] },
      ],
    };
    await renderPage([moveMock(input, result)]);
    tick([lead(), bare, lead({ id: 'l3' })]);
    await pickTo('Host leads');
    fireEvent.change(screen.getByRole('textbox', { name: /^Reason/ }), { target: { value: 'They host workshops' } });
    const reads = tableVariables.mock.calls.length;
    fireEvent.click(submit());

    const dialog = await screen.findByRole('dialog', { name: 'Move 3 leads?' });
    expect(dialog).toHaveTextContent('They leave Venue leads and become Host leads.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('1 moved, 1 skipped, 1 failed.', 'warning'));
    const panel = await screen.findByTestId('move-result');
    expect(panel).toHaveTextContent('How the move went');
    expect(screen.getByTestId('move-row-l1')).toHaveTextContent('Kept in its notes: Capacity min, Amenities');
    expect(within(screen.getByTestId('move-row-l1')).getByText('Open lead')).toHaveAttribute('href', '/host-leads/l1/view');
    expect(screen.getByTestId('move-row-l2')).toHaveTextContent('Already one of the host leads.');
    expect(within(screen.getByTestId('move-row-l3')).getByText('l3')).toBeInTheDocument();
    expect(within(screen.getByTestId('move-row-l3')).queryByText('Open lead')).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(submit()).toHaveTextContent('Move 0 leads');
    await waitFor(() => expect(tableVariables.mock.calls.length).toBeGreaterThan(reads));

    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('move-result')).toBeNull();
  });

  it('calls a clean move a success and sends no reason when none was given', async () => {
    const input: CrmLeadMoveInput = { from: 'VENUE_LEAD', to: 'CREATOR_LEAD', lead_ids: ['l1'], reason: null };
    const result: CrmLeadMoveResult = {
      from: 'VENUE_LEAD',
      to: 'CREATOR_LEAD',
      moved: 1,
      skipped: 0,
      failed: 0,
      rows: [{ lead_id: 'l1', name: 'Clay Studio', outcome: 'MOVED', reason: '', carried_fields: [] }],
    };
    await renderPage([moveMock(input, result)]);
    tick([lead()]);
    await pickTo('Creator leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Move 1 lead?' })).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('1 moved, 0 skipped, 0 failed.', 'success'));
    expect(within(await screen.findByTestId('move-row-l1')).getByText('Open lead')).toHaveAttribute('href', '/creator-leads/l1/view');
  });

  it('says why when the move is refused, and keeps the ticked leads', async () => {
    const input: CrmLeadMoveInput = { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1'], reason: null };
    await renderPage([{ request: { query: MOVE_CRM_LEADS, variables: { input } }, result: { errors: [new GraphQLError('Access Denied')] } }]);
    tick([lead()]);
    await pickTo('Host leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Access Denied'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByTestId('move-result')).toBeNull();
    expect(submit()).toHaveTextContent('Move 1 lead');
  });

  it('says so when the server answers without a result, and keeps the ticked leads', async () => {
    const input: CrmLeadMoveInput = { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1'], reason: null };
    await renderPage([{ request: { query: MOVE_CRM_LEADS, variables: { input } }, result: { data: null } }]);
    tick([lead()]);
    await pickTo('Host leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('An unexpected error occurred. Try again or reload the page.'));
    expect(notify).not.toHaveBeenCalled();
    expect(screen.queryByTestId('move-result')).toBeNull();
    expect(submit()).toHaveTextContent('Move 1 lead');
  });

  it('can be called off from the confirmation', async () => {
    await renderPage();
    tick([lead()]);
    await pickTo('Ecomm leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(notify).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });
});
