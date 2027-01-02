import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_DUNCIT_RESYNC_MS } from '@duncit/utils';
import type { Message } from '../queries';

/** One conversation's messages: a frame lost on the way never leaves an answer "typing" for ever. */
const mocks = vi.hoisted(() => ({ query: vi.fn(), socket: {} as Record<string, (event?: unknown) => void> }));
vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), useApolloClient: () => client }));
vi.mock('../useAskDuncitSocket', () => ({
  useAskDuncitSocket: (handlers: typeof mocks.socket) => {
    mocks.socket = handlers;
  },
}));
const client = { query: (options: unknown) => mocks.query(options) };

import { useAskDuncitThread } from '../useAskDuncitThread';

const message = (over: Partial<Message> = {}): Message => ({
  id: 'm1',
  role: 'assistant',
  content: '',
  status: 'STREAMING',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: new Date().toISOString(),
  ...over,
});
const page = (items: Message[], has_more = false) => ({ data: { askDuncitMessages: { items, has_more } } });
const one = (over: Partial<Message>) => ({ data: { askDuncitMessage: message(over) } });
const tick = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mocks.query.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

async function open(...items: Message[]) {
  mocks.query.mockResolvedValueOnce(page(items));
  const view = renderHook(() => useAskDuncitThread('c1'));
  await waitFor(() => expect(view.result.current.thread.messages).toHaveLength(items.length));
  return view;
}

describe('an answer still being written', () => {
  it('is read again until it is done, and then left alone', async () => {
    const { result } = await open(message());
    expect(result.current.thread.streamingId).toBe('m1');
    mocks.query.mockResolvedValueOnce(one({ status: 'STREAMING' })).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(one({ status: 'COMPLETE', content: 'Done' }));
    await tick(ASK_DUNCIT_RESYNC_MS);
    await tick(ASK_DUNCIT_RESYNC_MS);
    expect(result.current.thread.streamingId).toBe('m1');
    await tick(ASK_DUNCIT_RESYNC_MS);
    expect(result.current.thread).toMatchObject({ streamingId: null, messages: [{ content: 'Done' }] });
    const spent = mocks.query.mock.calls.length;
    await tick(ASK_DUNCIT_RESYNC_MS * 3);
    expect(mocks.query).toHaveBeenCalledTimes(spent);
  });

  it('is read at once when the connection comes back', async () => {
    const { result } = await open(message());
    mocks.query.mockResolvedValueOnce(one({ status: 'COMPLETE', content: 'Done' }));
    await act(async () => mocks.socket.onReconnect());
    await waitFor(() => expect(result.current.thread.messages[0].content).toBe('Done'));
  });

  it('grows with each frame, and takes its end and its failure', async () => {
    const { result } = await open(message());
    act(() => mocks.socket.onDelta({ message_id: 'm1', text: 'Hel' }));
    act(() => mocks.socket.onTool({ message_id: 'm1', name: 'find_pods', title: 'Find pods', status: 'OK' }));
    act(() => mocks.socket.onAction({ id: 'a1', status: 'PENDING' }));
    expect(result.current.thread.messages[0]).toMatchObject({ content: 'Hel', tool_calls: [{ title: 'Find pods' }], actions: [{ id: 'a1' }] });
    act(() => mocks.socket.onDone(message({ status: 'COMPLETE', content: 'Hello' })));
    expect(result.current.thread.messages[0].content).toBe('Hello');
    act(() => mocks.socket.onError({ message_id: 'm1', code: 'NETWORK' }));
    expect(result.current.thread.messages[0].error_code).toBe('NETWORK');
  });
});

describe('a proposal after a failed approval', () => {
  const proposal = (status: string) => ({ id: 'x1', tool: 'pods_follow_pod', tool_title: 'Follow pod', risk: 'WRITE', args_preview: '{}', status, error_message: '', can_rollback: false, expires_at: new Date().toISOString() });

  it('is read again, and the card shows where it stands', async () => {
    const { result } = await open(message({ status: 'COMPLETE', actions: [proposal('PENDING')] }));
    mocks.query.mockResolvedValueOnce(one({ status: 'COMPLETE', actions: [proposal('EXPIRED')] }));
    await act(async () => {
      await expect(result.current.refreshAction('x1')).resolves.toBe('EXPIRED');
    });
    expect(result.current.thread.messages[0].actions[0].status).toBe('EXPIRED');
    mocks.query.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: undefined });
    await act(async () => {
      await expect(result.current.refreshAction('x1')).resolves.toBeNull();
      await expect(result.current.refreshAction('x1')).resolves.toBeNull();
    });
  });
});

describe('a conversation with nothing being written', () => {
  it('asks the server nothing more, even when the connection comes back', async () => {
    await open(message({ status: 'COMPLETE', content: 'Done' }));
    await act(async () => mocks.socket.onReconnect());
    await tick(ASK_DUNCIT_RESYNC_MS * 2);
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });

  it('adds the page above, and keeps what is shown when that fails', async () => {
    mocks.query.mockResolvedValueOnce(page([message({ status: 'COMPLETE' })], true));
    const { result } = renderHook(() => useAskDuncitThread('c1'));
    await waitFor(() => expect(result.current.thread.hasMore).toBe(true));
    mocks.query.mockRejectedValueOnce(new Error('offline'));
    await act(async () => result.current.loadOlder());
    expect(result.current.thread.messages.map((m) => m.id)).toEqual(['m1']);
    mocks.query.mockResolvedValueOnce(page([message({ id: 'm0', status: 'COMPLETE' })]));
    await act(async () => result.current.loadOlder());
    expect(result.current.thread.messages.map((m) => m.id)).toEqual(['m0', 'm1']);
    expect(mocks.query.mock.lastCall?.[0]).toMatchObject({ variables: { conversationId: 'c1', before: 'm1' } });
  });

  it('says when it could not be read', async () => {
    mocks.query.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useAskDuncitThread('c1'));
    await waitFor(() => expect(result.current.loadError).toBe(true));
    expect(result.current.loading).toBe(false);
  });
});
