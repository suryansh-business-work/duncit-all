/**
 * The steps mWeb and the native app share around the Ask Duncit thread:
 * opening a conversation, paging older messages, and the mic button.
 */
import { describe, expect, it, vi } from 'vitest';
import { emptyThread, type AskDuncitMessageView, type AskDuncitThreadState } from '../src/ask-duncit';
import {
  endAskDuncitDictation,
  loadOlderAskDuncit,
  openAskDuncitThread,
  rateAskDuncitAnswer,
  refreshAskDuncitAction,
  restoreUnsentAskDuncit,
  startAskDuncitDictation,
  type AskDuncitPage,
} from '../src/ask-duncit-flow';

const msg = (id: string): AskDuncitMessageView => ({
  id,
  role: 'user',
  content: id,
  status: 'COMPLETE',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2026-11-22T10:00:00.000Z',
});

/** A setter that applies updates like React's, so the test reads the resulting state. */
function harness(initial: AskDuncitThreadState) {
  let thread = initial;
  const loading: boolean[] = [];
  const loadError: boolean[] = [];
  const onError = vi.fn();
  const io = {
    setThread: (next: AskDuncitThreadState | ((prev: AskDuncitThreadState) => AskDuncitThreadState)) => {
      thread = typeof next === 'function' ? next(thread) : next;
    },
    setLoading: (v: boolean) => loading.push(v),
    setLoadError: (v: boolean) => loadError.push(v),
    onError,
  };
  return { io, loading, loadError, onError, thread: () => thread };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('openAskDuncitThread', () => {
  it('loads the newest page of a conversation and stops loading', async () => {
    const h = harness(emptyThread(null));
    const fetchPage = vi.fn(async (): Promise<AskDuncitPage> => ({ items: [msg('m1'), msg('m2')], hasMore: true }));
    openAskDuncitThread('c1', h.thread(), fetchPage, h.io);
    await settle();
    expect(fetchPage).toHaveBeenCalledWith('c1');
    expect(h.thread()).toMatchObject({ conversationId: 'c1', hasMore: true });
    expect(h.thread().messages.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(h.loading).toEqual([true, false]);
    expect(h.loadError).toEqual([false]);
  });

  it('goes on streaming an answer that is still being written', async () => {
    const h = harness(emptyThread(null));
    const answer: AskDuncitMessageView = { ...msg('a1'), role: 'assistant', status: 'STREAMING', created_at: new Date().toISOString() };
    openAskDuncitThread('c1', h.thread(), async () => ({ items: [msg('m1'), answer], hasMore: false }), h.io);
    await settle();
    expect(h.thread().streamingId).toBe('a1');
  });

  it('clears the thread for a new chat without fetching', () => {
    const h = harness({ ...emptyThread('c1'), messages: [msg('m1')] });
    const fetchPage = vi.fn();
    openAskDuncitThread(null, h.thread(), fetchPage, h.io);
    expect(h.thread()).toEqual(emptyThread(null));
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it('keeps the conversation already on screen instead of reloading it', () => {
    const shown = { ...emptyThread('c1'), messages: [msg('m1')] };
    const h = harness(shown);
    const fetchPage = vi.fn();
    openAskDuncitThread('c1', shown, fetchPage, h.io);
    expect(fetchPage).not.toHaveBeenCalled();
    expect(h.thread()).toBe(shown);
  });

  it('empties the conversation left behind before the next one has loaded, and leaves it empty when that fails', async () => {
    const h = harness({ ...emptyThread('c1'), messages: [msg('m1')], streamingId: 'm1', hasMore: true });
    openAskDuncitThread('c2', h.thread(), () => Promise.reject(new Error('offline')), h.io);
    expect(h.thread()).toEqual(emptyThread('c2'));
    await settle();
    expect(h.thread()).toEqual(emptyThread('c2'));
    expect(h.loadError).toEqual([false, true]);
  });

  it('reports a failed load and flags the error', async () => {
    const h = harness(emptyThread(null));
    const boom = new Error('offline');
    openAskDuncitThread('c1', h.thread(), () => Promise.reject(boom), h.io);
    await settle();
    expect(h.onError).toHaveBeenCalledWith(boom);
    expect(h.loadError).toEqual([false, true]);
    expect(h.loading).toEqual([true, false]);
  });

  it('ignores a page (or a failure) that arrives after the screen moved on', async () => {
    const ok = harness(emptyThread(null));
    openAskDuncitThread('c1', ok.thread(), async () => ({ items: [msg('m1')], hasMore: false }), ok.io)();
    const bad = harness(emptyThread(null));
    openAskDuncitThread('c2', bad.thread(), () => Promise.reject(new Error('x')), bad.io)();
    await settle();
    // Emptied for the conversation being opened, and left so: the late page is dropped.
    expect(ok.thread()).toEqual(emptyThread('c1'));
    expect(ok.loading).toEqual([true]);
    expect(bad.loadError).toEqual([false]);
    expect(bad.onError).toHaveBeenCalled();
  });
});

describe('loadOlderAskDuncit', () => {
  const shown = (): AskDuncitThreadState => ({ ...emptyThread('c1'), messages: [msg('temp-1'), msg('m5'), msg('m6')], hasMore: true });

  it('asks for the page before the oldest stored message and prepends it', async () => {
    const h = harness(shown());
    const fetchPage = vi.fn(async (): Promise<AskDuncitPage> => ({ items: [msg('m3'), msg('m4')], hasMore: false }));
    await loadOlderAskDuncit(h.thread(), false, fetchPage, h.io);
    expect(fetchPage).toHaveBeenCalledWith('c1', 'm5');
    expect(h.thread().messages.map((m) => m.id)).toEqual(['m3', 'm4', 'temp-1', 'm5', 'm6']);
    expect(h.thread().hasMore).toBe(false);
    expect(h.loading).toEqual([true, false]);
  });

  it('drops the page when another conversation was opened while it was on its way', async () => {
    const h = harness(shown());
    const loading = loadOlderAskDuncit(h.thread(), false, async () => ({ items: [msg('m3')], hasMore: false }), h.io);
    h.io.setThread({ ...emptyThread('c2'), messages: [msg('z1')], hasMore: true });
    await loading;
    expect(h.thread().messages.map((m) => m.id)).toEqual(['z1']);
    expect(h.thread().hasMore).toBe(true);
    expect(h.loading).toEqual([true, false]);
  });

  it('does nothing while busy, with no conversation, or with nothing older', async () => {
    const fetchPage = vi.fn();
    const h = harness(shown());
    await loadOlderAskDuncit(shown(), true, fetchPage, h.io);
    await loadOlderAskDuncit(emptyThread(null), false, fetchPage, h.io);
    await loadOlderAskDuncit({ ...shown(), hasMore: false }, false, fetchPage, h.io);
    expect(fetchPage).not.toHaveBeenCalled();
    expect(h.loading).toEqual([]);
  });

  it('reports a failed page and stops loading', async () => {
    const h = harness({ ...emptyThread('c1'), messages: [msg('temp-1')], hasMore: true });
    const boom = new Error('offline');
    const fetchPage = vi.fn(() => Promise.reject(boom));
    await loadOlderAskDuncit(h.thread(), false, fetchPage, h.io);
    expect(fetchPage).toHaveBeenCalledWith('c1', undefined);
    expect(h.onError).toHaveBeenCalledWith(boom);
    expect(h.loading).toEqual([true, false]);
  });
});

const proposal = (status: string) => ({
  id: 'x1',
  tool: 'pods_follow_pod',
  tool_title: 'Follow pod',
  risk: 'WRITE',
  args_preview: '{}',
  status,
  error_message: '',
  can_rollback: false,
  expires_at: '2026-11-22T10:10:00.000Z',
});

describe('refreshAskDuncitAction', () => {
  const carrying = (status: string): AskDuncitMessageView => ({ ...msg('a1'), role: 'assistant', actions: [proposal(status)] });
  const shown = (): AskDuncitThreadState => ({ ...emptyThread('c1'), messages: [msg('u1'), carrying('PENDING')] });

  it('reads the answer carrying the proposal again and shows where it stands', async () => {
    const h = harness(shown());
    const fetchMessage = vi.fn(async () => carrying('EXECUTED'));
    await expect(refreshAskDuncitAction(h.thread(), 'x1', fetchMessage, h.io)).resolves.toBe('EXECUTED');
    expect(fetchMessage).toHaveBeenCalledWith('a1');
    expect(h.thread().messages[1].actions[0].status).toBe('EXECUTED');
  });

  it('leaves a conversation opened meanwhile alone', async () => {
    const h = harness({ ...emptyThread('c2'), messages: [msg('z1')], streamingId: 'z1' });
    await refreshAskDuncitAction(shown(), 'x1', async () => carrying('EXECUTED'), h.io);
    expect(h.thread().messages).toEqual([msg('z1')]);
  });

  it('answers null for a proposal not on screen, an answer without it, and a failed read', async () => {
    const h = harness(shown());
    const fetchMessage = vi.fn(async () => null);
    await expect(refreshAskDuncitAction(h.thread(), 'nope', fetchMessage, h.io)).resolves.toBeNull();
    expect(fetchMessage).not.toHaveBeenCalled();
    await expect(refreshAskDuncitAction(h.thread(), 'x1', fetchMessage, h.io)).resolves.toBeNull();
    const boom = new Error('offline');
    await expect(refreshAskDuncitAction(h.thread(), 'x1', () => Promise.reject(boom), h.io)).resolves.toBeNull();
    expect(h.onError).toHaveBeenCalledWith(boom);
    expect(h.thread().messages[1].actions[0].status).toBe('PENDING');
  });
});

describe('rateAskDuncitAnswer', () => {
  const shown = (rating: string | null): AskDuncitThreadState => ({ ...emptyThread('c1'), messages: [{ ...msg('a1'), feedback_rating: rating }] });
  const ratingOf = (state: AskDuncitThreadState) => state.messages[0].feedback_rating;

  it('lights the thumb and keeps it once saved', async () => {
    const h = harness(shown(null));
    const save = vi.fn(async () => undefined);
    await rateAskDuncitAnswer('a1', 'UP', save, h.io);
    expect(save).toHaveBeenCalledTimes(1);
    expect(ratingOf(h.thread())).toBe('UP');
  });

  it('leaves the thread alone for an answer no longer on screen', async () => {
    const h = harness(shown(null));
    const save = vi.fn(async () => undefined);
    await rateAskDuncitAnswer('gone', 'UP', save, h.io);
    expect(save).toHaveBeenCalledTimes(1);
    expect(h.thread()).toEqual(shown(null));
  });

  it.each([null, 'DOWN'])('goes back to %s when it could not be saved', async (before) => {
    const h = harness(shown(before));
    const boom = new Error('offline');
    await rateAskDuncitAnswer('a1', 'UP', () => Promise.reject(boom), h.io);
    expect(ratingOf(h.thread())).toBe(before);
    expect(h.onError).toHaveBeenCalledWith(boom);
  });

  it('keeps a later tap on the other thumb when the earlier one fails', async () => {
    const h = harness(shown(null));
    await rateAskDuncitAnswer('a1', 'UP', async () => {
      await rateAskDuncitAnswer('a1', 'DOWN', async () => undefined, h.io);
      throw new Error('offline');
    }, h.io);
    expect(ratingOf(h.thread())).toBe('DOWN');
  });
});

describe('restoreUnsentAskDuncit', () => {
  it.each([
    ['refused', () => Promise.resolve(false), 1],
    ['broken', () => Promise.reject(new Error('x')), 1],
    ['taken', () => Promise.resolve(true), 0],
    ['not reported', () => undefined, 0],
  ] as const)('a %s send', async (_, send, restores) => {
    const restore = vi.fn();
    restoreUnsentAskDuncit(send(), restore);
    await settle();
    expect(restore).toHaveBeenCalledTimes(restores);
  });
});

describe('the mic button', () => {
  it('starts listening, and reports why the microphone was refused', async () => {
    expect(await startAskDuncitDictation(async () => null)).toBeNull();
    expect(await startAskDuncitDictation(async () => 'PERMISSION')).toBe('askDuncit.voice.error.PERMISSION');
  });

  it('puts what was heard in the box, or reports that nothing was or that reading failed', async () => {
    const box = { typed: 'kal ke', setText: vi.fn(), send: vi.fn() };
    expect(await endAskDuncitDictation('KEEP', { stop: async () => 'pods', cancel: vi.fn() }, box)).toBeNull();
    // Read behind the box: the words go after what it holds by then.
    const change = box.setText.mock.calls[0][0] as (now: string) => string;
    expect(change('kal ke')).toBe('kal ke pods');
    expect(await endAskDuncitDictation('SEND', { stop: async () => null, cancel: vi.fn() }, box)).toBe('askDuncit.voice.error.FAILED');
    expect(await endAskDuncitDictation('SEND', { stop: async () => Promise.reject(new Error('503')), cancel: vi.fn() }, box)).toBe('askDuncit.voice.error.FAILED');
    expect(box.send).not.toHaveBeenCalled();
  });
});
