import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import {
  bulkPreviewMock,
  cancelFollowerMessagesErrorMock,
  cancelFollowerMessagesMock,
  followersSetupErrorMock,
  followersSetupMock,
  importFollowersMock,
  makeFollower,
  makeFollowerAccount,
  makeFollowerMessage,
  makeFollowerRead,
  makeFollowerSettings,
  markFollowersErrorMock,
  markFollowersMock,
  queueFollowerMessagesMock,
  readFollowersErrorMock,
  readFollowersMock,
  sendFollowerMessageMock,
  updateFollowerSettingsErrorMock,
  updateFollowerSettingsMock,
} from '../mocks';
import { __setTableRows } from './table-mock';

const tableMock = vi.hoisted(() => ({ useApolloTableFetch: vi.fn() }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  tableMock.useApolloTableFetch.mockImplementation(mock.useApolloTableFetch);
  return { ...mock, useApolloTableFetch: tableMock.useApolloTableFetch };
});
const dialogsMock = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
  useConfirm: () => dialogsMock.confirm,
}));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import FollowersPage from '../../src/pages/direct-messages/followers';
import { getMessageColumns, getReadColumns } from '../../src/pages/direct-messages/followers/logs/log-columns';
import { networkOf } from '../../src/pages/direct-messages/copy';
import { FOLLOWERS_PATH } from '../../src/lib/routes';

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

const IG = makeFollowerAccount();
const X = makeFollowerAccount({ id: 'sa2', name: 'Duncit X', platform: 'X', followers: 1, listed: 1, reachable: 1, left_30_days: 0, list_source: 'NETWORK', avatar_url: '', last_read: null });

const renderPage = (mocks: MockedResponse[] = [followersSetupMock()], path = '/dms/followers') =>
  renderWithProviders(<></>, {
    initialEntries: [path],
    mocks,
    routes: (
      <>
        <Route
          path="/dms/followers"
          element={
            <>
              <FollowersPage />
              <Where />
            </>
          }
        />
        <Route path="/dms/:network" element={<Where />} />
      </>
    ),
  });
const card = (id = 'sa1') => screen.findByTestId(`follower-account-${id}`);
const lastFetch = () => tableMock.useApolloTableFetch.mock.calls.at(-1);

beforeEach(() => {
  vi.clearAllMocks();
  userCtx.roles = ['MARKETING_MANAGER'];
  dialogsMock.confirm.mockResolvedValue(true);
  localStorage.setItem('duncit.tours.completed.u1', '["marketing.followers"]');
  __setTableRows([]);
});

describe('Direct Messages › Followers', () => {
  it('has an address of its own, never a network’s', () => {
    expect(FOLLOWERS_PATH).toBe('/dms/followers');
    expect(networkOf('followers')).toBeNull();
  });

  it('says it is loading, then shows the accounts and the list', async () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Followers' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Loading followers' })).toBeInTheDocument();
    expect(await card()).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading followers' })).not.toBeInTheDocument();
    expect(screen.getByTestId('table-empty')).toHaveTextContent('No followers are listed here yet.');
  });

  it('says why the accounts cannot be read', async () => {
    renderPage([followersSetupErrorMock('Only marketing can read this.')]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only marketing can read this.');
    expect(screen.queryByTestId('duncit-table')).not.toBeInTheDocument();
  });

  it('looks again while a list is being updated, and stops when it ended', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderPage([followersSetupMock([makeFollowerAccount({ reading: true, listed: 1 })]), followersSetupMock([makeFollowerAccount({ listed: 5 })])]);
      expect(within(await card()).getByRole('status')).toHaveTextContent('Updating…');
      await vi.advanceTimersByTimeAsync(5_000);
      await waitFor(() => expect(screen.getByTestId('follower-account-sa1')).toHaveTextContent('5 listed here'));
      expect(within(screen.getByTestId('follower-account-sa1')).getByRole('status')).toHaveTextContent('Updated fmt:2026-11-25T08:01:00.000Z');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('an account', () => {
  it('shows the network’s count beside how many are listed, and what else is known', async () => {
    renderPage([followersSetupMock([IG, X])]);
    const ig = await card();
    expect(ig).toHaveTextContent('1,930 follow this account');
    expect(ig).toHaveTextContent('412 listed here');
    expect(ig).toHaveTextContent('7 can be messaged now');
    expect(ig).toHaveTextContent('3 left in the last 30 days');
    expect(ig).toHaveTextContent('Instagram gives no list.');
    const x = screen.getByTestId('follower-account-sa2');
    expect(x).toHaveTextContent('1 follows this account');
    expect(x).not.toHaveTextContent('left in the last 30 days');
    expect(x).toHaveTextContent('Not updated yet');
  });

  it.each([
    ['a network with no list', { platform: 'LINKEDIN', list_source: 'FILE', block: 'FILE_ONLY', can_message: false }, 'This network gives no list.'],
    ['a list switched off', { platform: 'X', list_source: 'NETWORK', block: 'SWITCHED_OFF' }, 'Reading this list is off in Settings.'],
    ['a missing permission', { platform: 'X', list_source: 'NETWORK', block: 'NEEDS_PERMISSION', missing_permission: 'follows.read' }, 'Reconnect the account to grant follows.read.'],
    ['a dead token', { block: 'RECONNECT' }, 'The account must be reconnected.'],
    ['YouTube', { platform: 'YOUTUBE', list_source: 'NETWORK' }, 'YouTube lists the subscribers whose subscriptions are public.'],
    ['a failed update', { last_read: { id: 'r', status: 'FAILED', error: 'X: Client Forbidden', started_at: null, finished_at: '2026-11-25T08:01:00.000Z' } }, 'The last update failed: X: Client Forbidden'],
  ] as const)('says what stands in the way: %s', async (_what, over, words) => {
    renderPage([followersSetupMock([makeFollowerAccount(over as never)])]);
    expect(await card()).toHaveTextContent(words);
  });

  it('offers an update only where the list can be read, and a file everywhere but YouTube', async () => {
    renderPage([
      followersSetupMock([
        makeFollowerAccount({ id: 'li', platform: 'LINKEDIN', block: 'FILE_ONLY', list_source: 'FILE' }),
        makeFollowerAccount({ id: 'yt', platform: 'YOUTUBE', list_source: 'NETWORK' }),
        makeFollowerAccount({ id: 'x', platform: 'X', block: 'SWITCHED_OFF' }),
      ]),
    ]);
    await card('li');
    expect(screen.queryByTestId('follower-read-li')).not.toBeInTheDocument();
    expect(screen.getByTestId('follower-import-li')).toBeEnabled();
    expect(screen.getByTestId('follower-read-yt')).toBeEnabled();
    expect(screen.queryByTestId('follower-import-yt')).not.toBeInTheDocument();
    expect(screen.getByTestId('follower-read-x')).toBeDisabled();
  });

  it('starts an update and says so, or says why not', async () => {
    renderPage([followersSetupMock(), readFollowersMock('sa1', [makeFollowerAccount()]), followersSetupMock(), readFollowersErrorMock('sa1', 'Already being updated.')]);
    await card();
    fireEvent.click(screen.getByTestId('follower-read-sa1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The list is being updated.', 'success'));
    fireEvent.click(screen.getByTestId('follower-read-sa1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Already being updated.', 'error'));
  });

  it('says when the page could not be read again after it', async () => {
    renderPage([followersSetupMock(), readFollowersMock('sa1', [makeFollowerAccount()]), followersSetupErrorMock('Gone away')]);
    await card();
    fireEvent.click(screen.getByTestId('follower-read-sa1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Gone away', 'error'));
  });

  it('takes a file in a dialog, and reads the page again once it is added', async () => {
    const input = { account_id: 'sa1', file_name: 'list.txt', whole_list: false, rows: [{ username: 'asha' }] };
    renderPage([followersSetupMock(), importFollowersMock(input, { found: 1, added: 1 }), followersSetupMock([makeFollowerAccount({ listed: 413 })])]);
    await card();
    fireEvent.click(screen.getByTestId('follower-import-sa1'));
    fireEvent.change(await screen.findByTestId('follower-file-input'), { target: { files: [new File(['asha'], 'list.txt')] } });
    expect(await screen.findByText('1 follower read from list.txt')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('follower-file-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('1 new, 1 in the file.', 'success'));
    await waitFor(() => expect(screen.queryByTestId('follower-file-dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('follower-account-sa1')).toHaveTextContent('413 listed here'));
  });

  it('closes the file dialog without adding anything', async () => {
    renderPage();
    await card();
    fireEvent.click(screen.getByTestId('follower-import-sa1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('follower-file-dialog')).not.toBeInTheDocument());
  });

  it('has neither for somebody who may not manage', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    renderPage();
    await card();
    expect(screen.queryByTestId('follower-read-sa1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('follower-import-sa1')).not.toBeInTheDocument();
  });

  it('is asked for when there is none', async () => {
    renderPage([followersSetupMock([])]);
    expect(await screen.findByTestId('followers-no-accounts')).toHaveTextContent('Connect a social account to see its followers here.');
    expect(screen.getByRole('link', { name: 'Open Social Accounts' })).toHaveAttribute('href', '/settings/social-accounts');
  });
});

describe('the list', () => {
  it('shows who each follower is, whether they can be messaged and why not', async () => {
    __setTableRows([
      makeFollower({ verified: true }),
      makeFollower({ id: 'f2', name: '', username: 'ravi', avatar_url: '', reach: 'BY_HAND', reason: 'NEVER_WROTE', sources: ['FILE', 'CHAT'], followers_count: null }),
      makeFollower({ id: 'f3', name: '', username: '', state: 'LEFT', reach: 'NONE', reason: 'LEFT', conversation_id: null, profile_url: '' }),
    ]);
    renderPage();
    const [asha, ravi, gone] = await screen.findAllByTestId('table-row');
    expect(within(asha).getByTestId('cell-name')).toHaveTextContent('Asha K@asha.k');
    expect(within(asha).getByLabelText('Verified')).toBeInTheDocument();
    expect(within(asha).getByTestId('cell-reach')).toHaveTextContent('From here');
    expect(within(asha).getByTestId('cell-followers_count')).toHaveTextContent('1,200');
    expect(within(ravi).getByTestId('cell-name')).toHaveTextContent('@ravi');
    expect(within(ravi).getByTestId('cell-reach')).toHaveTextContent('By hand');
    expect(within(ravi).getByTestId('cell-reach')).toHaveTextContent('Has not written to the account first');
    expect(within(ravi).getByTestId('cell-sources')).toHaveTextContent('A file, Wrote to us');
    expect(within(ravi).getByTestId('cell-followers_count')).toHaveTextContent('—');
    expect(within(gone).getByTestId('cell-name')).toHaveTextContent('No name');
    expect(within(gone).getByTestId('cell-state')).toHaveTextContent('Left');
    expect(within(gone).getByTestId('cell-account_id')).toHaveTextContent('Duncit IG');
    expect(screen.getByTestId('follower-message-f3')).toBeDisabled();
    expect(screen.queryByTestId('follower-chat-f3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('follower-profile-f3')).not.toBeInTheDocument();
    expect(screen.getByTestId('follower-profile-f1')).toHaveAttribute('href', 'https://www.instagram.com/asha.k/');
  });

  it('is filtered by network in the address, one chip a connected network with how many are listed', async () => {
    renderPage([followersSetupMock([IG, X])]);
    await card();
    const chips = within(screen.getByTestId('follower-networks')).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(['All networks (413)', 'Instagram (412)', 'X (1)']);
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true');
    expect(lastFetch()?.[3]).toEqual({ extraVariables: { platform: null, reachable: false } });

    fireEvent.click(screen.getByTestId('follower-network-X'));
    expect(screen.getByTestId('where')).toHaveTextContent('/dms/followers?network=x');
    expect(screen.getByTestId('follower-network-X')).toHaveAttribute('aria-pressed', 'true');
    expect(lastFetch()?.[3]).toEqual({ extraVariables: { platform: 'X', reachable: false } });

    fireEvent.click(screen.getByTestId('follower-network-ALL'));
    expect(screen.getByTestId('where')).toHaveTextContent('/dms/followers');
    expect(lastFetch()?.[3]).toEqual({ extraVariables: { platform: null, reachable: false } });
  });

  it('opens on the network of its address, and on every one for an address that names none', async () => {
    renderPage([followersSetupMock([IG, X])], '/dms/followers?network=instagram');
    await card();
    expect(lastFetch()?.[3]).toEqual({ extraVariables: { platform: 'INSTAGRAM', reachable: false } });
  });

  it('can be cut to who can be messaged now', async () => {
    renderPage();
    await card();
    fireEvent.click(screen.getByRole('switch', { name: 'Only who can be messaged now' }));
    await waitFor(() => expect(lastFetch()?.[3]).toEqual({ extraVariables: { platform: null, reachable: true } }));
  });

  it('opens a follower’s chat', async () => {
    __setTableRows([makeFollower()]);
    renderPage();
    fireEvent.click(await screen.findByTestId('follower-chat-f1'));
    expect(await screen.findByTestId('where')).toHaveTextContent('/dms/instagram?chat=dm1');
  });

  it('sends one follower a message and reads the list again', async () => {
    __setTableRows([makeFollower()]);
    renderPage([followersSetupMock(), sendFollowerMessageMock({ follower_id: 'f1', text: 'Hello' }), followersSetupMock([makeFollowerAccount({ reachable: 8 })])]);
    fireEvent.click(await screen.findByTestId('follower-message-f1'));
    const dialog = await screen.findByRole('dialog', { name: 'Message Asha K' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Message' }), { target: { value: 'Hello' } });
    fireEvent.click(within(dialog).getByTestId('follower-message-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Message sent.', 'success'));
    await waitFor(() => expect(screen.queryByTestId('follower-message-dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('follower-account-sa1')).toHaveTextContent('8 can be messaged now'));
  });

  it('closes a message without sending it', async () => {
    __setTableRows([makeFollower()]);
    renderPage();
    fireEvent.click(await screen.findByTestId('follower-message-f1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('follower-message-dialog')).not.toBeInTheDocument());
  });

  it('marks a follower Do not message, takes the mark off another, and says why it could not', async () => {
    __setTableRows([makeFollower(), makeFollower({ id: 'f2', do_not_message: true })]);
    renderPage([
      followersSetupMock(),
      markFollowersMock(['f1'], true),
      followersSetupMock(),
      markFollowersMock(['f2'], false),
      followersSetupMock(),
      markFollowersErrorMock(['f1'], true, 'Not saved'),
    ]);
    fireEvent.click(await screen.findByTestId('follower-mark-f1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Marked Do not message.', 'success'));
    fireEvent.click(screen.getByTestId('follower-mark-f2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Messages are allowed again.', 'success'));
    fireEvent.click(screen.getByTestId('follower-mark-f1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not saved', 'error'));
  });
});

describe('several followers', () => {
  const two = () => __setTableRows([makeFollower(), makeFollower({ id: 'f2' })]);
  const bar = () => screen.getByTestId('follower-bar');
  const tickBoth = async () => {
    fireEvent.click(await screen.findByRole('checkbox', { name: 'tick-0' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'tick-1' }));
  };

  it('are messaged together, and the ticks go once it is queued', async () => {
    two();
    renderPage([
      followersSetupMock(),
      bulkPreviewMock(['f1', 'f2'], { chosen: 2, sendable: 1, left_out: [{ reason: 'NEVER_WROTE', count: 1 }] }),
      queueFollowerMessagesMock({ follower_ids: ['f1', 'f2'], text: 'Hi {name}' }, 1),
      followersSetupMock(),
    ]);
    await screen.findAllByTestId('table-row');
    expect(bar()).toHaveTextContent('Tick followers to message several at once');
    await tickBoth();
    expect(bar()).toHaveTextContent('2 chosen');
    fireEvent.click(screen.getByTestId('follower-bulk-message'));
    const dialog = await screen.findByRole('dialog', { name: 'Message 2 followers' });
    fireEvent.change(await within(dialog).findByRole('textbox', { name: 'Message' }), { target: { value: 'Hi {name}' } });
    fireEvent.click(within(dialog).getByTestId('follower-bulk-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Queued for 1. The message log shows each one.', 'success'));
    await waitFor(() => expect(bar()).toHaveTextContent('Tick followers to message several at once'));
  });

  it('are left alone when the dialog is closed, and un-ticked by Clear', async () => {
    two();
    renderPage([followersSetupMock(), bulkPreviewMock(['f1', 'f2'], { chosen: 2, sendable: 2, left_out: [] })]);
    await tickBoth();
    fireEvent.click(screen.getByTestId('follower-bulk-message'));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('follower-bulk-dialog')).not.toBeInTheDocument());
    expect(bar()).toHaveTextContent('2 chosen');
    fireEvent.click(within(bar()).getByRole('button', { name: 'Clear' }));
    expect(bar()).toHaveTextContent('Tick followers to message several at once');
  });

  it('are un-ticked when another network is chosen', async () => {
    two();
    renderPage([followersSetupMock([IG, X])]);
    await tickBoth();
    fireEvent.click(screen.getByTestId('follower-network-X'));
    expect(bar()).toHaveTextContent('Tick followers to message several at once');
  });

  it('are marked Do not message together', async () => {
    two();
    renderPage([followersSetupMock(), markFollowersMock(['f1', 'f2'], true), followersSetupMock()]);
    await tickBoth();
    fireEvent.click(screen.getByTestId('follower-bulk-block'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Marked Do not message.', 'success'));
  });

  it.each([
    ['more are ticked than one send takes', { bulk_max: 1 }, 'At most 1 in one send'],
    ['it is off', { bulk_enabled: false }, 'Sending to several is off in Settings'],
  ])('cannot be messaged when %s', async (_why, over, words) => {
    two();
    renderPage([followersSetupMock([IG], makeFollowerSettings(over))]);
    await tickBoth();
    expect(bar()).toHaveTextContent(words);
    expect(screen.getByTestId('follower-bulk-message')).toBeDisabled();
  });

  it('are only marked by somebody who may not manage', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    two();
    renderPage();
    await tickBoth();
    expect(screen.queryByTestId('follower-bulk-message')).not.toBeInTheDocument();
    expect(screen.getByTestId('follower-bulk-block')).toBeEnabled();
  });
});

describe('the message log', () => {
  const open = (mocks: MockedResponse[] = [followersSetupMock()]) => renderPage(mocks, '/dms/followers?selectedtab=messages');

  it('says what became of each message, and why one did not go', async () => {
    __setTableRows([
      makeFollowerMessage(),
      makeFollowerMessage({ id: 'm2', status: 'FAILED', reason: 'REFUSED', error: 'Not available', way: 'BULK', batch_id: 'b1', account_name: '' }),
      makeFollowerMessage({ id: 'm3', status: 'SKIPPED', reason: 'OPTED_OUT', way: 'BY_HAND' }),
    ]);
    open();
    const [sent, failed, skipped] = await screen.findAllByTestId('table-row');
    expect(within(sent).getByTestId('cell-status')).toHaveTextContent('Sent');
    expect(within(sent).getByTestId('cell-reason')).toHaveTextContent('—');
    expect(within(sent).getByTestId('cell-way')).toHaveTextContent('From here');
    expect(within(sent).getByTestId('cell-by_name')).toHaveTextContent('Dee Em');
    expect(within(sent).getByTestId('cell-text')).toHaveTextContent('See you Sunday');
    expect(within(failed).getByTestId('cell-reason')).toHaveTextContent('The network refused it: Not available');
    expect(within(failed).getByTestId('cell-account_id')).toHaveTextContent('—');
    expect(within(skipped).getByTestId('cell-reason')).toHaveTextContent('Asked not to be messaged');
    expect(within(skipped).getByTestId('cell-way')).toHaveTextContent('By hand');
    expect(screen.queryByTestId('follower-stop-m2')).not.toBeInTheDocument();
  });

  it('stops a send after asking, and says how many it stopped', async () => {
    __setTableRows([makeFollowerMessage({ id: 'm2', status: 'QUEUED', way: 'BULK', batch_id: 'b1' })]);
    open([followersSetupMock(), cancelFollowerMessagesMock('b1', 2), cancelFollowerMessagesMock('b1', null), cancelFollowerMessagesErrorMock('b1', 'Not stopped')]);
    fireEvent.click(await screen.findByTestId('follower-stop-m2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('2 messages stopped.', 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Stop this send?', destructive: true }));
    fireEvent.click(screen.getByTestId('follower-stop-m2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('0 messages stopped.', 'success'));
    fireEvent.click(screen.getByTestId('follower-stop-m2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not stopped', 'error'));
  });

  it('stops nothing when the answer is no', async () => {
    dialogsMock.confirm.mockResolvedValue(false);
    __setTableRows([makeFollowerMessage({ id: 'm2', status: 'QUEUED', batch_id: 'b1' })]);
    open();
    fireEvent.click(await screen.findByTestId('follower-stop-m2'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalled());
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('shows its moments to the minute, in the admin’s own format', () => {
    const t = (key: string) => key;
    const formatDateTime = (value: Date | string) => String(value);
    const dated = [...getMessageColumns({ accounts: [IG], formatDateTime, onStop: vi.fn() }, t), ...getReadColumns({ accounts: [IG], formatDateTime, formatNumber: String }, t)].filter((column) => 'formatDate' in column);
    expect(dated.map((column) => [column.field, (column as { formatDate?: unknown }).formatDate])).toEqual([
      ['created_at', formatDateTime],
      ['due_at', formatDateTime],
      ['finished_at', formatDateTime],
      ['started_at', formatDateTime],
      ['finished_at', formatDateTime],
    ]);
  });
});

describe('the list updates', () => {
  it('say who asked, how each ended and what changed', async () => {
    __setTableRows([
      makeFollowerRead(),
      makeFollowerRead({ id: 'r2', source: 'FILE', status: 'PARTIAL', file_name: 'followers_1.json', by_name: null, found: 1930, skipped: 2 }),
      makeFollowerRead({ id: 'r3', status: 'FAILED', error: 'X: Client Forbidden' }),
    ]);
    renderPage([followersSetupMock()], '/dms/followers?selectedtab=reads');
    const [done, file, failed] = await screen.findAllByTestId('table-row');
    expect(within(done).getByTestId('cell-status')).toHaveTextContent('Whole list');
    expect(within(done).getByTestId('cell-added')).toHaveTextContent('2');
    expect(within(done).getByTestId('cell-by_name')).toHaveTextContent('Dee Em');
    expect(within(file).getByTestId('cell-source')).toHaveTextContent('A file: followers_1.json');
    expect(within(file).getByTestId('cell-found')).toHaveTextContent('1,930');
    expect(within(file).getByTestId('cell-by_name')).toHaveTextContent('The schedule');
    expect(within(failed).getByTestId('cell-error')).toHaveTextContent('X: Client Forbidden');
  });
});

describe('the settings', () => {
  const open = (mocks: MockedResponse[]) => renderPage(mocks, '/dms/followers?selectedtab=settings');
  const change = async () => {
    fireEvent.change(await screen.findByRole('spinbutton', { name: /Most people in one send/ }), { target: { value: '10' } });
    await waitFor(() => expect(screen.getByTestId('follower-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('follower-settings-save'));
  };

  it('are saved exactly, and start again from what the server keeps', async () => {
    const changed = makeFollowerSettings({ bulk_max: 10 });
    open([followersSetupMock(), updateFollowerSettingsMock(changed), followersSetupMock([IG], { ...changed, bulk_gap_seconds: 45 })]);
    await change();
    expect(screen.getByText('Bulk messages go out at any hour, or only between the two times you set.')).toBeInTheDocument();
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Followers settings saved.', 'success'));
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: /Seconds between two messages/ })).toHaveValue(45));
    expect(screen.getByTestId('follower-settings-save')).toBeDisabled();
  });

  it('say why the server refused, and keep what was typed', async () => {
    open([followersSetupMock(), updateFollowerSettingsErrorMock(makeFollowerSettings({ bulk_max: 10 }), 'bulk_max: too many')]);
    await change();
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('bulk_max: too many', 'error'));
    expect(screen.getByRole('spinbutton', { name: /Most people in one send/ })).toHaveValue(10);
  });

  it('are only read by somebody who may not manage', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    open([followersSetupMock()]);
    expect(await screen.findByTestId('follower-settings-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('follower-settings-save')).not.toBeInTheDocument();
  });
});
