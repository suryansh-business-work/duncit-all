import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import {
  assignSocialCommentMock,
  audienceListOwnersMock,
  deleteSocialCommentErrorMock,
  deleteSocialCommentMock,
  makeAutomation,
  makeInboxAccount,
  makeInboxComment,
  makeInboxReply,
  makeReplyCapabilities,
  replyToSocialCommentErrorMock,
  replyToSocialCommentMock,
  setSocialCommentStatusErrorMock,
  setSocialCommentStatusMock,
  suggestSocialReplyErrorMock,
  suggestSocialReplyMock,
  suggestSocialReplyNoDataMock,
} from '../mocks';
import { SET_SOCIAL_COMMENT_STATUS, type CommentAccount, type InboxComment, type SocialReplyCapability } from '../../src/pages/inbox-page/queries';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
  useConfirm: () => dialogsMock.confirm,
}));
const userCtx = vi.hoisted(() => ({ value: null as { user: { user_id: string; roles: string[] } | null } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => userCtx.value,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import InboxDrawer from '../../src/pages/inbox-page/drawer/InboxDrawer';

const renderDrawer = (
  comment: InboxComment | null,
  mocks: MockedResponse[] = [],
  capabilities: SocialReplyCapability[] = makeReplyCapabilities(),
  accounts: CommentAccount[] = [makeInboxAccount()],
) => {
  const onChanged = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(<InboxDrawer comment={comment} capabilities={capabilities} accounts={accounts} onClose={onClose} onChanged={onChanged} />, { mocks });
  return { onChanged, onClose };
};

const box = () => screen.getByRole('textbox', { name: 'Reply' });

beforeEach(() => {
  userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_EDITOR'] } };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('InboxDrawer — the comment', () => {
  it('shows nothing while closed', () => {
    renderDrawer(null);
    expect(screen.queryByTestId('inbox-drawer')).not.toBeInTheDocument();
  });

  it('shows what was said, where, the AI’s read and the links to it', () => {
    renderDrawer(makeInboxComment({ ai_reason: 'Asks for a phone number', ai_categories: ['SPAM'], ai_severity: 'MEDIUM' }));
    const details = screen.getByTestId('inbox-comment');
    expect(screen.getByRole('heading', { level: 2, name: 'Ravi' })).toBeInTheDocument();
    expect(within(details).getByText('Instagram · Duncit Pages')).toBeInTheDocument();
    expect(within(details).getByText('Is this open to beginners?')).toBeInTheDocument();
    expect(within(details).getByText('Why the AI flagged it')).toBeInTheDocument();
    expect(within(details).getByText('Asks for a phone number')).toBeInTheDocument();
    expect(within(details).getByText('On the post: Sunday pickleball at HSR')).toBeInTheDocument();
    expect(within(details).getByText('Medium')).toBeInTheDocument();
    expect(within(details).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      'https://instagram.com/p/1/c/1',
      'https://instagram.com/p/1',
    ]);
    expect(screen.getByText('No replies yet.')).toBeInTheDocument();
  });

  it('falls back to the handle, then to Comment, and leaves out what is missing', () => {
    renderDrawer(makeInboxComment({ author_name: '', post_text: null }));
    expect(screen.getByRole('heading', { level: 2, name: 'ravi_k' })).toBeInTheDocument();
    expect(screen.queryByText(/On the post/)).not.toBeInTheDocument();
    expect(screen.queryByText('Why the AI flagged it')).not.toBeInTheDocument();
  });

  it('names a comment with no author as Comment', () => {
    renderDrawer(makeInboxComment({ author_name: null, author_handle: null }));
    expect(screen.getByRole('heading', { level: 2, name: 'Comment' })).toBeInTheDocument();
  });

  it('lists the replies, with a refused one saying why', () => {
    renderDrawer(
      makeInboxComment({
        replies: [makeInboxReply(), makeInboxReply({ at: null, text: 'Second', ok: false, error: 'token revoked', by_name: '' })],
      }),
    );
    const replies = screen.getByTestId('inbox-replies');
    expect(within(replies).getByText('Yes, beginners are welcome!')).toBeInTheDocument();
    expect(within(replies).getByText('Asha Rao · fmt:2026-10-31T10:00:00.000Z')).toBeInTheDocument();
    expect(within(replies).getByText('Not sent: token revoked')).toBeInTheDocument();
  });
});

describe('InboxDrawer — assign and status', () => {
  it('assigns the comment to the person, and has no such button once it is theirs', async () => {
    const comment = makeInboxComment();
    const mine = { ...comment, assigned_user_id: 'u1', assigned_name: 'Asha Rao' };
    const { onChanged } = renderDrawer(comment, [assignSocialCommentMock('c1', 'u1', mine)]);
    expect(screen.getByTestId('inbox-assignee')).toHaveTextContent('Nobody');
    expect(screen.queryByTestId('inbox-assign-pick')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inbox-assign-me'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Assignee saved.', 'success'));
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ assigned_user_id: 'u1' }));
  });

  it('has no Assign to me for a comment already theirs, or for nobody signed in', () => {
    renderDrawer(makeInboxComment({ assigned_user_id: 'u1', assigned_name: 'Asha Rao' }));
    expect(screen.getByTestId('inbox-assignee')).toHaveTextContent('Asha Rao');
    expect(screen.queryByTestId('inbox-assign-me')).not.toBeInTheDocument();
  });

  it('has no Assign to me when nobody is signed in', () => {
    userCtx.value = { user: null };
    renderDrawer(makeInboxComment());
    expect(screen.queryByTestId('inbox-assign-me')).not.toBeInTheDocument();
  });

  it('lets a manager pick the assignee from the portal’s people', async () => {
    userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } };
    const comment = makeInboxComment();
    renderDrawer(comment, [audienceListOwnersMock, assignSocialCommentMock('c1', 'boss', { ...comment, assigned_user_id: 'boss', assigned_name: 'Ravi Boss' })]);
    fireEvent.click(screen.getByTestId('inbox-assign-pick'));
    const dialog = await screen.findByRole('dialog', { name: 'Who works this comment?' });
    const input = within(dialog).getByRole('combobox', { name: 'Owner' });
    fireEvent.mouseDown(input);
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Ravi Boss' }));
    fireEvent.click(within(dialog).getByTestId('lead-owner-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Assignee saved.', 'success'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Who works this comment?' })).not.toBeInTheDocument());
  });

  it('says when closing a comment as spam fails, and changes nothing', async () => {
    const comment = makeInboxComment();
    const { onChanged } = renderDrawer(comment, [setSocialCommentStatusErrorMock('c1', 'SPAM', 'No such comment')]);
    fireEvent.click(screen.getByTestId('inbox-spam'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('No such comment', 'error'));
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.queryByTestId('inbox-reopen')).not.toBeInTheDocument();
  });

  it('reopens a closed comment', async () => {
    const comment = makeInboxComment({ status: 'DONE' });
    const { onChanged } = renderDrawer(comment, [setSocialCommentStatusMock('c1', 'OPEN', { ...comment, status: 'OPEN' })]);
    expect(screen.queryByTestId('inbox-done')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inbox-reopen'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'OPEN' })));
  });

  it('changes nothing when the server hands no comment back', async () => {
    const empty: MockedResponse = {
      request: { query: SET_SOCIAL_COMMENT_STATUS, variables: { id: 'c1', status: 'DONE' } },
      result: { data: { setSocialCommentStatus: null } },
    };
    const { onChanged } = renderDrawer(makeInboxComment(), [empty]);
    fireEvent.click(screen.getByTestId('inbox-done'));
    await waitFor(() => expect(screen.getByTestId('inbox-done')).not.toBeDisabled());
    expect(onChanged).not.toHaveBeenCalled();
    expect(dialogsMock.notify).not.toHaveBeenCalledWith('Status saved.', 'success');
  });
});

describe('InboxDrawer — deleting', () => {
  beforeEach(() => {
    userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } };
    dialogsMock.confirm.mockResolvedValue(true);
  });

  it('asks first, deletes the comment, says so, and hands back the comment as it now stands', async () => {
    const { onChanged } = renderDrawer(makeInboxComment(), [deleteSocialCommentMock()]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Comment deleted.', 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith({
      title: 'Delete this comment?',
      message: 'It is deleted on Instagram for everyone and cannot be brought back. A copy stays here.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', text: 'Is this open to beginners?', status: 'DONE', removed_how: 'DELETE', removed_by_name: 'Ravi Boss' }));
  });

  it('does nothing when the person thinks again', async () => {
    dialogsMock.confirm.mockResolvedValue(false);
    const { onChanged } = renderDrawer(makeInboxComment(), [deleteSocialCommentMock()]);
    fireEvent.click(screen.getByTestId('inbox-delete'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledTimes(1));
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('keeps the comment up when the network refuses, and says why', async () => {
    const { onChanged } = renderDrawer(makeInboxComment(), [deleteSocialCommentErrorMock('c1', 'The comment was not taken down')]);
    fireEvent.click(screen.getByTestId('inbox-delete'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The comment was not taken down', 'error'));
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId('inbox-delete')).toBeInTheDocument();
  });

  it('calls it Hide on a network that can only hide', async () => {
    dialogsMock.confirm.mockResolvedValue(false);
    renderDrawer(makeInboxComment({ platform: 'THREADS' }), [], makeReplyCapabilities(), [makeInboxAccount({ platform: 'THREADS', comment_removal: 'HIDE' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Hide this comment?', confirmLabel: 'Hide' })));
  });

  it('is disabled for an account without the permission, naming it', () => {
    renderDrawer(makeInboxComment({ platform: 'X' }), [], makeReplyCapabilities(), [makeInboxAccount({ platform: 'X', comment_removal: 'HIDE', comment_removal_missing_permission: 'tweet.moderate.write' })]);
    expect(screen.getByTestId('inbox-delete')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More about this' })).toBeInTheDocument();
  });

  it('is not offered to an editor', () => {
    userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_EDITOR'] } };
    renderDrawer(makeInboxComment());
    expect(screen.queryByTestId('inbox-delete')).not.toBeInTheDocument();
    expect(screen.getByTestId('inbox-done')).toBeInTheDocument();
  });

  it('only reads a comment already taken down: who, how and when, with nothing left to do to it', () => {
    renderDrawer(makeInboxComment({ status: 'DONE', removed_at: '2026-12-01T09:00:00.000Z', removed_how: 'DELETE', removed_by_name: 'Ravi Boss' }));
    expect(screen.getByTestId('inbox-removed')).toHaveTextContent('Deleted on Instagram by Ravi Boss · fmt:2026-12-01T09:00:00.000Z. The words stay here as the record.');
    expect(screen.getByText('Is this open to beginners?')).toBeInTheDocument();
    for (const id of ['inbox-work', 'inbox-delete', 'inbox-reply-form', 'inbox-reopen']) expect(screen.queryByTestId(id)).not.toBeInTheDocument();
  });

  it('leaves the name out when nobody’s is kept', () => {
    renderDrawer(makeInboxComment({ platform: 'X', status: 'DONE', removed_at: '2026-12-01T09:00:00.000Z', removed_how: 'HIDE' }));
    expect(screen.getByTestId('inbox-removed')).toHaveTextContent('Hidden on X · fmt:2026-12-01T09:00:00.000Z.');
  });
});

describe('InboxDrawer — what the automation did', () => {
  it('shows nothing when it has not looked', () => {
    renderDrawer(makeInboxComment());
    expect(screen.queryByTestId('inbox-automation')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inbox-removed')).not.toBeInTheDocument();
  });

  it('says what went out and why, leaving its words to the replies', () => {
    renderDrawer(makeInboxComment({ automation: makeAutomation() }));
    const part = screen.getByTestId('inbox-automation');
    expect(part).toHaveTextContent('AI actionAuto-repliedPositive comment');
    expect(part).not.toHaveTextContent('So glad you loved it!');
    expect(within(part).queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the words waiting for a yes, with the way to Approvals', () => {
    renderDrawer(makeInboxComment({ automation: makeAutomation({ state: 'AWAITING_APPROVAL', run_id: 'run9' }) }));
    const part = screen.getByTestId('inbox-automation');
    expect(part).toHaveTextContent('Waiting for approval');
    expect(part).toHaveTextContent('Its reply: So glad you loved it!');
    expect(within(part).getByRole('link', { name: 'Open Approvals' })).toHaveAttribute('href', '/approvals');
  });

  it('says when a scheduled one goes', () => {
    renderDrawer(makeInboxComment({ automation: makeAutomation({ action: 'DELETE', state: 'SCHEDULED', reason: 'FLAGGED', text: '', due_at: '2026-12-01T09:05:00.000Z' }) }));
    expect(screen.getByTestId('inbox-automation')).toHaveTextContent('Delete scheduledFlagged by the AIGoes out fmt:2026-12-01T09:05:00.000Z');
  });

  it('gives a failure in the network’s own words', () => {
    renderDrawer(makeInboxComment({ automation: makeAutomation({ state: 'FAILED', text: '', error: 'Instagram: Comments are off' }) }));
    expect(screen.getByTestId('inbox-automation')).toHaveTextContent('FailedInstagram: Comments are off');
  });
});

describe('InboxDrawer — answering', () => {
  it('fills the box with Claude’s draft, sends the edited reply and clears the box', async () => {
    const comment = makeInboxComment();
    const replied = { ...comment, status: 'REPLIED' as const, replies: [makeInboxReply({ text: 'Yes! See you Sunday.' })] };
    const { onChanged } = renderDrawer(comment, [suggestSocialReplyMock('c1', 'Yes!'), replyToSocialCommentMock('c1', 'Yes! See you Sunday.', replied)]);
    expect(screen.getByText('At most 2200 characters on this network.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inbox-suggest'));
    await waitFor(() => expect(box()).toHaveValue('Yes!'));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Draft ready. Edit it, then press Send.', 'success');
    fireEvent.change(box(), { target: { value: 'Yes! See you Sunday.' } });
    fireEvent.click(screen.getByTestId('inbox-send'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Reply sent.', 'success'));
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'REPLIED' }));
    await waitFor(() => expect(box()).toHaveValue(''));
  });

  it('sends brackets only once their sender says they are meant, and tells the server so', async () => {
    const comment = makeInboxComment();
    renderDrawer(comment, [replyToSocialCommentMock('c1', '[Duncit] Hi', comment, true)]);
    fireEvent.change(box(), { target: { value: '[Duncit] Hi' } });
    fireEvent.click(screen.getByTestId('inbox-send'));
    fireEvent.click(await screen.findByRole('button', { name: 'Send as written' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Reply sent.', 'success'));
  });

  it('keeps the box as it was when the draft or the send fails', async () => {
    renderDrawer(makeInboxComment(), [suggestSocialReplyErrorMock('c1', 'AI is switched off'), replyToSocialCommentErrorMock('c1', 'Hello', 'Not sent')]);
    fireEvent.click(screen.getByTestId('inbox-suggest'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('AI is switched off', 'error'));
    fireEvent.change(box(), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByTestId('inbox-send'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not sent', 'error'));
    expect(box()).toHaveValue('Hello');
  });

  it('leaves the box alone when the draft comes back empty', async () => {
    renderDrawer(makeInboxComment(), [suggestSocialReplyMock('c1', '')]);
    fireEvent.click(screen.getByTestId('inbox-suggest'));
    await waitFor(() => expect(screen.getByTestId('inbox-suggest')).not.toBeDisabled());
    expect(box()).toHaveValue('');
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('leaves the box alone when the call brings no draft back at all', async () => {
    renderDrawer(makeInboxComment(), [suggestSocialReplyNoDataMock('c1')]);
    fireEvent.click(screen.getByTestId('inbox-suggest'));
    // Let the answer arrive before checking that nothing came of it.
    await new Promise((resolve) => setTimeout(resolve, 20));
    await waitFor(() => expect(screen.getByTestId('inbox-suggest')).not.toBeDisabled());
    expect(box()).toHaveValue('');
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('disables Send on a network this integration cannot answer, naming the permission', () => {
    renderDrawer(makeInboxComment({ platform: 'FACEBOOK' }));
    expect(screen.getByTestId('inbox-send')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More about this' })).toBeInTheDocument();
    expect(screen.getByText('At most 8000 characters on this network.')).toBeInTheDocument();
  });

  it('falls back to a short limit for a network it has no word on, and to a blank permission', () => {
    renderDrawer(makeInboxComment({ platform: 'YOUTUBE' }), [], [{ platform: 'YOUTUBE', can_reply: false, missing_permission: null, max_length: 500 }]);
    expect(screen.getByTestId('inbox-send')).toBeDisabled();
  });

  it('disables Send for an account connected without the permission, naming it', () => {
    renderDrawer(makeInboxComment(), [], makeReplyCapabilities(), [makeInboxAccount({ comment_reply_missing_permission: 'instagram_manage_comments' })]);
    expect(screen.getByTestId('inbox-send')).toBeDisabled();
    fireEvent.focus(screen.getByRole('button', { name: 'More about this' }));
    expect(screen.getByTestId('inbox-suggest')).not.toBeDisabled();
  });

  it('uses the fallback limit while the capabilities are not known', () => {
    renderDrawer(makeInboxComment({ platform: 'THREADS' }), [], []);
    expect(screen.getByText('At most 280 characters on this network.')).toBeInTheDocument();
    expect(screen.getByTestId('inbox-send')).not.toBeDisabled();
  });
});
