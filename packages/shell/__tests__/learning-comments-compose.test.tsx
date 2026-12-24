/**
 * LearningComments, writing: a new comment, a reply (and what a reply to a
 * reply starts with) and editing your own, with the shared length rules.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningComments from '../src/learning-comments/LearningComments';
import { comment, pageOf, renderThread, sentNamed, TUTORIAL, wire } from './helpers/commentsTestkit';
import type { SentOperation } from './helpers/learningApollo';

const h = vi.hoisted(() => ({
  now: () => new Date('2026-12-24T12:00:00.000Z'),
  formatDateTime: (value: string) => `at ${value}`,
  notifyError: vi.fn(),
}));
vi.mock('@duncit/app-settings', async (orig) => ({ ...(await orig<typeof import('@duncit/app-settings')>()), useDateFormat: () => h }));
vi.mock('@duncit/dialogs', async (orig) => ({ ...(await orig<typeof import('@duncit/dialogs')>()), useConfirm: () => vi.fn(), notifyError: h.notifyError }));

beforeEach(() => h.notifyError.mockClear());

const composer = () => within(screen.getAllByTestId('comment-form')[0]);
const textbox = (name: string) => screen.getByRole('textbox', { name });

describe('a new comment', () => {
  it('counts the characters as they are typed, posts, clears the box and shows the comment first', async () => {
    const sent: SentOperation[] = [];
    const answers = {
      LearningCommentList: pageOf([comment('a')]),
      LearningCommentAdd: { addTutorialComment: wire(comment('n', { text: 'Hello team', mine: true })) },
    };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers, sent);
    const user = userEvent.setup();
    await screen.findByText('Text of a');
    expect(screen.getByText('0 / 1000')).toBeInTheDocument();
    await user.type(textbox('Write a comment'), 'Hello team');
    expect(screen.getByText('10 / 1000')).toBeInTheDocument();
    await user.click(composer().getByRole('button', { name: 'Comment' }));
    expect(await screen.findByText('Hello team')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentAdd')[0].variables).toEqual({ tutorial_id: TUTORIAL, text: 'Hello team', parent_id: null });
    expect(textbox('Write a comment')).toHaveValue('');
    expect(screen.getByText('Your comment was posted')).toBeInTheDocument();
    const texts = screen.getAllByText(/^(Hello team|Text of a)$/).map((node) => node.textContent);
    expect(texts).toEqual(['Hello team', 'Text of a']);
  });

  it('asks for something to be written, and sends nothing, when the box is empty', async () => {
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a')]) }, sent);
    await screen.findByText('Text of a');
    await userEvent.setup().click(composer().getByRole('button', { name: 'Comment' }));
    expect(await screen.findByText('Write something first.')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentAdd')).toHaveLength(0);
  });

  it('refuses a comment over the limit with the limit in the message', async () => {
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a')]) }, sent);
    await screen.findByText('Text of a');
    fireEvent.change(textbox('Write a comment'), { target: { value: 'x'.repeat(1001) } });
    await userEvent.setup().click(composer().getByRole('button', { name: 'Comment' }));
    expect(await screen.findByText('A comment can be at most 1000 characters.')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentAdd')).toHaveLength(0);
  });

  it('tells the person and keeps their words when the server refuses', async () => {
    const answers = { LearningCommentList: pageOf([comment('a')]), LearningCommentAdd: new Error('rate limited') };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    const user = userEvent.setup();
    await screen.findByText('Text of a');
    await user.type(textbox('Write a comment'), 'Keep me');
    await user.click(composer().getByRole('button', { name: 'Comment' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't post your comment."));
    expect(textbox('Write a comment')).toHaveValue('Keep me');
  });
});

describe('a reply', () => {
  const replyAnswers = (added: ReturnType<typeof comment>) => ({
    LearningCommentList: pageOf([comment('a', { reply_count: 0 })]),
    LearningCommentAdd: { addTutorialComment: wire(added) },
  });

  it('opens a box named for the author, sends the reply under that comment and closes the box', async () => {
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, replyAnswers(comment('r1', { parent_id: 'a', depth: 1, text: 'Thanks' })), sent);
    const user = userEvent.setup();
    await user.click(within(await screen.findByTestId('comment-actions-a')).getByRole('button', { name: 'Reply' }));
    expect(textbox('Reply to Author a')).toHaveValue('');
    await user.type(textbox('Reply to Author a'), 'Thanks');
    await user.click(within(screen.getAllByTestId('comment-form')[1]).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Reply to Author a' })).not.toBeInTheDocument());
    expect(sentNamed(sent, 'LearningCommentAdd')[0].variables).toEqual({ tutorial_id: TUTORIAL, text: 'Thanks', parent_id: 'a' });
    expect(screen.getByText('Your reply was posted')).toBeInTheDocument();
  });

  it('can be cancelled', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, replyAnswers(comment('r1')));
    const user = userEvent.setup();
    await user.click(within(await screen.findByTestId('comment-actions-a')).getByRole('button', { name: 'Reply' }));
    await user.click(within(screen.getAllByTestId('comment-form')[1]).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('textbox', { name: 'Reply to Author a' })).not.toBeInTheDocument();
  });

  it('starts with the name of the author when it answers a reply to a reply', async () => {
    const deep = comment('r2', { parent_id: 'r1', depth: 2 });
    const rows = {
      '': pageOf([comment('a', { reply_count: 1 })]),
      a: pageOf([comment('r1', { parent_id: 'a', depth: 1, reply_count: 1 })]),
      r1: pageOf([deep]),
    };
    renderThread(<LearningComments tutorialId={TUTORIAL} highlightCommentId="r2" />, { LearningCommentList: (variables) => rows[(variables.parent_id ?? '') as keyof typeof rows] });
    const user = userEvent.setup();
    await user.click(within(await screen.findByTestId('comment-actions-r2')).getByRole('button', { name: 'Reply' }));
    expect(textbox('Reply to Author r2')).toHaveValue('@Author r2 ');
  });
});

describe('editing your own comment', () => {
  const own = (over = {}) => comment('a', { mine: true, ...over });

  it('starts from the comment, saves the change and marks it edited', async () => {
    const sent: SentOperation[] = [];
    const answers = { LearningCommentList: pageOf([own()]), LearningCommentEdit: { editTutorialComment: wire(own({ text: 'Better words', edited: true })) } };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers, sent);
    const user = userEvent.setup();
    await user.click(within(await screen.findByTestId('comment-actions-a')).getByRole('button', { name: 'Edit' }));
    expect(textbox('Edit your comment')).toHaveValue('Text of a');
    await user.clear(textbox('Edit your comment'));
    await user.type(textbox('Edit your comment'), 'Better words');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Better words')).toBeInTheDocument();
    expect(screen.getByText('(edited)')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentEdit')[0].variables).toEqual({ comment_id: 'a', text: 'Better words' });
    expect(screen.queryByRole('textbox', { name: 'Edit your comment' })).not.toBeInTheDocument();
  });

  it('stays open, and says so, when the change is refused', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([own()]), LearningCommentEdit: new Error('gone') });
    const user = userEvent.setup();
    await user.click(within(await screen.findByTestId('comment-actions-a')).getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save your change."));
    expect(textbox('Edit your comment')).toBeInTheDocument();
  });

  it('can be cancelled, leaving the text as it was', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([own()]) });
    const user = userEvent.setup();
    await user.click(within(await screen.findByTestId('comment-actions-a')).getByRole('button', { name: 'Edit' }));
    await user.click(within(screen.getAllByTestId('comment-form')[1]).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Text of a')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Edit your comment' })).not.toBeInTheDocument();
  });
});
