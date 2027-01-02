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
const calls = vi.hoisted(() => ({ run: vi.fn(), refresh: vi.fn() }));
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
    return { thread, setThread, loading: false, loadError: false, loadOlder: vi.fn(), refreshAction: calls.refresh };
  },
}));
vi.mock('../../../StudioModeContext', () => ({ useStudioMode: () => ({ mode: 'USER' }) }));
vi.mock('../../../components/notify', () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));

import { useAskDuncit } from '../useAskDuncit';
import { notifyError, notifySuccess } from '../../../components/notify';
import { fallbackT } from '../../../i18n/fallback';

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
  vi.clearAllMocks();
  calls.run.mockReset();
  calls.refresh.mockReset().mockResolvedValue(null);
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
    let sending: Promise<boolean> = Promise.resolve(false);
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

describe('a message that is not taken', () => {
  it('says so, so the composer can keep it, and lets the next one through', async () => {
    calls.run.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(accepted);
    const { result } = open();
    let first: boolean | undefined;
    let second: boolean | undefined;
    await act(async () => {
      first = await result.current.ai.send('Show my pods');
    });
    await act(async () => {
      second = await result.current.ai.send('Show my pods');
    });
    expect([first, second]).toEqual([false, true]);
    expect(notifyError).toHaveBeenCalledWith(fallbackT('askDuncit.errors.INTERNAL'));
  });

  it('refuses a second tap while the first is on its way, so only one chat is opened', async () => {
    const reply = held();
    calls.run.mockReturnValue(reply.promise);
    const { result } = open();
    let both: boolean[] = [];
    await act(async () => {
      const first = result.current.ai.send('My bookings');
      const second = result.current.ai.send('My bookings');
      reply.resolve(accepted);
      both = await Promise.all([first, second]);
    });
    expect(both).toEqual([true, false]);
    expect(calls.run).toHaveBeenCalledTimes(1);
  });
});

describe.each([
  ['approving', 'EXECUTED', 'PENDING', (ai: ReturnType<typeof useAskDuncit>) => ai.decide('x1', true)],
  ['undoing', 'ROLLED_BACK', 'EXECUTED', (ai: ReturnType<typeof useAskDuncit>) => ai.rollback('x1')],
] as const)('%s, when the reply is a failure', (_name, done, undone, run) => {
  // Braces matter: a hook's returned function is run as its teardown, and the
  // mock returns itself.
  beforeEach(() => {
    calls.run.mockRejectedValue(new Error('This action was already decided'));
  });

  it('raises nothing when the card, read again, shows it went through', async () => {
    calls.refresh.mockResolvedValue(done);
    const { result } = open();
    await act(async () => run(result.current.ai));
    expect(calls.refresh).toHaveBeenCalledWith('x1');
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('says it failed when the card still stands where it was', async () => {
    calls.refresh.mockResolvedValue(undone);
    const { result } = open();
    await act(async () => run(result.current.ai));
    expect(notifyError).toHaveBeenCalledWith(fallbackT('askDuncit.errors.INTERNAL'));
  });
});

describe('rating an answer', () => {
  it('says when the thumb could not be saved', async () => {
    calls.run.mockRejectedValue(new Error('offline'));
    const { result } = open();
    await act(async () => result.current.ai.rate('a1', 'UP'));
    expect(calls.run).toHaveBeenCalledWith('MwebRateAskDuncit', { variables: { messageId: 'a1', rating: 'UP' } });
    expect(notifyError).toHaveBeenCalledWith(fallbackT('askDuncit.errors.INTERNAL'));
  });
});

describe('handing the chat to a person', () => {
  const handOver = async (raised?: { ticket_id: string; ticket_no: string }) => {
    calls.run.mockResolvedValue({ data: raised && { handOverAskDuncitConversation: raised } });
    const { result } = open();
    await act(async () => {
      await result.current.navigate('/ask-duncit/c2');
    });
    let raisedOk: boolean | undefined;
    await act(async () => {
      raisedOk = await result.current.ai.handover('SUPPORT', 'help');
    });
    return raisedOk;
  };
  const doneText = (ticket: string) => fallbackT('askDuncit.handover.done', { vars: { ticket } });

  it('names the ticket, or its id when there is no number', async () => {
    expect(await handOver({ ticket_id: 't1', ticket_no: 'ST-1' })).toBe(true);
    expect(notifySuccess).toHaveBeenLastCalledWith(doneText('ST-1'));
    expect(await handOver({ ticket_id: 't1', ticket_no: '' })).toBe(true);
    expect(notifySuccess).toHaveBeenLastCalledWith(doneText('t1'));
  });

  it('does not announce a ticket that is still being raised by another request', async () => {
    expect(await handOver({ ticket_id: '', ticket_no: '' })).toBe(false);
    expect(await handOver(undefined)).toBe(false);
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalled();
  });
});
