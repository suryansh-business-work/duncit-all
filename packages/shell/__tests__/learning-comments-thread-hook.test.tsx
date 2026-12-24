/**
 * useCommentThread: which page of which branch it asks the server for, what it
 * does with a refusal or with an answer that comes back too late, and how it
 * finds and opens a linked comment.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import type { LearningCommentSort } from '../src/learning-comments/types';
import { comment, pageOf } from './helpers/commentsTestkit';

const h = vi.hoisted(() => ({ client: { query: vi.fn() } }));
vi.mock('@apollo/client/react', () => ({ useApolloClient: () => h.client }));

const { useCommentThread } = await import('../src/learning-comments/useCommentThread');

/** A query result the test settles by hand. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

const answer = (rows: ReturnType<typeof comment>[], over: Record<string, unknown> = {}) => ({ data: pageOf(rows, over) });
const variablesOf = (callIndex: number) => (h.client.query.mock.calls[callIndex][0] as { variables: Record<string, unknown> }).variables;

beforeEach(() => {
  h.client.query.mockReset();
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
});

describe('reading the top level', () => {
  it('asks for the first page in the chosen order and keeps what comes back', async () => {
    h.client.query.mockResolvedValue(answer([comment('a'), comment('b')], { total: 2 }));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('ready'));
    expect(variablesOf(0)).toEqual({ tutorial_id: 'tut1', parent_id: null, sort: 'TOP', page: 1, page_size: 20 });
    expect(result.current.thread.branches[''].ids).toEqual(['a', 'b']);
  });

  it('notes a refusal, logs it, and reads again on retry', async () => {
    h.client.query.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(answer([comment('a')]));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('error'));
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'commentsLoad', { message: 'offline', key: '', page: 1 });
    await act(async () => {
      await result.current.retry('');
    });
    expect(result.current.thread.branches[''].status).toBe('ready');
  });

  it('treats an empty answer as a failure', async () => {
    h.client.query.mockResolvedValue({ data: undefined });
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('error'));
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'commentsLoad', expect.objectContaining({ message: 'The comments came back empty' }));
  });

  it('starts again for a new order, and ignores an answer meant for the old one', async () => {
    const first = deferred<ReturnType<typeof answer>>();
    h.client.query.mockReturnValueOnce(first.promise).mockResolvedValueOnce(answer([comment('new')]));
    const { result, rerender } = renderHook(({ sort }: { sort: LearningCommentSort }) => useCommentThread('tut1', sort), { initialProps: { sort: 'TOP' as LearningCommentSort } });
    rerender({ sort: 'NEWEST' });
    await waitFor(() => expect(result.current.thread.branches['']?.ids).toEqual(['new']));
    expect(variablesOf(1).sort).toBe('NEWEST');
    await act(async () => {
      first.resolve(answer([comment('old')]));
      await first.promise;
    });
    expect(result.current.thread.branches[''].ids).toEqual(['new']);
  });

  it('does not mark the new thread failed when the old one\'s read fails late', async () => {
    const first = deferred<ReturnType<typeof answer>>();
    h.client.query.mockReturnValueOnce(first.promise).mockResolvedValueOnce(answer([comment('new')]));
    const { result, rerender } = renderHook(({ sort }: { sort: LearningCommentSort }) => useCommentThread('tut1', sort), { initialProps: { sort: 'TOP' as LearningCommentSort } });
    rerender({ sort: 'OLDEST' });
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('ready'));
    await act(async () => {
      first.reject(new Error('late failure'));
      await first.promise.catch(() => undefined);
    });
    expect(result.current.thread.branches[''].status).toBe('ready');
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'commentsLoad', expect.objectContaining({ message: 'late failure' }));
  });
});

describe('more pages and replies', () => {
  it('reads the next page of a branch that has one, once', async () => {
    h.client.query.mockResolvedValueOnce(answer([comment('a')], { has_more: true })).mockResolvedValueOnce(answer([comment('b')], { page: 2 }));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP'));
    await waitFor(() => expect(result.current.thread.branches['']?.hasMore).toBe(true));
    await act(async () => result.current.loadMore(''));
    await waitFor(() => expect(result.current.thread.branches[''].ids).toEqual(['a', 'b']));
    expect(variablesOf(1).page).toBe(2);
    act(() => result.current.loadMore(''));
    act(() => result.current.loadMore('unknown'));
    expect(h.client.query).toHaveBeenCalledTimes(2);
  });

  it('does not ask again while a page is being read', async () => {
    const second = deferred<ReturnType<typeof answer>>();
    h.client.query.mockResolvedValueOnce(answer([comment('a')], { has_more: true })).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP'));
    await waitFor(() => expect(result.current.thread.branches['']?.hasMore).toBe(true));
    act(() => result.current.loadMore(''));
    await waitFor(() => expect(result.current.thread.branches[''].more).toBe('loading'));
    act(() => result.current.loadMore(''));
    expect(h.client.query).toHaveBeenCalledTimes(2);
    await act(async () => {
      second.resolve(answer([comment('b')], { page: 2 }));
      await second.promise;
    });
  });

  it('reads replies oldest first, with the smaller page', async () => {
    h.client.query.mockResolvedValueOnce(answer([comment('a', { reply_count: 1 })])).mockResolvedValueOnce(answer([comment('r', { parent_id: 'a', depth: 1 })]));
    const { result } = renderHook(() => useCommentThread('tut1', 'NEWEST'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('ready'));
    await act(async () => {
      await result.current.retry('a');
    });
    expect(variablesOf(1)).toEqual({ tutorial_id: 'tut1', parent_id: 'a', sort: 'OLDEST', page: 1, page_size: 10 });
  });

  it('opens and closes a reply list', async () => {
    h.client.query.mockResolvedValue(answer([comment('a', { reply_count: 1 })]));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('ready'));
    act(() => result.current.toggleReplies('a'));
    expect(result.current.thread.open.a).toBe(true);
    act(() => result.current.toggleReplies('a'));
    expect(result.current.thread.open.a).toBe(false);
  });
});

describe('a linked comment', () => {
  it('is found under its parent, which is opened, and reported as focused', async () => {
    h.client.query
      .mockResolvedValueOnce(answer([comment('a', { reply_count: 1 })]))
      .mockResolvedValueOnce(answer([comment('t', { parent_id: 'a', depth: 1 })]));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP', 't'));
    await waitFor(() => expect(result.current.focused).toBe('t'));
    expect(result.current.thread.open.a).toBe(true);
    expect(result.current.thread.branches.a.ids).toEqual(['t']);
  });

  it('leaves nothing focused when the comment is not there, but still shows the thread', async () => {
    h.client.query.mockResolvedValue(answer([comment('a')]));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP', 'ghost'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('ready'));
    await waitFor(() => expect(h.client.query).toHaveBeenCalledTimes(1));
    expect(result.current.focused).toBe('');
  });

  it('shows the failure when the search cannot read the first page', async () => {
    h.client.query.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useCommentThread('tut1', 'TOP', 't'));
    await waitFor(() => expect(result.current.thread.branches['']?.status).toBe('error'));
    expect(result.current.focused).toBe('');
  });

  it('stops searching once the thread is gone', async () => {
    const first = deferred<ReturnType<typeof answer>>();
    h.client.query.mockReturnValueOnce(first.promise);
    const { result, unmount } = renderHook(() => useCommentThread('tut1', 'TOP', 't'));
    unmount();
    await act(async () => {
      first.resolve(answer([comment('a', { reply_count: 1 })]));
      await first.promise;
    });
    // The first page was read for the thread that left; the search never went on to the replies.
    expect(h.client.query).toHaveBeenCalledTimes(1);
    expect(result.current.focused).toBe('');
  });
});
