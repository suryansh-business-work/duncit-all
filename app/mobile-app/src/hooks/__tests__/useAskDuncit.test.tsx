import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import {
  AskDuncitBootstrapDocument,
  AskDuncitMessageDocument,
  AskDuncitMessagesDocument,
  DecideAskDuncitActionDocument,
  HandoverAskDuncitDocument,
  RateAskDuncitDocument,
  RollbackAskDuncitActionDocument,
  SendAskDuncitDocument,
} from '@/graphql/askDuncit';
import { useAskDuncit } from '@/hooks/useAskDuncit';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * The native send and decide paths: a reply that arrives after the person moved
 * on never pulls them back, and a second tap on a proposal waits for the first.
 */

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/user-socket', () => ({ openUserSocket: jest.fn(async () => null) }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

const request = graphqlRequest as unknown as jest.Mock;
const accepted = {
  sendAskDuncitMessage: {
    conversation_id: 'c9',
    user_message_id: 'u1',
    message_id: 'a1',
    status: 'STREAMING',
  },
};

type Answer = (document: unknown) => Promise<unknown>;
const replying = (answer: Answer) =>
  request.mockImplementation((document: unknown) =>
    document === AskDuncitBootstrapDocument
      ? Promise.resolve({ askDuncitBootstrap: null })
      : answer(document),
  );
/** A reply the test releases when it chooses. */
function held<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}
const sent = (document: unknown) => request.mock.calls.filter(([d]) => d === document).length;

const onConversationCreated = jest.fn();
const open = (conversationId: string | null = null) =>
  renderHook(
    (p: { conversationId: string | null }) =>
      useAskDuncit({ conversationId: p.conversationId, from: null, onConversationCreated }),
    { initialProps: { conversationId } },
  );

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  request.mockReset();
  onConversationCreated.mockReset();
});
afterEach(() => {
  warn.mockRestore();
});

describe('sending the first question', () => {
  it('moves to the conversation the server opened for it', async () => {
    replying(async () => accepted);
    const { result } = open();
    await act(async () => result.current.send('Show my pods'));
    expect(onConversationCreated).toHaveBeenCalledWith('c9');
    expect(result.current.thread.messages.map((m) => m.id)).toEqual(['u1', 'a1']);
    expect(result.current.sending).toBe(false);
  });

  it('stays where it is when the conversation was already open', async () => {
    replying(async (document) =>
      document === SendAskDuncitDocument
        ? accepted
        : { askDuncitMessages: { items: [], has_more: false } },
    );
    const { result } = open('c9');
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.send('And clubs?'));
    expect(onConversationCreated).not.toHaveBeenCalled();
    expect(result.current.thread.messages.map((m) => m.id)).toEqual(['u1', 'a1']);
  });

  it('does not pull the person back once another conversation is on screen', async () => {
    const reply = held<typeof accepted>();
    replying((document) =>
      document === SendAskDuncitDocument
        ? reply.promise
        : Promise.resolve({ askDuncitMessages: { items: [], has_more: false } }),
    );
    const { result, rerender } = open();
    let sending: Promise<boolean> = Promise.resolve(false);
    act(() => {
      sending = result.current.send('Show my pods');
    });
    rerender({ conversationId: 'c2' });
    await act(async () => {
      reply.resolve(accepted);
      await sending;
    });
    expect(onConversationCreated).not.toHaveBeenCalled();
    expect(result.current.thread).toMatchObject({ conversationId: 'c2', messages: [] });
  });

  it('does nothing to the route once the screen is closed', async () => {
    const reply = held<typeof accepted>();
    replying(() => reply.promise);
    const { result, unmount } = open();
    let sending: Promise<boolean> = Promise.resolve(false);
    act(() => {
      sending = result.current.send('Show my pods');
    });
    unmount();
    await act(async () => {
      reply.resolve(accepted);
      await sending;
    });
    expect(onConversationCreated).not.toHaveBeenCalled();
  });

  it('takes the question back and says why when the server refuses it', async () => {
    replying(async () => {
      throw new Error('offline');
    });
    const { result } = open();
    await act(async () => result.current.send('Show my pods'));
    expect(result.current.thread.messages).toEqual([]);
    expect(result.current.errorText).toBe('askDuncit.errors.INTERNAL');
    expect(onConversationCreated).not.toHaveBeenCalled();
  });
});

describe.each([
  [
    'approving',
    DecideAskDuncitActionDocument,
    'decideAskDuncitAction',
    'decide',
    (ai: ReturnType<typeof useAskDuncit>) => ai.decide('x1', true),
  ],
  [
    'undoing',
    RollbackAskDuncitActionDocument,
    'rollbackAskDuncitAction',
    'rollback',
    (ai: ReturnType<typeof useAskDuncit>) => ai.rollback('x1'),
  ],
] as const)('%s a proposal', (_name, document, field, where, run) => {
  it('asks once however often it is tapped, and again after that one ended', async () => {
    const reply = held<Record<string, unknown>>();
    replying(() => reply.promise);
    const { result } = open();
    await act(async () => {
      const first = run(result.current);
      const second = run(result.current);
      reply.resolve({ [field]: { id: 'x1', status: 'EXECUTED' } });
      await Promise.all([first, second]);
    });
    expect(sent(document)).toBe(1);
    await act(async () => run(result.current));
    expect(sent(document)).toBe(2);
  });

  it('reports a failure and lets it be tried again', async () => {
    replying(async () => {
      throw new Error('offline');
    });
    const { result } = open();
    await act(async () => run(result.current));
    await waitFor(() => expect(result.current.errorText).toBe('askDuncit.errors.INTERNAL'));
    expect(warn).toHaveBeenCalledWith('ask-duncit', where, { error: expect.any(Error) });
    await act(async () => run(result.current));
    expect(sent(document)).toBe(2);
  });
});

describe('a message that is not taken', () => {
  it('says so, so the composer can keep it, and lets the next one through', async () => {
    let tries = 0;
    replying(async () => {
      tries += 1;
      if (tries === 1) throw new Error('offline');
      return accepted;
    });
    const { result } = open();
    let first: boolean | undefined;
    let second: boolean | undefined;
    await act(async () => {
      first = await result.current.send('Show my pods');
    });
    await act(async () => {
      second = await result.current.send('Show my pods');
    });
    expect([first, second]).toEqual([false, true]);
  });

  it('refuses a second tap while the first is on its way, so only one chat is opened', async () => {
    const reply = held<typeof accepted>();
    replying(() => reply.promise);
    const { result } = open();
    let both: boolean[] = [];
    await act(async () => {
      const first = result.current.send('My bookings');
      const second = result.current.send('My bookings');
      reply.resolve(accepted);
      both = await Promise.all([first, second]);
    });
    expect(both).toEqual([true, false]);
    expect(sent(SendAskDuncitDocument)).toBe(1);
  });
});

const proposal = (status: string) => ({ id: 'x1', status });
const answerWith = (status: string) => ({
  id: 'a1',
  role: 'assistant',
  content: 'Shall I?',
  status: 'COMPLETE',
  attachments: [],
  tool_calls: [],
  actions: [proposal(status)],
  created_at: new Date().toISOString(),
});

/** A conversation on screen with one proposal, where every change is refused. */
async function openProposal(was: string, now: string) {
  replying(async (document) => {
    if (document === AskDuncitMessagesDocument)
      return { askDuncitMessages: { items: [answerWith(was)], has_more: false } };
    if (document === AskDuncitMessageDocument) return { askDuncitMessage: answerWith(now) };
    throw new Error('This action was already decided');
  });
  const view = open('c9');
  await waitFor(() => expect(view.result.current.thread.messages).toHaveLength(1));
  return view;
}

describe.each([
  [
    'approving',
    'PENDING',
    'EXECUTED',
    (ai: ReturnType<typeof useAskDuncit>) => ai.decide('x1', true),
  ],
  [
    'undoing',
    'EXECUTED',
    'ROLLED_BACK',
    (ai: ReturnType<typeof useAskDuncit>) => ai.rollback('x1'),
  ],
] as const)('%s, when the reply is a failure', (_name, before, after, run) => {
  it('raises nothing when the card, read again, shows it went through', async () => {
    const { result } = await openProposal(before, after);
    await act(async () => run(result.current));
    expect(result.current.thread.messages[0]?.actions[0]?.status).toBe(after);
    expect(result.current.errorText).toBeNull();
  });

  it('says it failed when the card still stands where it was', async () => {
    const { result } = await openProposal(before, before);
    await act(async () => run(result.current));
    expect(result.current.errorText).toBe('askDuncit.errors.INTERNAL');
  });
});

describe('rating an answer', () => {
  it('takes the thumb back and says so when it could not be saved', async () => {
    replying(async (document) => {
      if (document === RateAskDuncitDocument) throw new Error('offline');
      return { askDuncitMessages: { items: [answerWith('EXECUTED')], has_more: false } };
    });
    const { result } = open('c9');
    await waitFor(() => expect(result.current.thread.messages).toHaveLength(1));
    await act(async () => result.current.rate('a1', 'UP'));
    expect(result.current.thread.messages[0]?.feedback_rating).toBeNull();
    expect(result.current.errorText).toBe('askDuncit.errors.INTERNAL');
  });
});

describe('handing the chat to a person', () => {
  it('names the ticket, or its id, and nothing when none is there yet', async () => {
    let raised = { ticket_id: 't1', ticket_no: 'ST-1' };
    replying(async (document) =>
      document === HandoverAskDuncitDocument
        ? { handOverAskDuncitConversation: raised }
        : { askDuncitMessages: { items: [], has_more: false } },
    );
    const { result } = open('c9');
    await waitFor(() => expect(result.current.loading).toBe(false));
    const names: Array<string | null> = [];
    for (const next of [
      raised,
      { ticket_id: 't1', ticket_no: '' },
      { ticket_id: '', ticket_no: '' },
    ]) {
      raised = next;
      await act(async () => {
        names.push(await result.current.handover('SUPPORT', 'help'));
      });
    }
    expect(names).toEqual(['ST-1', 't1', '']);
  });
});
