import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../testkit';
import { __setTableRows } from './table-mock';

/** The stand-in grid's props, plus the tick-box selection the page reads the picked leads through. */
type TableProps = ComponentProps<typeof import('./table-mock').DuncitTable> & { selection?: { onChange: (rows: unknown[]) => void } };
const tableSpy = vi.hoisted(() => ({ props: null as TableProps | null }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  const DuncitTable = (props: TableProps) => {
    tableSpy.props = props;
    return <mock.DuncitTable {...props} />;
  };
  return { ...mock, DuncitTable };
});
const userCtx = vi.hoisted(() => ({ value: { user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } as { user_id?: string | null; roles?: string[] } | null } }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => userCtx.value,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));
const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));

import MoveLeadsPage from '../../src/pages/move-leads-page';
import { MOVE_CRM_LEADS, type CrmLeadMoveInput, type CrmLeadMoveResult, type CrmLeadToMove } from '../../src/pages/move-leads-page/queries';

/** What the guide kit remembers for u1 once the Move leads tour has been shown. */
const TOUR_SEEN = ['duncit.tours.completed.u1', '["marketing.moveLeads"]'] as const;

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

const moveMock = (input: CrmLeadMoveInput, result: CrmLeadMoveResult): MockedResponse => ({
  request: { query: MOVE_CRM_LEADS, variables: { input } },
  result: {
    data: { moveCrmLeads: { __typename: 'CrmLeadMoveResult', ...result, rows: result.rows.map((row) => ({ __typename: 'CrmLeadMoveRow', ...row })) } },
  },
});

const pickTo = async (label: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Move to/ }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: label }));
};
const tick = (rows: CrmLeadToMove[]) => act(() => tableSpy.props?.selection?.onChange(rows));
const submit = () => screen.getByTestId('move-leads-submit');

beforeEach(() => {
  localStorage.setItem(...TOUR_SEEN);
  userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } };
  __setTableRows([lead(), bare]);
});

afterEach(() => {
  __setTableRows([]);
  tableSpy.props = null;
  localStorage.clear();
  vi.clearAllMocks();
});

const renderPage = (mocks: MockedResponse[] = []) => renderWithProviders(<MoveLeadsPage />, { initialEntries: ['/tools/move-leads'], mocks });

describe('MoveLeadsPage', () => {
  it('tells someone without a manager role that only managers can move leads', () => {
    userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_EDITOR'] } };
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Move leads' })).toBeInTheDocument();
    expect(screen.getByTestId('move-leads-not-allowed')).toHaveTextContent('Only a marketing manager, a CRM manager or a super admin can move CRM leads.');
    expect(screen.queryByTestId('move-leads-form')).not.toBeInTheDocument();
    expect(tableSpy.props).toBeNull();
  });

  it('opens on venue leads with the intro, the form and the list, and cannot move until a lead is ticked', async () => {
    renderPage();
    expect(screen.getByText('File CRM leads under the lead type they really are.')).toBeInTheDocument();
    expect(within(screen.getByTestId('page-intro')).getByText(/A host saved as a venue lead/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Move from/ })).toHaveTextContent('Venue leads');
    expect(tableSpy.props).toMatchObject({ tableId: 'move-leads-VENUE_LEAD', searchPlaceholder: 'Search by name, city, phone or email', emptyText: 'No leads of this type.' });
    const rows = await screen.findAllByTestId('table-row');
    expect(within(rows[0]).getByTestId('cell-city')).toHaveTextContent('Baner, Pune');
    expect(within(rows[0]).getByTestId('cell-assigned_to')).toHaveTextContent('Ravi');
    expect(within(rows[0]).getByTestId('cell-quality_score')).toHaveTextContent('72');
    expect(within(rows[1]).getByTestId('cell-city')).toHaveTextContent('—');
    expect(within(rows[1]).getByTestId('cell-assigned_to')).toHaveTextContent('Unassigned');
    expect(within(rows[1]).getByTestId('cell-quality_score')).toHaveTextContent('—');
    expect(submit()).toBeDisabled();
    expect(submit()).toHaveTextContent('Move 0 leads');
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('Tick the leads to move in the list below.');
  });

  it('lists the From type’s leads, never offers it as the target, and clears a target that now matches', async () => {
    renderPage();
    await pickTo('Host leads');
    expect(screen.getByRole('combobox', { name: /^Move to/ })).toHaveTextContent('Host leads');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Move from/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Host leads' }));
    await waitFor(() => expect(tableSpy.props?.tableId).toBe('move-leads-HOST_LEAD'));
    expect(screen.getByRole('combobox', { name: /^Move to/ })).not.toHaveTextContent('Host leads');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Move to/ }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: 'Host leads' })).toHaveAttribute('aria-disabled', 'true');
    expect(within(listbox).getByRole('option', { name: 'Venue leads' })).not.toHaveAttribute('aria-disabled');
  });

  it('asks for a target before it asks for a yes', async () => {
    renderPage();
    await screen.findAllByTestId('table-row');
    tick([lead()]);
    fireEvent.click(submit());
    expect(await screen.findByText('Pick the lead type to move them to.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('moves the ticked leads after a yes, then shows how each one went', async () => {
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
    renderPage([moveMock(input, result)]);
    await screen.findAllByTestId('table-row');
    tick([lead(), bare, lead({ id: 'l3' })]);
    expect(submit()).toHaveTextContent('Move 3 leads');
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('3 leads ticked on this page.');
    await pickTo('Host leads');
    fireEvent.change(screen.getByRole('textbox', { name: /^Reason/ }), { target: { value: 'They host workshops' } });
    fireEvent.click(submit());

    const dialog = await screen.findByRole('dialog', { name: 'Move 3 leads?' });
    expect(dialog).toHaveTextContent('They leave Venue leads and become Host leads.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));

    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('1 moved, 1 skipped, 1 failed.', 'warning'));
    const panel = await screen.findByTestId('move-result');
    expect(panel).toHaveTextContent('How the move went');
    expect(within(screen.getByTestId('move-row-l1')).getByText('Kept in its notes: Capacity min, Amenities')).toBeInTheDocument();
    expect(within(screen.getByTestId('move-row-l1')).getByRole('link', { name: 'Open in CRM' })).toHaveAttribute('href', 'http://localhost:2007/host-leads/l1/view');
    expect(within(screen.getByTestId('move-row-l2')).getByText('Already one of the host leads.')).toBeInTheDocument();
    expect(within(screen.getByTestId('move-row-l3')).getByText('l3')).toBeInTheDocument();
    expect(within(screen.getByTestId('move-row-l3')).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(submit()).toHaveTextContent('Move 0 leads');

    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('move-result')).not.toBeInTheDocument();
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
    renderPage([moveMock(input, result)]);
    await screen.findAllByTestId('table-row');
    tick([lead()]);
    expect(submit()).toHaveTextContent('Move 1 lead');
    await pickTo('Creator leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Move 1 lead?' })).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('1 moved, 0 skipped, 0 failed.', 'success'));
    expect(within(await screen.findByTestId('move-row-l1')).getByRole('link', { name: 'Open in CRM' })).toHaveAttribute('href', 'http://localhost:2007/creator-leads/l1/view');
  });

  it('says why when the move is refused, and keeps the ticked leads', async () => {
    const input: CrmLeadMoveInput = { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1'], reason: null };
    renderPage([{ request: { query: MOVE_CRM_LEADS, variables: { input } }, result: { errors: [new GraphQLError('Access Denied')] } }]);
    await screen.findAllByTestId('table-row');
    tick([lead()]);
    await pickTo('Host leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Access Denied', 'error'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByTestId('move-result')).not.toBeInTheDocument();
    expect(submit()).toHaveTextContent('Move 1 lead');
  });

  it('can be called off from the confirmation', async () => {
    renderPage();
    await screen.findAllByTestId('table-row');
    tick([lead()]);
    await pickTo('Ecomm leads');
    fireEvent.click(submit());
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('will not move more than 100 leads at a time', async () => {
    renderPage();
    await screen.findAllByTestId('table-row');
    tick(Array.from({ length: 101 }, (_, index) => lead({ id: `l${index}` })));
    expect(submit()).toBeDisabled();
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('Move at most 100 leads at a time.');
  });
});
