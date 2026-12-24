/**
 * The pure rules under the comment thread: the shared link, the "@name" a reply
 * to a reply starts with, how old a comment reads, the optimistic like and the
 * search for a linked comment through pages and reply lists.
 */
import { describe, expect, it, vi } from 'vitest';
import { asRemoved, commentAge, commentShareLink, initialOf, locateComment, replyDraft, withLikeFlipped } from '../src/learning-comments/commentLogic';
import type { LearningCommentPage, LoadBranchPage } from '../src/learning-comments/types';
import { comment } from './helpers/commentsTestkit';

const NOW = new Date('2026-12-24T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('commentShareLink', () => {
  it('points at the video watch page with the comment id, both encoded', () => {
    expect(commentShareLink('https://learning.duncit.com', 'tut1', 'c9')).toBe('https://learning.duncit.com/watch/tut1?c=c9');
    expect(commentShareLink('https://x.test', 'a/b', 'c 1')).toBe('https://x.test/watch/a%2Fb?c=c%201');
  });
});

describe('replyDraft', () => {
  it('starts empty for a reply to a comment or to a reply, and with "@name " for a reply to a reply', () => {
    expect(replyDraft({ depth: 0, author_name: 'Asha' })).toBe('');
    expect(replyDraft({ depth: 1, author_name: 'Asha' })).toBe('');
    expect(replyDraft({ depth: 2, author_name: 'Asha Rao' })).toBe('@Asha Rao ');
  });
});

describe('initialOf', () => {
  it('is the first letter, upper case, ignoring leading spaces', () => {
    expect(initialOf('  asha')).toBe('A');
    expect(initialOf('')).toBe('');
  });
});

describe('commentAge', () => {
  it.each([
    [0, { key: 'timeNow', count: 0 }],
    [59_000, { key: 'timeNow', count: 0 }],
    [MINUTE, { key: 'timeMinutes', count: 1 }],
    [59 * MINUTE, { key: 'timeMinutes', count: 59 }],
    [HOUR, { key: 'timeHours', count: 1 }],
    [23 * HOUR + 59 * MINUTE, { key: 'timeHours', count: 23 }],
    [DAY, { key: 'timeDays', count: 1 }],
    [3 * DAY + 5 * HOUR, { key: 'timeDays', count: 3 }],
  ])('reads %i ms as %o', (elapsed, expected) => {
    expect(commentAge(NOW, ago(elapsed))).toEqual(expected);
  });
});

describe('withLikeFlipped', () => {
  it('adds the like and marks it mine, or takes it back', () => {
    expect(withLikeFlipped(comment('a', { like_count: 2 }))).toMatchObject({ liked_by_me: true, like_count: 3 });
    expect(withLikeFlipped(comment('a', { like_count: 3, liked_by_me: true }))).toMatchObject({ liked_by_me: false, like_count: 2 });
  });

  it('never goes below zero, even from a count that was stale', () => {
    expect(withLikeFlipped(comment('a', { like_count: 0, liked_by_me: true })).like_count).toBe(0);
  });
});

describe('asRemoved', () => {
  it('empties the text and drops the edited mark but keeps the rest', () => {
    const removed = asRemoved(comment('a', { text: 'Hello', edited: true, reply_count: 2 }));
    expect(removed).toMatchObject({ id: 'a', removed: true, text: '', edited: false, reply_count: 2 });
  });
});

describe('locateComment', () => {
  const page = (rows: ReturnType<typeof comment>[], hasMore = false): LearningCommentPage => ({ rows, total: rows.length, page: 1, page_size: 20, has_more: hasMore });
  const loader = (pages: Record<string, LearningCommentPage>) =>
    vi.fn<LoadBranchPage>(async (key, number) => pages[`${key}:${number}`] ?? page([]));

  it('finds a comment on the first page of the top level', async () => {
    const load = loader({ ':1': page([comment('a'), comment('t')]) });
    await expect(locateComment('t', load)).resolves.toEqual(['']);
    expect(load.mock.calls).toEqual([['', 1]]);
  });

  it('opens the replies of the comment it sits under', async () => {
    const load = loader({ ':1': page([comment('a', { reply_count: 2 })]), 'a:1': page([comment('t', { parent_id: 'a', depth: 1 })]) });
    await expect(locateComment('t', load)).resolves.toEqual(['', 'a']);
    expect(load.mock.calls).toEqual([['', 1], ['a', 1]]);
  });

  it('follows a reply to a reply down two levels', async () => {
    const load = loader({
      ':1': page([comment('a', { reply_count: 1 })]),
      'a:1': page([comment('b', { depth: 1, parent_id: 'a', reply_count: 1 })]),
      'b:1': page([comment('t', { depth: 2, parent_id: 'b' })]),
    });
    await expect(locateComment('t', load)).resolves.toEqual(['', 'a', 'b']);
  });

  it('reads the next page while a branch has more', async () => {
    const load = loader({ ':1': page([comment('a')], true), ':2': page([comment('t')]) });
    await expect(locateComment('t', load)).resolves.toEqual(['']);
    expect(load.mock.calls).toEqual([['', 1], ['', 2]]);
  });

  it('gives up with null when the comment is nowhere', async () => {
    const load = loader({ ':1': page([comment('a', { reply_count: 1 })]), 'a:1': page([comment('b', { depth: 1 })]) });
    await expect(locateComment('t', load)).resolves.toBeNull();
    expect(load.mock.calls).toEqual([['', 1], ['a', 1]]);
  });

  it('reads at most five pages of the top level', async () => {
    const load = vi.fn<LoadBranchPage>(async () => page([comment('a')], true));
    await expect(locateComment('t', load)).resolves.toBeNull();
    expect(load).toHaveBeenCalledTimes(5);
  });

  it('reads at most three pages of one comment\'s replies', async () => {
    const load = vi.fn<LoadBranchPage>(async (key) => (key === '' ? page([comment('a', { reply_count: 9 })]) : page([comment('r', { depth: 1 })], true)));
    await expect(locateComment('t', load)).resolves.toBeNull();
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('stops after 25 requests however many branches wait', async () => {
    const crowd = Array.from({ length: 30 }, (_, index) => comment(`c${index}`, { reply_count: 1 }));
    const load = vi.fn<LoadBranchPage>(async (key) => (key === '' ? page(crowd) : page([])));
    await expect(locateComment('t', load)).resolves.toBeNull();
    expect(load).toHaveBeenCalledTimes(25);
  });

  it('lets a failed read end the search', async () => {
    const load = vi.fn<LoadBranchPage>().mockRejectedValue(new Error('offline'));
    await expect(locateComment('t', load)).rejects.toThrow('offline');
  });
});
