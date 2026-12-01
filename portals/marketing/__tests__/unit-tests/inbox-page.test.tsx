import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { flush, renderWithProviders } from '../testkit';
import {
  commentSettingsMock,
  deleteSocialCommentErrorMock,
  deleteSocialCommentMock,
  dmSummaryErrorMock,
  dmSummaryMock,
  inboxCommentErrorMock,
  inboxCommentMock,
  inboxSetupErrorMock,
  inboxSetupMock,
  inboxSummaryErrorMock,
  inboxSummaryMock,
  makeAutomation,
  makeInboxAccount,
  makeInboxComment,
  makeInboxItem,
  makeInboxSummary,
  makeReplyCapabilities,
  setSocialCommentStatusMock,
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
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_EDITOR'] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import InboxPage from '../../src/pages/inbox-page';
import { inboxViewOf } from '../../src/pages/inbox-page/copy';
import { SOCIAL_INBOX_ITEMS_TABLE } from '../../src/pages/inbox-page/dm.queries';
import { SOCIAL_INBOX_COMMENT, SOCIAL_INBOX_TABLE } from '../../src/pages/inbox-page/queries';

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

const TOUR_SEEN = ['duncit.tours.completed.u1', '["marketing.inbox"]'] as const;

const renderPage = (path = '/dms/comments', mocks: MockedResponse[] = [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock()]) =>
  renderWithProviders(<></>, {
    initialEntries: [path],
    mocks,
    routes: (
      <>
        <Route path="/dms/comments" element={<InboxPage />} />
        <Route path="/dms/:network" element={<Where />} />
      </>
    ),
  });

const lastFetchCall = () => tableMock.useApolloTableFetch.mock.calls.at(-1);

beforeEach(() => {
  userCtx.roles = ['MARKETING_EDITOR'];
  dialogsMock.confirm.mockResolvedValue(true);
  localStorage.setItem(...TOUR_SEEN);
  __setTableRows([]);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('InboxPage — the All tab', () => {
  it('opens on everything with its intro, the four tabs, the cards counting comments and DMs together, and the mixed queue', async () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Comments' })).toBeInTheDocument();
    expect(screen.getByText('Every comment and Threads reply from every connected account, in one queue, with the direct messages listed beside them.')).toBeInTheDocument();
    expect(within(screen.getByTestId('page-intro')).getByText(/Open one to assign it/)).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['All', 'Comments', 'Threads replies']);
    expect(screen.getByRole('tab', { name: 'All', selected: true })).toBeInTheDocument();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nothing here. New comments and DMs arrive as they are written.');
    expect(lastFetchCall()).toEqual([expect.anything(), SOCIAL_INBOX_ITEMS_TABLE, 'socialInboxItemsTable', { extraVariables: { view: 'ALL' } }, ['ALL']]);
    await waitFor(() => expect(screen.getByTestId('inbox-card-OPEN')).toHaveTextContent('16'));
    expect(screen.getByTestId('inbox-card-FLAGGED')).toHaveTextContent('4');
    expect(screen.getByTestId('inbox-card-UNASSIGNED')).toHaveTextContent('7');
    expect(screen.getByTestId('inbox-card-MINE')).toHaveTextContent('3');
    expect(screen.getByTestId('inbox-card-FLAGGED').querySelector('a')).toHaveAttribute('href', '/dms/comments?channel=all&view=FLAGGED');
  });

  it('shows each row’s kind, author and status', async () => {
    __setTableRows([makeInboxItem(), makeInboxItem({ id: 'c1', kind: 'THREADS_REPLY', platform: 'THREADS', author: '', status: 'REPLIED', assigned_name: 'Asha Rao' })]);
    renderPage();
    const [dm, reply] = await screen.findAllByTestId('table-row');
    expect(within(dm).getByTestId('cell-kind')).toHaveTextContent('DM');
    expect(within(dm).getByTestId('cell-text')).toHaveTextContent('Is Sunday full?Asha K');
    expect(within(dm).getByTestId('cell-assigned_name')).toHaveTextContent('Nobody');
    expect(within(reply).getByTestId('cell-kind')).toHaveTextContent('Threads reply');
    expect(within(reply).getByTestId('cell-text')).toHaveTextContent('Unknown');
    expect(within(reply).getByTestId('cell-status')).toHaveTextContent('Replied');
    expect(within(reply).getByTestId('cell-assigned_name')).toHaveTextContent('Asha Rao');
  });

  it('opens a DM row in its network’s chat', async () => {
    __setTableRows([makeInboxItem({ platform: 'FACEBOOK' })]);
    renderPage('/dms/comments', [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    expect(await screen.findByTestId('where')).toHaveTextContent('/dms/facebook?chat=dm1');
  });

  it('opens a comment row by reading the comment first', async () => {
    __setTableRows([makeInboxItem({ id: 'c1', kind: 'COMMENT' })]);
    renderPage('/dms/comments', [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock(), inboxCommentMock(makeInboxComment())]);
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    const drawer = await screen.findByTestId('inbox-drawer');
    expect(within(drawer).getByRole('heading', { level: 2, name: 'Ravi' })).toBeInTheDocument();
  });

  it('says so when a comment row cannot be read', async () => {
    __setTableRows([makeInboxItem({ id: 'gone', kind: 'COMMENT' })]);
    renderPage('/dms/comments', [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock(), inboxCommentErrorMock('gone', 'Comment not found')]);
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Comment not found', 'error'));
    expect(screen.queryByTestId('inbox-drawer')).not.toBeInTheDocument();
  });

  it('does nothing for a comment row that comes back empty', async () => {
    __setTableRows([makeInboxItem({ id: 'c1', kind: 'COMMENT' })]);
    renderPage('/dms/comments', [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock(), { request: { query: SOCIAL_INBOX_COMMENT, variables: { id: 'c1' } }, result: { data: { socialInboxComment: null } } }]);
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    await act(flush);
    await act(flush);
    expect(screen.queryByTestId('inbox-drawer')).not.toBeInTheDocument();
  });

  it('says so when the counts or the setup cannot be read', async () => {
    renderPage('/dms/comments', [inboxSummaryErrorMock('Counts down'), dmSummaryMock(), inboxSetupErrorMock('Setup down')]);
    expect(await screen.findByText('Counts down')).toBeInTheDocument();
    expect(await screen.findByText('Setup down')).toBeInTheDocument();
    expect(screen.getByTestId('inbox-card-OPEN')).toHaveTextContent('—');
  });
});

describe('InboxPage — the other tabs', () => {
  it('reads comments and DM counts again after an action on the All tab, and says when they cannot be read', async () => {
    __setTableRows([makeInboxItem({ id: 'c1', kind: 'COMMENT' })]);
    const comment = makeInboxComment();
    renderPage('/dms/comments', [
      inboxSummaryMock(),
      dmSummaryMock(),
      inboxSetupMock(),
      inboxCommentMock(comment),
      setSocialCommentStatusMock('c1', 'DONE', { ...comment, status: 'DONE' }),
      inboxSummaryMock(makeInboxSummary({ open: 20 })),
      dmSummaryErrorMock('DM counts down'),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    fireEvent.click(await within(await screen.findByTestId('inbox-drawer')).findByTestId('inbox-done'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('DM counts down', 'error'));
  });

  it('renders every comment column on the Comments tab, asking for every network but Threads', async () => {
    __setTableRows([
      makeInboxComment({ ai_severity: 'HIGH', ai_sentiment: 'NEGATIVE', assigned_name: 'Asha Rao', status: 'REPLIED' }),
      makeInboxComment({ id: 'c2', author_name: '', author_handle: '', post_text: null, ai_sentiment: null, platform: 'X' }),
    ]);
    renderPage('/dms/comments?channel=comments');
    const [full, sparse] = await screen.findAllByTestId('table-row');
    expect(lastFetchCall()).toEqual([expect.anything(), SOCIAL_INBOX_TABLE, 'socialInboxTable', { extraVariables: { view: 'ALL', channel: 'COMMENTS' } }, ['ALL', 'COMMENTS']]);
    expect(within(full).getByTestId('cell-text')).toHaveTextContent('Is this open to beginners?Sunday pickleball at HSR');
    expect(within(full).getByTestId('cell-platform')).toHaveTextContent('Instagram');
    expect(within(full).getByTestId('cell-account_id')).toHaveTextContent('Duncit Pages');
    expect(within(full).getByTestId('cell-author_name')).toHaveTextContent('Ravi');
    expect(within(full).getByTestId('cell-ai_sentiment')).toHaveTextContent('Negative');
    expect(within(full).getByTestId('cell-ai_severity')).toHaveTextContent('High');
    expect(within(full).getByTestId('cell-status')).toHaveTextContent('Replied');
    expect(within(full).getByTestId('cell-assigned_user_id')).toHaveTextContent('Asha Rao');
    expect(within(sparse).getByTestId('cell-author_name')).toHaveTextContent('Unknown');
    expect(within(sparse).getByTestId('cell-assigned_user_id')).toHaveTextContent('Nobody');
    expect(within(sparse).getByTestId('cell-ai_sentiment')).toHaveTextContent('Not read yet');
    expect(within(sparse).getByTestId('cell-automation_state')).toHaveTextContent('—');
  });

  it('shows how the AI read each comment and what came of it, and that one was taken down', async () => {
    __setTableRows([
      makeInboxComment({ ai_sentiment: 'NEGATIVE', ai_reason: 'Selling followers', status: 'DONE', removed_at: '2026-12-01T09:00:00.000Z', removed_how: 'DELETE', automation: makeAutomation({ action: 'DELETE', reason: 'FLAGGED', text: '' }) }),
      makeInboxComment({ id: 'c2', ai_sentiment: 'POSITIVE', automation: makeAutomation({ state: 'FAILED', error: 'Comments are off' }) }),
    ]);
    renderPage('/dms/comments?channel=comments');
    const [down, failed] = await screen.findAllByTestId('table-row');
    expect(within(down).getByTestId('cell-ai_sentiment')).toHaveTextContent('Selling followers');
    expect(within(down).getByTestId('cell-automation_state')).toHaveTextContent('Auto-deletedFlagged by the AI');
    expect(within(down).getByTestId('cell-status')).toHaveTextContent('Deleted');
    expect(within(failed).getByTestId('cell-ai_sentiment')).toHaveTextContent('Positive');
    expect(within(failed).getByTestId('cell-automation_state')).toHaveTextContent('FailedComments are off');
  });

  it('asks for Threads replies on their own on the Threads tab, and a pressed tab changes the queue', async () => {
    renderPage('/dms/comments?channel=threads');
    await screen.findByTestId('table-empty');
    expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'ALL', channel: 'THREADS_REPLIES' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Comments' }));
    await waitFor(() => expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'ALL', channel: 'COMMENTS' } }));
    await act(flush);
  });

  it('pins the view the URL names and toggles between everything and open, on the same tab', async () => {
    renderPage('/dms/comments?channel=comments&view=FLAGGED');
    await screen.findByTestId('table-empty');
    expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'FLAGGED', channel: 'COMMENTS' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    await waitFor(() => expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'ALL', channel: 'COMMENTS' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Show open only' }));
    await waitFor(() => expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'OPEN', channel: 'COMMENTS' } }));
    await act(flush);
  });

  it('shows everything when the URL names no view, and offers open items only from there and back', async () => {
    renderPage('/dms/comments?channel=all');
    await screen.findByTestId('table-empty');
    expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'ALL' } });
    expect(screen.queryByRole('button', { name: 'Show everything' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show open only' }));
    await waitFor(() => expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'OPEN' } }));
    // The tab stays the same; only the slice changes.
    expect(screen.getByRole('tab', { name: 'All', selected: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    await waitFor(() => expect(lastFetchCall()?.[3]).toEqual({ extraVariables: { view: 'ALL' } }));
    await act(flush);
  });

  it('reads an unknown or missing view as everything, and keeps the views a card links to', () => {
    expect(inboxViewOf(new URLSearchParams('view=NOPE'))).toBe('ALL');
    expect(inboxViewOf(new URLSearchParams(''))).toBe('ALL');
    for (const view of ['OPEN', 'FLAGGED', 'UNASSIGNED', 'MINE', 'ALL']) {
      expect(inboxViewOf(new URLSearchParams(`view=${view}`))).toBe(view);
    }
  });

  it('opens a comment in the drawer, refreshes the queue and the counts after an action, and closes', async () => {
    const comment = makeInboxComment();
    __setTableRows([comment]);
    renderPage('/dms/comments?channel=comments', [
      inboxSummaryMock(),
      inboxSetupMock(),
      setSocialCommentStatusMock('c1', 'DONE', { ...comment, status: 'DONE' }),
      inboxSummaryErrorMock('Counts down'),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    const drawer = await screen.findByTestId('inbox-drawer');
    expect(within(drawer).getByRole('heading', { level: 2, name: 'Ravi' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('inbox-card-OPEN')).toHaveTextContent('12'));
    fireEvent.click(within(drawer).getByTestId('inbox-done'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Status saved.', 'success'));
    expect(await within(drawer).findByTestId('inbox-reopen')).toBeInTheDocument();
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Counts down', 'error'));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('inbox-drawer')).not.toBeInTheDocument());
  });
});

describe('InboxPage — row actions', () => {
  const setup = (accounts = [makeInboxAccount()]) => [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock(makeReplyCapabilities(), accounts)];

  it('deletes a comment from its row after asking, and reads the queue and the counts again', async () => {
    userCtx.roles = ['MARKETING_MANAGER'];
    __setTableRows([makeInboxComment()]);
    renderPage('/dms/comments?channel=comments', [...setup(), deleteSocialCommentMock(), inboxSummaryErrorMock('Counts down')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Comment deleted.', 'success'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Counts down', 'error'));
  });

  it('says why a comment stays up when the network refuses', async () => {
    userCtx.roles = ['CITY_ADMIN'];
    __setTableRows([makeInboxItem({ id: 'c1', kind: 'COMMENT' })]);
    renderPage('/dms/comments', [...setup(), deleteSocialCommentErrorMock('c1', 'Not taken down')]);
    fireEvent.click(await screen.findByTestId('comment-delete-c1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not taken down', 'error'));
  });

  it('says so when the question itself cannot be asked', async () => {
    userCtx.roles = ['SUPER_ADMIN'];
    dialogsMock.confirm.mockRejectedValue(new Error('No dialog'));
    __setTableRows([makeInboxComment()]);
    renderPage('/dms/comments?channel=comments', setup());
    fireEvent.click(await screen.findByTestId('comment-delete-c1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('No dialog', 'error'));
  });

  it('opens the comment from its Reply, and has neither action on a DM nor Reply on one already down', async () => {
    userCtx.roles = ['MARKETING_MANAGER'];
    __setTableRows([
      makeInboxItem({ id: 'c1', kind: 'COMMENT' }),
      makeInboxItem({ id: 'dm1' }),
      makeInboxItem({ id: 'c2', kind: 'COMMENT', status: 'DONE', removed_at: '2026-12-01T09:00:00.000Z', removed_how: 'DELETE' }),
    ]);
    renderPage('/dms/comments', [...setup(), inboxCommentMock(makeInboxComment())]);
    const [comment, dm, down] = await screen.findAllByTestId('table-row');
    expect(within(dm).queryByTestId('comment-delete-dm1')).not.toBeInTheDocument();
    expect(within(dm).queryByTestId('comment-reply-dm1')).not.toBeInTheDocument();
    expect(within(down).queryByTestId('comment-reply-c2')).not.toBeInTheDocument();
    expect(within(down).getByRole('button', { name: 'It was already taken down.' })).toBeDisabled();
    fireEvent.click(within(comment).getByTestId('comment-reply-c1'));
    expect(await screen.findByTestId('inbox-drawer')).toBeInTheDocument();
  });

  it('names the permission an account lacks, and offers an editor no Delete', async () => {
    userCtx.roles = ['MARKETING_MANAGER'];
    __setTableRows([makeInboxComment({ platform: 'X' })]);
    const accounts = [makeInboxAccount({ platform: 'X', comment_removal: 'HIDE', comment_removal_missing_permission: 'tweet.moderate.write' })];
    const { unmount } = renderPage('/dms/comments?channel=comments', setup(accounts));
    expect(await screen.findByRole('button', { name: 'Taking a comment down on X needs the tweet.moderate.write permission. Add it to the app and reconnect the account.' })).toBeDisabled();
    unmount();
    userCtx.roles = ['MARKETING_EDITOR'];
    renderPage('/dms/comments?channel=comments', setup());
    expect(await screen.findByTestId('comment-reply-c1')).toBeInTheDocument();
    expect(screen.queryByTestId('comment-delete-c1')).not.toBeInTheDocument();
  });
});

describe('InboxPage — Settings', () => {
  it('says whether the automation is on, and opens and closes its settings', async () => {
    renderPage('/dms/comments', [inboxSummaryMock(), dmSummaryMock(), inboxSetupMock(makeReplyCapabilities(), [makeInboxAccount()], true), commentSettingsMock()]);
    expect(await screen.findByTestId('inbox-automation-state')).toHaveTextContent('Automation on');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const dialog = await screen.findByRole('dialog', { name: /Comment settings/ });
    expect(await within(dialog).findByTestId('comment-settings-form')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says it is off, and nothing while that is not known', async () => {
    const { unmount } = renderPage();
    expect(screen.queryByTestId('inbox-automation-state')).not.toBeInTheDocument();
    expect(await screen.findByTestId('inbox-automation-state')).toHaveTextContent('Automation off');
    unmount();
  });
});

describe('InboxPage — the intro', () => {
  it('can be closed with its × button, and stays closed on the next visit', async () => {
    const { unmount } = renderPage();
    const intro = screen.getByTestId('page-intro');
    expect(within(intro).getByText('Work through what people write under Duncit’s posts: read it, hand it to someone, answer it, close it.')).toBeInTheDocument();
    fireEvent.click(within(intro).getByRole('button', { name: 'Hide this note' }));
    expect(screen.queryByTestId('page-intro')).not.toBeInTheDocument();
    await act(flush);
    unmount();
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Comments' })).toBeInTheDocument();
    expect(screen.queryByTestId('page-intro')).not.toBeInTheDocument();
    await act(flush);
  });
});

