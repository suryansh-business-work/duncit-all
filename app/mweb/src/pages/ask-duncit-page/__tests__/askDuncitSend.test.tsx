import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyThread } from '@duncit/utils';

/**
 * The send and decide paths, the twin of the native useAskDuncit spec: a reply
 * that arrives after the person moved on never pulls them back, and a second
 * click on a proposal waits for the first.
 */
const calls = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: undefined, loading: false, error: undefined, refetch: vi.fn() }),
  useMutation: (document: { definitions: { name?: { value: string } }[] }) => [
    (options: unknown) => calls.run(document.definitions[0]?.name?.value, options),
    { loading: false },
  ],
}));
vi.mock('../useAskDuncitThread', () => ({
  useAskDuncitThread: (conversationId: string | null) => {
    const [thread, setThread] = useState(() => emptyThread(conversationId));
    // Like the real hook: another conversation on screen brings its own thread.
    useEffect(() => setThread(emptyThread(conversationId)), [conversationId]);
    return { thread, setThread, loading: false, loadError: false, loadOlder: vi.fn() };
  },
}));
vi.mock('../../../StudioModeContext', () => ({ useStudioMode: () => ({ mode: 'USER' }) }));
vi.mock('../../../components/notify', () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));

import { useAskDuncit } from '../useAskDuncit';

const accepted = { data: { sendAskDuncitMessage: { conversation_id: 'c9', user_message_id: 'u1', message_id: 'a1', status: 'STREAMING' } } };

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/ask-duncit']}>
    <Routes>
      <Route path="/ask-duncit/:conversationId?" element={children} />
    </Routes>
  </MemoryRouter>
);
const open = () => renderHook(() => ({ ai: useAskDuncit(), navigate: useNavigate(), path: useLocation().pathname }), { wrapper });

/** A reply the test releases when it chooses. */
function held() {
  let resolve: (value: unknown) => void = () => undefined;
  const promise = new Promise((ok) => {
    resolve = ok;
  });
  return { promise, resolve };
}

beforeEach(() => {
  calls.run.mockReset();
});

describe('sending the first question', () => {
  it('moves to the conversation the server opened for it', async () => {
    calls.run.mockResolvedValue(accepted);
    const { result } = open();
    await act(async () => result.current.ai.send('Show my pods'));
    expect(result.current.path).toBe('/ask-duncit/c9');
  });

  it('stays where it is when the conversation was already open', async () => {
    calls.run.mockResolvedValue(accepted);
    const { result } = open();
    await act(async () => {
      await result.current.navigate('/ask-duncit/c2');
    });
    await act(async () => result.current.ai.send('And clubs?'));
    expect(result.current.path).toBe('/ask-duncit/c2');
  });

  it('does not pull the person back once another conversation is on screen', async () => {
    const reply = held();
    calls.run.mockReturnValue(reply.promise);
    const { result } = open();
    let sending: Promise<void> = Promise.resolve();
    act(() => {
      sending = result.current.ai.send('Show my pods');
    });
    await act(async () => {
      await result.current.navigate('/ask-duncit/c2');
    });
    await act(async () => {
      reply.resolve(accepted);
      await sending;
    });
    expect(result.current.path).toBe('/ask-duncit/c2');
  });
});

describe.each([
  ['approving', 'decideAskDuncitAction', (ai: ReturnType<typeof useAskDuncit>) => ai.decide('x1', true)],
  ['undoing', 'rollbackAskDuncitAction', (ai: ReturnType<typeof useAskDuncit>) => ai.rollback('x1')],
] as const)('%s a proposal', (_name, field, run) => {
  it('asks once however often it is clicked, and again after that one ended', async () => {
    const reply = held();
    calls.run.mockReturnValue(reply.promise);
    const { result } = open();
    await act(async () => {
      const first = run(result.current.ai);
      const second = run(result.current.ai);
      reply.resolve({ data: { [field]: { id: 'x1', status: 'EXECUTED' } } });
      await Promise.all([first, second]);
    });
    expect(calls.run).toHaveBeenCalledTimes(1);
    await act(async () => run(result.current.ai));
    expect(calls.run).toHaveBeenCalledTimes(2);
  });

  it('lets it be tried again after a failure', async () => {
    calls.run.mockRejectedValue(new Error('offline'));
    const { result } = open();
    await act(async () => run(result.current.ai));
    await act(async () => run(result.current.ai));
    expect(calls.run).toHaveBeenCalledTimes(2);
  });
});
