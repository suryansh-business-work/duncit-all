import '../helpers/agGridEnv';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { formatDateTime } from '@duncit/app-settings';
import { WA_OPS_POLL_MS } from '@duncit/utils';
import BroadcastDetailPage from '@/pages/user-leads/broadcasts/BroadcastDetailPage';
import BroadcastsTab, { buildBroadcastColumns } from '@/pages/user-leads/broadcasts/BroadcastsTab';
import { buildRecipientColumns } from '@/pages/user-leads/broadcasts/RecipientsTable';
import {
  WA_BROADCAST,
  WA_BROADCAST_RECIPIENTS,
  WA_BROADCASTS,
  WA_SET_BROADCAST_STATUS,
  type BroadcastRow,
  type RecipientRow,
} from '@/pages/user-leads/waLeads.gql';
import { broadcastRow, opsMock } from '../fixtures/waLeads';
import { englishT } from '../helpers/englishT';
import { renderWithApollo } from '../helpers/renderWithApollo';

const { notifySuccess, grid } = vi.hoisted(() => ({ notifySuccess: vi.fn(), grid: { openRow: null as ((row: unknown) => void) | null } }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess }));
vi.mock('@/components/wa-shared/WaOpsButtons', () => ({ default: () => <div data-testid="ops-buttons" /> }));
// The real table; rowClicked cannot fire in jsdom, so its handler is called directly.
vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  const DuncitTable = (props: ComponentProps<typeof actual.DuncitTable>) => {
    grid.openRow = props.onRowClick as typeof grid.openRow;
    return <actual.DuncitTable {...props} />;
  };
  return { ...actual, DuncitTable };
});

const FOREVER = { maxUsageCount: Number.POSITIVE_INFINITY };
const typed = (row: BroadcastRow) => ({ __typename: 'WaBroadcast', ...row });
const listInputs = vi.fn((_variables: Record<string, unknown>) => true);
const listMock = (rows: BroadcastRow[]): MockedResponse => ({
  request: { query: WA_BROADCASTS, variables: listInputs },
  ...FOREVER,
  result: { data: { waBroadcasts: { __typename: 'WaBroadcastPage', total: rows.length, items: rows.map(typed) } } },
});

beforeEach(() => {
  window.localStorage.clear();
  listInputs.mockClear();
  notifySuccess.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Bulk sends', () => {
  it('shows each one with its status, how far it is and what came of it, newest first', async () => {
    renderWithApollo(<BroadcastsTab />, [listMock([broadcastRow()])]);
    expect(await screen.findByText('Diwali walk')).toBeInTheDocument();
    expect(screen.getByText('Sending')).toBeInTheDocument();
    expect(screen.getByText('10 of 40')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress of Diwali walk' })).toHaveAttribute('aria-valuenow', '25');
    expect(listInputs.mock.calls[0][0].input).toMatchObject({ page: 1, sort_by: 'created_at', sort_dir: 'desc' });
    act(() => grid.openRow?.(broadcastRow()));
    expect(screen.getByTestId('location')).toHaveTextContent('/user-leads/broadcasts/b1');
  });

  it('reads the list again while one is going out', async () => {
    renderWithApollo(<BroadcastsTab />, [listMock([broadcastRow()])]);
    await screen.findByText('Diwali walk');
    const reads = listInputs.mock.calls.length;
    await waitFor(() => expect(listInputs.mock.calls.length).toBeGreaterThan(reads), { timeout: WA_OPS_POLL_MS + 4_000 });
  }, 20_000);

  it('dashes who made one whose maker was not kept', () => {
    const madeBy = buildBroadcastColumns(englishT()).find((column) => column.field === 'created_by_name');
    expect(madeBy?.valueGetter?.(broadcastRow())).toBe('Ravi');
    expect(madeBy?.valueGetter?.(broadcastRow({ created_by_name: '' }))).toBe('—');
  });

  it('says how to make the first one', async () => {
    renderWithApollo(<BroadcastsTab />, [listMock([])]);
    expect(await screen.findByText('No bulk sends yet.')).toBeInTheDocument();
    expect(screen.getByText(/select leads in the Leads tab or open a list/)).toBeInTheDocument();
  });
});

const recipient = (over: Partial<RecipientRow> = {}): RecipientRow => ({
  id: 'r1',
  lead_id: 'l1',
  phone: '919876543210',
  name: 'Asha Rao',
  status: 'SKIPPED',
  reason: 'COOLDOWN',
  sent_at: null,
  replied_at: null,
  ...over,
});
const recipientReads = vi.fn((_variables: Record<string, unknown>) => true);
const recipientsMock = (rows: RecipientRow[] = [recipient()]): MockedResponse => ({
  request: { query: WA_BROADCAST_RECIPIENTS, variables: recipientReads },
  ...FOREVER,
  result: { data: { waBroadcastRecipients: { __typename: 'WaBroadcastRecipientPage', total: rows.length, items: rows.map((row) => ({ __typename: 'WaBroadcastRecipient', ...row })) } } },
});
const oneMock = (row: BroadcastRow | null): MockedResponse => ({
  request: { query: WA_BROADCAST, variables: { id: 'b1' } },
  result: { data: { waBroadcast: row && typed(row) } },
});
const statusMock = (action: string, result: MockedResponse['result']): MockedResponse => ({
  request: { query: WA_SET_BROADCAST_STATUS, variables: { id: 'b1', action } },
  result,
});
const openPage = (mocks: MockedResponse[], health = 'OK') =>
  renderWithApollo(<BroadcastDetailPage />, [...mocks, recipientsMock(), opsMock(health)], { route: '/user-leads/broadcasts/b1', path: '/user-leads/broadcasts/:id' });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const yes = async (title: string, name: string) => {
  const dialog = within(await screen.findByRole('dialog', { name: title }));
  fireEvent.click(dialog.getByRole('button', { name }));
};

describe('one bulk send', () => {
  beforeEach(() => {
    recipientReads.mockClear();
  });

  it('shows its message, its counters, its times and everyone it covers', async () => {
    openPage([oneMock(broadcastRow({ status: 'DONE', finished_at: '2026-11-30T10:00:00.000Z', next_send_at: null }))]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Diwali walk' })).toBeInTheDocument();
    expect(screen.getByText('Finished', { selector: '.MuiChip-label' })).toBeInTheDocument();
    expect(screen.getByText('Hi {{name|there}}, join our walk')).toBeInTheDocument();
    for (const [key, value] of [['sent', '10'], ['pending', '25'], ['failed', '1'], ['skipped', '4'], ['replied', '3'], ['days', '1']]) {
      expect(screen.getByTestId(`wa-broadcast-${key}`)).toHaveTextContent(value);
    }
    expect(screen.getByText(formatDateTime('2026-11-30T10:00:00.000Z'))).toBeInTheDocument();
    expect(screen.queryByText('Next message')).toBeNull();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Written to recently')).toBeInTheDocument();
    expect(recipientReads.mock.calls[0][0]).toMatchObject({ id: 'b1', input: { sort_by: 'sent_at', sort_dir: 'desc' } });
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    act(() => grid.openRow?.(recipient()));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/user-leads\/l1$/);
  });

  it('names the account it goes out from', async () => {
    openPage([oneMock(broadcastRow({ account_id: 'a1', account_phone: '919800000002' }))]);
    expect((await screen.findByText('Send from')).parentElement).toHaveTextContent(/^Send from\+919800000002$/);
  });

  it('shows the file it sends', async () => {
    openPage([oneMock(broadcastRow({ kind: 'IMAGE', media_url: 'https://cdn.test/walk.jpg', file_name: 'walk.jpg', text: '' }))]);
    expect(await screen.findByRole('img', { name: 'File of this bulk send: walk.jpg' })).toHaveAttribute('src', 'https://cdn.test/walk.jpg');
  });

  it('names a file without a name after its kind, and its maker as unknown when none was kept', async () => {
    openPage([oneMock(broadcastRow({ kind: 'IMAGE', media_url: 'https://cdn.test/walk.jpg', file_name: null, text: '', created_by_name: '' }))]);
    expect(await screen.findByRole('img', { name: 'File of this bulk send: Image' })).toHaveAttribute('src', 'https://cdn.test/walk.jpg');
    expect(screen.getByText('Created by').parentElement).toHaveTextContent(/^Created byUnknown$/);
  });

  it('says it covers nobody when the server answers with no page of people', async () => {
    openPage([
      oneMock(broadcastRow()),
      { request: { query: WA_BROADCAST_RECIPIENTS, variables: () => true }, ...FOREVER, result: { data: { waBroadcastRecipients: null } } },
    ]);
    expect(await screen.findByText('Nobody in this bulk send.')).toBeInTheDocument();
  });

  it('dashes a person without a name, and the reason of one who got it', () => {
    const columns = buildRecipientColumns(englishT());
    const value = (field: string, row: RecipientRow) => columns.find((column) => column.field === field)?.valueGetter?.(row);
    expect(value('name', recipient({ name: '' }))).toBe('—');
    expect(value('reason', recipient({ status: 'SENT', reason: null }))).toBe('—');
    expect(value('reason', recipient())).toBe('Written to recently');
  });

  it('says why it is paused, by code or in the words the server gave', async () => {
    openPage([oneMock(broadcastRow({ status: 'PAUSED', pause_reason: 'RESTRICTED' }))]);
    expect(await screen.findByTestId('wa-pause-reason')).toHaveTextContent('Paused: WhatsApp restricted this number');
  });

  it('starts a draft only once the person says these people agreed', async () => {
    const answer = vi.fn(() => ({ data: { waSetBroadcastStatus: typed(broadcastRow()) } }));
    openPage([oneMock(broadcastRow({ status: 'DRAFT', started_at: null })), statusMock('START', answer)]);
    await screen.findByRole('button', { name: 'Start' });
    press('Start');
    await yes('Start this bulk send?', 'Start');
    expect(await screen.findByText('Tick the box first.')).toBeInTheDocument();
    expect(answer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: /These people agreed/ }));
    await yes('Start this bulk send?', 'Start');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('The bulk send has started.'));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it.each([
    ['RUNNING', 'PAUSE', 'Pause', 'Pause this bulk send?', 'The bulk send is paused.'],
    ['PAUSED', 'RESUME', 'Resume', 'Resume this bulk send?', 'The bulk send continues.'],
    ['RUNNING', 'CANCEL', 'Cancel sending', 'Cancel this bulk send?', 'The bulk send is cancelled.'],
  ])('from %s can %s after a yes', async (status, action, label, title, done) => {
    const answer = vi.fn(() => ({ data: { waSetBroadcastStatus: typed(broadcastRow({ status: 'PAUSED' })) } }));
    openPage([oneMock(broadcastRow({ status })), statusMock(action, answer)]);
    await screen.findByRole('button', { name: label });
    const reads = recipientReads.mock.calls.length;
    press(label);
    await yes(title, label);
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(done));
    expect(answer).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(recipientReads.mock.calls.length).toBeGreaterThan(reads));
  });

  it('changes nothing on Cancel, and says why the server refused', async () => {
    openPage([oneMock(broadcastRow({ status: 'PAUSED' })), statusMock('RESUME', { errors: [new GraphQLError('Connect the WhatsApp number first, then start the bulk send.')] })]);
    await screen.findByRole('button', { name: 'Resume' });
    press('Resume');
    await yes('Resume this bulk send?', 'Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    press('Resume');
    await yes('Resume this bulk send?', 'Resume');
    const alert = (await screen.findByText('Connect the WhatsApp number first, then start the bulk send.')).closest('[role="alert"]') as HTMLElement;
    expect(notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(within(alert).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText(/Connect the WhatsApp number first/)).toBeNull());
  });

  it('cannot start or resume while the number must stop sending, but can be cancelled', async () => {
    openPage([oneMock(broadcastRow({ status: 'PAUSED' }))], 'STOP');
    expect(await screen.findByText(/Sending is stopped right now/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel sending' })).toBeEnabled();
  });

  it('follows a running one, and reads the people again only when something moved', async () => {
    openPage([oneMock(broadcastRow()), oneMock(broadcastRow({ sent: 11, pending: 24 })), oneMock(broadcastRow({ sent: 11, pending: 24, status: 'DONE' }))]);
    expect(await screen.findByTestId('wa-broadcast-sent')).toHaveTextContent('10');
    await screen.findByText('Asha Rao');
    const reads = recipientReads.mock.calls.length;
    await waitFor(() => expect(screen.getByTestId('wa-broadcast-sent')).toHaveTextContent('11'), { timeout: WA_OPS_POLL_MS + 4_000 });
    await waitFor(() => expect(recipientReads.mock.calls).toHaveLength(reads + 1));
    await waitFor(() => expect(screen.getByText('Finished', { selector: '.MuiChip-label' })).toBeInTheDocument(), { timeout: WA_OPS_POLL_MS + 4_000 });
    expect(recipientReads.mock.calls).toHaveLength(reads + 1);
  }, 30_000);

  it('says one is gone, and why one could not be read', async () => {
    openPage([oneMock(null)]);
    expect(await screen.findByText('This bulk send is no longer here.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Bulk send' })).toBeInTheDocument();
  });

  it('shows why it could not be read', async () => {
    openPage([{ request: { query: WA_BROADCAST, variables: { id: 'b1' } }, result: { errors: [new GraphQLError('Sign in again.')] } }]);
    expect(await screen.findByText('Sign in again.')).toBeInTheDocument();
  });
});
