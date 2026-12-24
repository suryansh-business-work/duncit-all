/**
 * LearningComments, the replies: opened on demand, paged, retried, and the
 * level below which a comment takes no replies of its own.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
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

const reply = (id: string, parent: string, depth = 1, over = {}) => comment(id, { parent_id: parent, depth, ...over });

/** Top level: one comment with `replies` replies; any other branch answers from `byParent`. */
const threadOf = (replies: number, byParent: (variables: Record<string, unknown>) => unknown) => ({
  LearningCommentList: (variables: Record<string, unknown>) =>
    variables.parent_id === null ? pageOf([comment('a', { reply_count: replies })]) : (byParent(variables) as ReturnType<typeof pageOf>),
});

describe('opening and closing', () => {
  it('reads the replies when opened, oldest first, and hides them again', async () => {
    const sent: SentOperation[] = [];
    renderThread(<LearningComments tutorialId={TUTORIAL} />, threadOf(2, () => pageOf([reply('r1', 'a'), reply('r2', 'a')])), sent);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View 2 replies' }));
    expect(await screen.findByText('Text of r1')).toBeInTheDocument();
    expect(screen.getByText('Text of r2')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningCommentList').at(-1)?.variables).toEqual({ tutorial_id: TUTORIAL, parent_id: 'a', sort: 'OLDEST', page: 1, page_size: 10 });
    const hide = screen.getByRole('button', { name: 'Hide replies' });
    expect(hide).toHaveAttribute('aria-expanded', 'true');
    await user.click(hide);
    expect(screen.queryByText('Text of r1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View 2 replies' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('words a single reply in the singular, and offers nothing when there are none', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: pageOf([comment('a', { reply_count: 1 }), comment('b')]) });
    expect(await screen.findByRole('button', { name: 'View 1 reply' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /View \d+ repl/ })).toHaveLength(1);
  });

  it('shows a progress bar while the replies are on their way', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} />, threadOf(1, () => STAY_PENDING));
    await userEvent.setup().click(await screen.findByRole('button', { name: 'View 1 reply' }));
    expect(await screen.findByRole('status', { name: 'Loading comments' })).toBeInTheDocument();
  });

  it('gives a reply to a reply no replies of its own', async () => {
    const rows = {
      '': pageOf([comment('a', { reply_count: 1 })]),
      a: pageOf([reply('r1', 'a', 1, { reply_count: 1 })]),
      r1: pageOf([reply('r2', 'r1', 2, { reply_count: 4 })]),
    };
    renderThread(<LearningComments tutorialId={TUTORIAL} />, { LearningCommentList: (variables) => rows[(variables.parent_id ?? '') as keyof typeof rows] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View 1 reply' }));
    await user.click(await screen.findByRole('button', { name: 'View 1 reply' }));
    expect(await screen.findByText('Text of r2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View 4 replies' })).not.toBeInTheDocument();
  });
});

describe('paging and failure', () => {
  it('adds the next page of replies under the first', async () => {
    const answers = threadOf(2, (variables) => (variables.page === 1 ? pageOf([reply('r1', 'a')], { has_more: true }) : pageOf([reply('r2', 'a')], { page: 2 })));
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View 2 replies' }));
    await user.click(await screen.findByRole('button', { name: 'Show more replies' }));
    expect(await screen.findByText('Text of r2')).toBeInTheDocument();
    expect(screen.getByText('Text of r1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more replies' })).not.toBeInTheDocument();
  });

  it('says the replies could not be read and reads them again on Try again', async () => {
    let calls = 0;
    renderThread(<LearningComments tutorialId={TUTORIAL} />, threadOf(1, () => (++calls === 1 ? new Error('offline') : pageOf([reply('r1', 'a')]))));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View 1 reply' }));
    expect(await screen.findByText("We couldn't load the comments.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Text of r1')).toBeInTheDocument();
  });

  it('keeps the replies shown when the next page fails, and tries that page again', async () => {
    let page2 = 0;
    const answers = threadOf(2, (variables) => {
      if (variables.page === 1) return pageOf([reply('r1', 'a')], { has_more: true });
      return ++page2 === 1 ? new Error('offline') : pageOf([reply('r2', 'a')], { page: 2 });
    });
    renderThread(<LearningComments tutorialId={TUTORIAL} />, answers);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View 2 replies' }));
    await user.click(await screen.findByRole('button', { name: 'Show more replies' }));
    expect(await screen.findByText("We couldn't load the comments.")).toBeInTheDocument();
    expect(screen.getByText('Text of r1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more replies' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Text of r2')).toBeInTheDocument();
  });
});

describe('a linked reply', () => {
  it('opens the replies it sits under and is marked and scrolled to', async () => {
    renderThread(<LearningComments tutorialId={TUTORIAL} highlightCommentId="r1" />, threadOf(1, () => pageOf([reply('r1', 'a')])));
    const item = (await screen.findByText('Text of r1')).closest('li');
    expect(item).toHaveAttribute('aria-current', 'true');
    expect(within(item as HTMLElement).getByText('Linked comment')).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    expect(screen.getByRole('button', { name: 'Hide replies' })).toBeInTheDocument();
  });
});
