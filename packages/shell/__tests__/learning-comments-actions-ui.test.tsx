/**
 * LearningComments, the buttons under a comment: like, share, delete your own,
 * and a moderator's remove with its reason.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningComments from '../src/learning-comments/LearningComments';
import { comment, pageOf, renderThread, sentNamed, TUTORIAL } from './helpers/commentsTestkit';
import { STAY_PENDING, type SentOperation } from './helpers/learningApollo';

const h = vi.hoisted(() => ({
  now: () => new Date('2026-12-24T12:00:00.000Z'),
  formatDateTime: (value: string) => `at ${value}`,
  confirm: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));
vi.mock('@duncit/app-settings', async (orig) => ({ ...(await orig<typeof import('@duncit/app-settings')>()), useDateFormat: () => h }));
vi.mock('@duncit/dialogs', async (orig) => ({
  ...(await orig<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifyError: h.notifyError,
  notifySuccess: h.notifySuccess,
}));

const writeText = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

const likeAnswer = (liked: boolean, count: number) => ({ toggleTutorialCommentLike: { __typename: 'TutorialCommentLikeResult', comment_id: 'a', liked, like_count: count } });
const actionsOf = async (id: string) => within(await screen.findByTestId(`comment-actions-${id}`));

describe('liking', () => {
  it('turns the like on at once, before the server answers, and keeps the server\'s count', async () => {
    const answers = { LearningCommentList: pageOf([comment('a', { like_count: 2 })]), LearningCommentLike: STAY_PENDING };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Like this comment' }));
    const liked = (await actionsOf('a')).getByRole('button', { name: 'Remove your like' });
    expect(liked).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('3 likes')).toBeInTheDocument();
  });

  it('shows the count the server settled on', async () => {
    const answers = { LearningCommentList: pageOf([comment('a', { like_count: 2 })]), LearningCommentLike: likeAnswer(true, 9) };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Like this comment' }));
    expect(await screen.findByText('9 likes')).toBeInTheDocument();
  });

  it('takes the like back and says so when the server refuses it', async () => {
    const answers = { LearningCommentList: pageOf([comment('a', { like_count: 2 })]), LearningCommentLike: new Error('offline') };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Like this comment' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save your like."));
    expect((await actionsOf('a')).getByRole('button', { name: 'Like this comment' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('2 likes')).toBeInTheDocument();
  });
});

describe('sharing', () => {
  it('copies the link to this comment, says so and shows the new share count', async () => {
    const sent: SentOperation[] = [];
    const answers = {
      LearningCommentList: pageOf([comment('a')]),
      LearningCommentShare: { recordTutorialCommentShare: { __typename: 'TutorialActivityResult', tutorial_id: TUTORIAL, count: 4 } },
    };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers, sent);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Share this comment' }));
    expect(await screen.findByText('4 shares')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/watch/${TUTORIAL}?c=a`);
    expect(h.notifySuccess).toHaveBeenCalledWith('Link to the comment copied');
    expect(sentNamed(sent, 'LearningCommentShare')[0].variables).toEqual({ comment_id: 'a' });
  });
});

describe('deleting your own comment', () => {
  const mine = (over = {}) => comment('a', { mine: true, ...over });

  it('removes it from the thread once the person confirms', async () => {
    h.confirm.mockResolvedValue(true);
    const answers = { LearningCommentList: pageOf([mine(), comment('b')]), LearningCommentDeleteMine: { deleteMyTutorialComment: true } };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Text of a')).not.toBeInTheDocument());
    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete your comment?', confirmLabel: 'Delete' }));
    expect(screen.getByText('Text of b')).toBeInTheDocument();
    expect(screen.getByText('Comment deleted')).toBeInTheDocument();
  });

  it('leaves a removed notice where a comment with replies was', async () => {
    h.confirm.mockResolvedValue(true);
    const answers = { LearningCommentList: pageOf([mine({ reply_count: 2 })]), LearningCommentDeleteMine: { deleteMyTutorialComment: true } };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('This comment was removed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View 2 replies' })).toBeInTheDocument();
  });

  it('keeps the comment when the person changes their mind', async () => {
    h.confirm.mockResolvedValue(false);
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([mine()]) }, sent);
    await userEvent.setup().click((await actionsOf('a')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(h.confirm).toHaveBeenCalled());
    expect(screen.getByText('Text of a')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentDeleteMine')).toHaveLength(0);
  });
});

describe('a moderator removing a comment', () => {
  it('is offered only to a moderator, and only on other people\'s comments', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} canModerate />, { LearningCommentList: pageOf([comment('a'), comment('b', { mine: true })]) });
    expect(within(await screen.findByTestId('comment-actions-a')).getByRole('button', { name: 'Remove as moderator' })).toBeInTheDocument();
    expect(within(screen.getByTestId('comment-actions-b')).queryByRole('button', { name: 'Remove as moderator' })).not.toBeInTheDocument();
  });

  it('is not offered to anyone else', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a')]) });
    await screen.findByText('Text of a');
    expect(screen.queryByRole('button', { name: 'Remove as moderator' })).not.toBeInTheDocument();
  });

  it('sends the reason, hides the comment and closes the dialog', async () => {
    const sent: SentOperation[] = [];
    const answers = { LearningCommentList: pageOf([comment('a')]), LearningCommentRemove: { removeTutorialComment: true } };
    renderThread(<LearningComments tutorialId={TUTORIAL} canModerate />, answers, sent);
    const user = userEvent.setup();
    await user.click((await actionsOf('a')).getByRole('button', { name: 'Remove as moderator' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove this comment?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason (optional)' }), 'Spam');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('This comment was removed')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sentNamed(sent, 'LearningCommentRemove')[0].variables).toEqual({ comment_id: 'a', reason: 'Spam' });
  });

  it('refuses a reason over the limit', async () => {
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} canModerate />, { LearningCommentList: pageOf([comment('a')]) }, sent);
    const user = userEvent.setup();
    await user.click((await actionsOf('a')).getByRole('button', { name: 'Remove as moderator' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason (optional)' }), { target: { value: 'r'.repeat(301) } });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(await within(dialog).findByText('The reason can be at most 300 characters.')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentRemove')).toHaveLength(0);
  });

  it('stays open and says so when the server refuses, and closes on Cancel', async () => {
    const answers = { LearningCommentList: pageOf([comment('a')]), LearningCommentRemove: new Error('forbidden') };
    renderThread(<LearningComments tutorialId={TUTORIAL} canModerate />, answers);
    const user = userEvent.setup();
    await user.click((await actionsOf('a')).getByRole('button', { name: 'Remove as moderator' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't remove the comment."));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Text of a')).toBeInTheDocument();
  });
});
