import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  ASK_DUNCIT_RESYNC_MS,
  ASK_DUNCIT_SOCKET_EVENTS,
  type AskDuncitMessageView,
} from '@duncit/utils';

import { useAskDuncitThread } from '@/hooks/useAskDuncitThread';
import { graphqlRequest } from '@/services/graphql.client';
import { openUserSocket } from '@/services/user-socket';
import { raiseAiLimit } from '@/stores/ai-limit.store';

/** The native twin of mWeb's useAskDuncitThread tests: no lost frame leaves an answer "typing" for ever. */

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/user-socket', () => ({ openUserSocket: jest.fn() }));
jest.mock('@/stores/ai-limit.store', () => ({ raiseAiLimit: jest.fn() }));

const request = graphqlRequest as unknown as jest.Mock;
const openSocket = openUserSocket as unknown as jest.Mock;
const disconnect = jest.fn();
const heard = new Map<string, (event?: unknown) => void>();
const frame = (name: string, event?: unknown) => act(() => heard.get(name)?.(event));

const message = (over: Partial<AskDuncitMessageView> = {}): AskDuncitMessageView => ({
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
const page = (items: AskDuncitMessageView[], has_more = false) => ({
  askDuncitMessages: { items, has_more },
});
const one = (over: Partial<AskDuncitMessageView>) => ({ askDuncitMessage: message(over) });
const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  heard.clear();
  disconnect.mockReset();
  request.mockReset();
  openSocket.mockReset().mockResolvedValue({
    on: (event: string, handler: (payload?: unknown) => void) => heard.set(event, handler),
    disconnect,
  });
});
afterEach(() => {
  jest.useRealTimers();
});

async function open(...items: AskDuncitMessageView[]) {
  request.mockResolvedValueOnce(page(items));
  const view = renderHook(() => useAskDuncitThread('c1'));
  await waitFor(() => expect(view.result.current.thread.messages).toHaveLength(items.length));
  return view;
}

describe('an answer still being written', () => {
  it('is read again until it is done, through a failed read, and then left alone', async () => {
    const { result } = await open(message());
    expect(result.current.thread.streamingId).toBe('m1');
    request
      .mockResolvedValueOnce(one({ status: 'STREAMING' }))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(one({ status: 'COMPLETE', content: 'Done' }));
    await tick(ASK_DUNCIT_RESYNC_MS);
    await tick(ASK_DUNCIT_RESYNC_MS);
    expect(result.current.thread.streamingId).toBe('m1');
    await tick(ASK_DUNCIT_RESYNC_MS);
    expect(result.current.thread).toMatchObject({
      streamingId: null,
      messages: [{ content: 'Done' }],
    });
    const spent = request.mock.calls.length;
    await tick(ASK_DUNCIT_RESYNC_MS * 3);
    expect(request).toHaveBeenCalledTimes(spent);
  });

  it('is read at once when the connection comes back, and not when it first opens', async () => {
    const { result } = await open(message());
    frame('connect');
    expect(request).toHaveBeenCalledTimes(1);
    request.mockResolvedValueOnce(one({ status: 'COMPLETE', content: 'Done' }));
    frame('connect');
    await waitFor(() => expect(result.current.thread.messages[0]?.content).toBe('Done'));
  });

  it('grows with each frame, and takes its end', async () => {
    const { result } = await open(message());
    frame(ASK_DUNCIT_SOCKET_EVENTS.delta, { message_id: 'm1', text: 'Hel' });
    frame(ASK_DUNCIT_SOCKET_EVENTS.tool, {
      message_id: 'm1',
      name: 'find_pods',
      title: 'Find pods',
      status: 'OK',
    });
    frame(ASK_DUNCIT_SOCKET_EVENTS.action, { action: { id: 'a1', status: 'PENDING' } });
    frame(ASK_DUNCIT_SOCKET_EVENTS.action, {});
    expect(result.current.thread.messages[0]).toMatchObject({
      content: 'Hel',
      tool_calls: [{ title: 'Find pods' }],
      actions: [{ id: 'a1' }],
    });
    frame(ASK_DUNCIT_SOCKET_EVENTS.done, {});
    frame(ASK_DUNCIT_SOCKET_EVENTS.done, {
      message: message({ status: 'COMPLETE', content: 'Hello' }),
    });
    expect(result.current.thread.messages[0]?.content).toBe('Hello');
  });

  it('takes its failure, and asks for more when a limit stopped it', async () => {
    const { result } = await open(message());
    frame(ASK_DUNCIT_SOCKET_EVENTS.error, { message_id: 'm1', code: 'LIMIT_REACHED' });
    expect(result.current.thread.messages[0]).toMatchObject({
      status: 'FAILED',
      error_code: 'LIMIT_REACHED',
    });
    expect(raiseAiLimit).toHaveBeenCalledTimes(1);
  });
});

describe('a proposal after a failed approval', () => {
  const proposal = (status: string) => ({
    id: 'x1',
    tool: 'pods_follow_pod',
    tool_title: 'Follow pod',
    risk: 'WRITE',
    args_preview: '{}',
    status,
    error_message: '',
    can_rollback: false,
    expires_at: new Date().toISOString(),
  });

  it('is read again, and the card shows where it stands', async () => {
    const { result } = await open(message({ status: 'COMPLETE', actions: [proposal('PENDING')] }));
    request.mockResolvedValueOnce(one({ status: 'COMPLETE', actions: [proposal('EXPIRED')] }));
    await act(async () => {
      await expect(result.current.refreshAction('x1')).resolves.toBe('EXPIRED');
    });
    expect(result.current.thread.messages[0]?.actions[0]?.status).toBe('EXPIRED');
    request.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await expect(result.current.refreshAction('x1')).resolves.toBeNull();
    });
  });
});

describe('a conversation with nothing being written', () => {
  it('asks the server nothing more, and stops listening when it closes', async () => {
    const { unmount } = await open(message({ status: 'COMPLETE', content: 'Done' }));
    frame('connect');
    frame('connect');
    await tick(ASK_DUNCIT_RESYNC_MS * 2);
    expect(request).toHaveBeenCalledTimes(1);
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('adds the page above, and keeps what is shown when that fails', async () => {
    request.mockResolvedValueOnce(page([message({ status: 'COMPLETE' })], true));
    const { result } = renderHook(() => useAskDuncitThread('c1'));
    await waitFor(() => expect(result.current.thread.hasMore).toBe(true));
    request.mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.loadOlder());
    expect(result.current.thread.messages.map((m) => m.id)).toEqual(['m1']);
    request.mockResolvedValueOnce(page([message({ id: 'm0', status: 'COMPLETE' })]));
    await act(() => result.current.loadOlder());
    expect(result.current.thread.messages.map((m) => m.id)).toEqual(['m0', 'm1']);
    expect(request.mock.lastCall?.[1]).toEqual({ conversationId: 'c1', before: 'm1' });
  });

  it('says when it could not be read, and goes on without a socket', async () => {
    request.mockRejectedValueOnce(new Error('offline'));
    openSocket.mockResolvedValueOnce(null);
    const { result, unmount } = renderHook(() => useAskDuncitThread('c1'));
    await waitFor(() => expect(result.current.loadError).toBe(true));
    expect(result.current.loading).toBe(false);
    expect(heard.size).toBe(0);
    unmount();
    openSocket.mockRejectedValueOnce(new Error('no network'));
    const second = renderHook(() => useAskDuncitThread(null));
    await act(async () => {
      await Promise.resolve();
    });
    expect(second.result.current.thread.messages).toEqual([]);
  });
});
