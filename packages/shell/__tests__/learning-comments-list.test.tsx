/**
 * LearningComments, the top level: what the thread shows for each state of the
 * read, the order and paging controls, the count in the header and a linked comment.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningComments from '../src/learning-comments/LearningComments';
import { comment, pageOf, renderThread, sentNamed, TUTORIAL } from './helpers/commentsTestkit';
import { STAY_PENDING, type SentOperation } from './helpers/learningApollo';

const h = vi.hoisted(() => ({ now: () => new Date('2026-12-24T12:00:00.000Z'), formatDateTime: (value: string) => `at ${value}` }));
vi.mock('@duncit/app-settings', async (orig) => ({ ...(await orig<typeof import('@duncit/app-settings')>()), useDateFormat: () => h }));
vi.mock('@duncit/dialogs', async (orig) => ({ ...(await orig<typeof import('@duncit/dialogs')>()), useConfirm: () => vi.fn() }));

const scrollIntoView = vi.fn();
beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

const lastList = (sent: SentOperation[]) => sentNamed(sent, 'LearningCommentList').at(-1)?.variables;

describe('the states of the read', () => {
  it('shows a progress bar while the first page is on its way', () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: STAY_PENDING });
    expect(screen.getByRole('status', { name: 'Loading comments' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /comment/ })).not.toBeInTheDocument();
  });

  it('invites the first comment when there are none, and counts zero', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([]) });
    expect(await screen.findByText('No comments yet. Start the conversation.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '0 comments' })).toBeInTheDocument();
  });

  it('says the read failed and reads again on Try again', async () => {
    let calls = 0;
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: () => (++calls === 1 ? new Error('offline') : pageOf([comment('a')])) });
    expect(await screen.findByText("We couldn't load the comments.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Text of a')).toBeInTheDocument();
    expect(screen.queryByText("We couldn't load the comments.")).not.toBeInTheDocument();
  });
});

describe('a comment as listed', () => {
  it('shows who wrote it, when, whether it was edited, and its counts in words', async () => {
    const rows = [comment('a', { mine: true, edited: true, like_count: 3, share_count: 1 }), comment('b')];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf(rows) });
    expect(await screen.findByText('Text of a')).toBeInTheDocument();
    expect(screen.getByText('Author a (You)')).toBeInTheDocument();
    expect(screen.getByText('Author b')).toBeInTheDocument();
    expect(screen.getAllByText('5 min ago')[0]).toHaveAttribute('title', 'at 2026-12-24T11:55:00.000Z');
    expect(screen.getByText('(edited)')).toBeInTheDocument();
    expect(screen.getByText('3 likes')).toBeInTheDocument();
    expect(screen.getByText('1 share')).toBeInTheDocument();
  });

  it('puts a notice where a removed comment was, with no actions', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a', { removed: true, text: '' })]) });
    expect(await screen.findByText('This comment was removed')).toBeInTheDocument();
    expect(screen.queryByTestId('comment-actions-a')).not.toBeInTheDocument();
  });
});

describe('the count in the header', () => {
  it('counts the top-level comments it has read when the page gives no count', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a'), comment('b')], { total: 2 }) });
    expect(await screen.findByRole('img', { name: '2 comments' })).toBeInTheDocument();
  });

  it('shows the live count of the video, replies included, when the page gives it', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} commentCount={1} />, { LearningCommentList: STAY_PENDING });
    expect(screen.getByRole('img', { name: '1 comment' })).toBeInTheDocument();
  });
});

describe('order and paging', () => {
  it('reads the thread again in the order chosen, and not again for the order already shown', async () => {
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a')]) }, sent);
    const user = userEvent.setup();
    await screen.findByText('Text of a');
    await user.click(screen.getByRole('button', { name: 'Newest' }));
    await waitFor(() => expect(lastList(sent)?.sort).toBe('NEWEST'));
    expect(lastList(sent)).toMatchObject({ page: 1, parent_id: null });
    const reads = sentNamed(sent, 'LearningCommentList').length;
    await user.click(screen.getByRole('button', { name: 'Newest' }));
    expect(sentNamed(sent, 'LearningCommentList')).toHaveLength(reads);
  });

  it('adds the next page under the first when asked', async () => {
    const sent: SentOperation[] = [];
    const answers = { LearningCommentList: (variables: Record<string, unknown>) => (variables.page === 1 ? pageOf([comment('a')], { has_more: true }) : pageOf([comment('b')], { page: 2 })) };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers, sent);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Show more comments' }));
    expect(await screen.findByText('Text of b')).toBeInTheDocument();
    expect(screen.getByText('Text of a')).toBeInTheDocument();
    expect(lastList(sent)?.page).toBe(2);
    expect(screen.queryByRole('button', { name: 'Show more comments' })).not.toBeInTheDocument();
  });

  it('keeps what is shown and says so when the next page cannot be read', async () => {
    const answers = { LearningCommentList: (variables: Record<string, unknown>) => (variables.page === 1 ? pageOf([comment('a')], { has_more: true }) : new Error('offline')) };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Show more comments' }));
    expect(await screen.findByText("We couldn't load the comments.")).toBeInTheDocument();
    expect(screen.getByText('Text of a')).toBeInTheDocument();
  });
});

describe('a linked comment', () => {
  it('is marked, announced and scrolled to', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} highlightCommentId="b" />, { LearningCommentList: pageOf([comment('a'), comment('b')]) });
    await waitFor(() => expect(document.getElementById('comment-b')).toHaveAttribute('aria-current', 'true'));
    expect(document.getElementById('comment-a')).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Linked comment')).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  });

  it('is left alone when it is not in the thread', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} highlightCommentId="ghost" />, { LearningCommentList: pageOf([comment('a')]) });
    expect(await screen.findByText('Text of a')).toBeInTheDocument();
    expect(screen.queryByText('Linked comment')).not.toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
