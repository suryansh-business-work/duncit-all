/**
 * The thread's state machine: reading branches page by page, a comment added,
 * changed or dropped, and which reply lists are open.
 */
import { describe, expect, it } from 'vitest';
import { commentsOf, emptyThread, threadReducer, type Branch, type ThreadAction, type ThreadState } from '../src/learning-comments/thread';
import type { LearningCommentItem, LearningCommentPage } from '../src/learning-comments/types';
import { comment } from './helpers/commentsTestkit';

const page = (rows: LearningCommentItem[], over: Partial<LearningCommentPage> = {}): LearningCommentPage => ({
  rows,
  total: rows.length,
  page: 1,
  page_size: 20,
  has_more: false,
  ...over,
});

const run = (actions: ThreadAction[], from: ThreadState = emptyThread()) => actions.reduce(threadReducer, from);
const loaded = (key: string, rows: LearningCommentItem[], over: Partial<LearningCommentPage> = {}): ThreadAction => ({ type: 'loaded', key, result: page(rows, over) });

describe('reading a branch', () => {
  it('marks a first read as loading, on a branch that does not exist yet', () => {
    const state = run([{ type: 'loading', key: '', page: 1 }]);
    expect(state.branches['']).toEqual<Branch>({ ids: [], page: 0, hasMore: false, total: 0, status: 'loading', more: 'idle' });
  });

  it('marks a later page as loading more without touching the first', () => {
    const state = run([loaded('', [comment('a')], { has_more: true }), { type: 'loading', key: '', page: 2 }]);
    expect(state.branches['']).toMatchObject({ status: 'ready', more: 'loading', ids: ['a'] });
  });

  it('keeps what was read when a first read starts again', () => {
    const state = run([loaded('', [comment('a')]), { type: 'loading', key: '', page: 1 }]);
    expect(state.branches['']).toMatchObject({ status: 'loading', ids: ['a'] });
  });

  it('stores the rows, the paging and the comments by id', () => {
    const state = run([loaded('', [comment('a'), comment('b')], { total: 7, has_more: true })]);
    expect(state.branches['']).toEqual<Branch>({ ids: ['a', 'b'], page: 1, hasMore: true, total: 7, status: 'ready', more: 'idle' });
    expect(Object.keys(state.byId)).toEqual(['a', 'b']);
  });

  it('adds a later page after the rows, each comment once', () => {
    const state = run([loaded('', [comment('a'), comment('b')]), loaded('', [comment('b'), comment('c')], { page: 2 })]);
    expect(state.branches[''].ids).toEqual(['a', 'b', 'c']);
    expect(state.branches[''].page).toBe(2);
  });

  it('starts again from page one when it is read again', () => {
    const state = run([loaded('', [comment('a'), comment('b')]), loaded('', [comment('c')])]);
    expect(state.branches[''].ids).toEqual(['c']);
  });

  it('notes a refused first read, and a refused later page, on a branch that was never started too', () => {
    expect(run([{ type: 'failed', key: 'x', page: 1 }]).branches.x).toMatchObject({ status: 'error', more: 'idle' });
    const second = run([loaded('', [comment('a')], { has_more: true }), { type: 'failed', key: '', page: 2 }]);
    expect(second.branches['']).toMatchObject({ status: 'ready', more: 'error' });
    expect(run([{ type: 'failed', key: 'y', page: 3 }]).branches.y).toMatchObject({ status: 'loading', more: 'error' });
  });

  it('forgets everything on reset', () => {
    expect(run([loaded('', [comment('a')]), { type: 'reset' }])).toEqual(emptyThread());
  });
});

describe('changing a comment', () => {
  it('merges a patch into the comment', () => {
    const state = run([loaded('', [comment('a', { like_count: 1 })]), { type: 'patch', id: 'a', patch: { like_count: 2, liked_by_me: true } }]);
    expect(state.byId.a).toMatchObject({ like_count: 2, liked_by_me: true, text: 'Text of a' });
  });

  it('ignores a patch for a comment it never read', () => {
    const state = emptyThread();
    expect(threadReducer(state, { type: 'patch', id: 'ghost', patch: { like_count: 5 } })).toBe(state);
  });
});

describe('adding a comment', () => {
  it('puts a new top-level comment first, counts it and opens nothing else', () => {
    const state = run([loaded('', [comment('a')]), { type: 'added', item: comment('n'), placement: 'start' }]);
    expect(state.branches[''].ids).toEqual(['n', 'a']);
    expect(state.branches[''].total).toBe(2);
    expect(state.byId.n).toBeDefined();
  });

  it('puts it last when the order is oldest first', () => {
    const state = run([loaded('', [comment('a')]), { type: 'added', item: comment('n'), placement: 'end' }]);
    expect(state.branches[''].ids).toEqual(['a', 'n']);
  });

  it('does not list a comment twice when the page already had it', () => {
    const start = run([loaded('', [comment('a'), comment('n')]), { type: 'added', item: comment('n'), placement: 'start' }]);
    expect(start.branches[''].ids).toEqual(['n', 'a']);
    const end = run([loaded('', [comment('n'), comment('a')]), { type: 'added', item: comment('n'), placement: 'end' }]);
    expect(end.branches[''].ids).toEqual(['n', 'a']);
  });

  it('files a reply under its parent: one more reply on the parent, and its replies open', () => {
    const reply = comment('r', { parent_id: 'a', depth: 1 });
    const state = run([loaded('', [comment('a', { reply_count: 1 })]), loaded('a', [comment('old', { parent_id: 'a', depth: 1 })]), { type: 'added', item: reply, placement: 'end' }]);
    expect(state.branches.a.ids).toEqual(['old', 'r']);
    expect(state.byId.a.reply_count).toBe(2);
    expect(state.open.a).toBe(true);
  });

  it('opens the replies of a parent whose replies were not read yet, for the screen to read', () => {
    const state = run([loaded('', [comment('a', { reply_count: 1 })]), { type: 'added', item: comment('r', { parent_id: 'a', depth: 1 }), placement: 'end' }]);
    expect(state.branches.a).toBeUndefined();
    expect(state.byId.a.reply_count).toBe(2);
    expect(state.open.a).toBe(true);
  });

  it('still stores a reply whose parent was never read', () => {
    const state = run([{ type: 'added', item: comment('r', { parent_id: 'gone', depth: 1 }), placement: 'end' }]);
    expect(state.byId.r).toBeDefined();
    expect(state.byId.gone).toBeUndefined();
  });
});

describe('dropping a comment', () => {
  it('takes it out of its list and counts it off, with the parent\'s reply count', () => {
    const state = run([
      loaded('', [comment('a', { reply_count: 2 })], { total: 1 }),
      loaded('a', [comment('r1', { parent_id: 'a', depth: 1 }), comment('r2', { parent_id: 'a', depth: 1 })]),
      { type: 'dropped', id: 'r1' },
    ]);
    expect(state.branches.a.ids).toEqual(['r2']);
    expect(state.branches.a.total).toBe(1);
    expect(state.byId.a.reply_count).toBe(1);
    expect(state.byId.r1).toBeUndefined();
  });

  it('never counts below zero', () => {
    const state = run([loaded('', [comment('a', { reply_count: 0 })], { total: 0 }), { type: 'dropped', id: 'a' }]);
    expect(state.branches[''].total).toBe(0);
    const child = run([loaded('', [comment('p', { reply_count: 0 })]), loaded('p', [comment('c', { parent_id: 'p', depth: 1 })], { total: 0 }), { type: 'dropped', id: 'c' }]);
    expect(child.byId.p.reply_count).toBe(0);
    expect(child.branches.p.total).toBe(0);
  });

  it('does nothing for a comment it does not know', () => {
    const state = emptyThread();
    expect(threadReducer(state, { type: 'dropped', id: 'ghost' })).toBe(state);
  });

  it('drops a comment whose branch was never read, without inventing one', () => {
    const state = run([{ type: 'added', item: comment('r', { parent_id: 'gone', depth: 1 }), placement: 'end' }]);
    const next = threadReducer(state, { type: 'dropped', id: 'r' });
    expect(next.byId.r).toBeUndefined();
    expect(next.branches.gone).toBeUndefined();
  });
});

describe('opening reply lists', () => {
  it('opens and closes several at once', () => {
    const opened = run([{ type: 'open', keys: ['a', 'b'], open: true }]);
    expect(opened.open).toEqual({ a: true, b: true });
    expect(threadReducer(opened, { type: 'open', keys: ['a'], open: false }).open).toEqual({ a: false, b: true });
  });
});

describe('commentsOf', () => {
  it('lists a branch in order, and nothing for one that was not read', () => {
    const state = run([loaded('', [comment('b'), comment('a')])]);
    expect(commentsOf(state, '').map((item) => item.id)).toEqual(['b', 'a']);
    expect(commentsOf(state, 'nope')).toEqual([]);
  });
});
