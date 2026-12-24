/**
 * useLearningAsk: what it reads, what it sends, what it keeps when a question
 * fails, what it drops when the person moves to another portal or video, and
 * what clearing does. The question's words are never logged.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import type { LearningAiAnswer, LearningAiMessage } from '../src/learning-ask/types';

const h = vi.hoisted(() => ({
  client: { query: vi.fn(), mutate: vi.fn() },
  confirm: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));
vi.mock('@apollo/client/react', () => ({ useApolloClient: () => h.client }));
vi.mock('@duncit/dialogs', async (orig) => ({
  ...(await orig<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifyError: h.notifyError,
  notifySuccess: h.notifySuccess,
}));

const { useLearningAsk } = await import('../src/learning-ask/useLearningAsk');

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

const message = (id: string, role: string, content: string): LearningAiMessage => ({
  id,
  role,
  content,
  sources: [],
  follow_ups: [],
  used_watched_only: true,
  created_at: '2026-12-24T10:00:00.000Z',
});

const thread = (messages: LearningAiMessage[] = [message('m1', 'user', 'Earlier question'), message('m2', 'assistant', 'Earlier answer')]) => ({
  data: { learningAiThread: { thread_id: 'th1', portal: 'crm', tutorial_id: null, messages } },
});

const answer = (over: Partial<LearningAiAnswer> = {}) => ({
  data: {
    askLearningAi: {
      answer: 'Press Call.',
      sources: [{ tutorial_id: 'v1', title: 'Calling', portal: 'crm', start_sec: 65, snippet: 'press call', watched: true }],
      used_watched_only: true,
      thread_id: 'th1',
      follow_ups: ['And then?'],
      ...over,
    },
  },
});

const refusal = (code: string, extensions: Record<string, unknown> = {}) => ({ errors: [{ message: 'Server words', extensions: { code, ...extensions } }] });
const inputOf = (callIndex: number) => (h.client.mutate.mock.calls[callIndex][0] as { variables: { input: Record<string, unknown> } }).variables.input;

beforeEach(() => {
  h.client.query.mockReset();
  h.client.mutate.mockReset();
  h.confirm.mockReset();
  h.notifyError.mockReset();
  h.notifySuccess.mockReset();
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
});

describe('reading the chat', () => {
  it('reads the chat the person already has for the portal, fresh from the server', async () => {
    h.client.query.mockResolvedValue(thread());
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    expect(result.current.load).toBe('loading');
    await waitFor(() => expect(result.current.load).toBe('ready'));
    expect(h.client.query).toHaveBeenCalledWith(expect.objectContaining({ variables: { portal: 'crm', tutorial_id: null }, fetchPolicy: 'network-only' }));
    expect(result.current.lines.map((line) => line.id)).toEqual(['m1', 'm2']);
    expect(result.current.canClear).toBe(true);
  });

  it('reads the chat of one video when a video is named', async () => {
    h.client.query.mockResolvedValue(thread());
    const { result } = renderHook(() => useLearningAsk({ tutorialId: 'v9' }));
    await waitFor(() => expect(result.current.load).toBe('ready'));
    expect(h.client.query).toHaveBeenCalledWith(expect.objectContaining({ variables: { portal: null, tutorial_id: 'v9' } }));
  });

  it('starts empty, with nothing to clear, when the person has not asked yet', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    const { result } = renderHook(() => useLearningAsk({}));
    await waitFor(() => expect(result.current.load).toBe('ready'));
    expect(result.current.lines).toEqual([]);
    expect(result.current.canClear).toBe(false);
  });

  it('says the chat could not be read, logs why, and reads it again on request', async () => {
    h.client.query.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(thread());
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.load).toBe('error'));
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'askThreadLoad', { message: 'offline' });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.load).toBe('ready');
    expect(result.current.lines).toHaveLength(2);
  });

  it('treats an empty answer as a failure to read', async () => {
    h.client.query.mockResolvedValue({ data: undefined });
    const { result } = renderHook(() => useLearningAsk({}));
    await waitFor(() => expect(result.current.load).toBe('error'));
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'askThreadLoad', { message: 'The chat came back empty' });
  });
});

describe('asking', () => {
  it('sends the question with its context and the language of the page, and adds the question and its answer to the chat', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    h.client.mutate.mockResolvedValue(answer());
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm', language: 'hi' }));
    await waitFor(() => expect(result.current.load).toBe('ready'));

    await act(async () => {
      await result.current.ask('How do I call a lead?');
    });

    expect(inputOf(0)).toEqual({ question: 'How do I call a lead?', portal: 'crm', tutorial_id: undefined, language: 'hi', thread_id: null });
    expect(result.current.lines.map((line) => [line.role, line.content])).toEqual([
      ['user', 'How do I call a lead?'],
      ['assistant', 'Press Call.'],
    ]);
    expect(result.current.lines[1].sources[0]).toMatchObject({ tutorial_id: 'v1', start_sec: 65, watched: true });
    expect(result.current.lines[1].follow_ups).toEqual(['And then?']);
    expect(new Set(result.current.lines.map((line) => line.id)).size).toBe(2);
    expect(result.current.pending).toBeNull();
    expect(result.current.failed).toBeNull();
    expect(result.current.canClear).toBe(true);
  });

  it('keeps asking in the chat the first answer named', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    h.client.mutate.mockResolvedValue(answer({ thread_id: 'th7' }));
    const { result } = renderHook(() => useLearningAsk({ tutorialId: 'v1' }));
    await waitFor(() => expect(result.current.load).toBe('ready'));
    await act(async () => {
      await result.current.ask('First question');
    });
    await act(async () => {
      await result.current.ask('Second question');
    });
    expect(inputOf(0)).toMatchObject({ tutorial_id: 'v1', thread_id: null });
    expect(inputOf(1)).toMatchObject({ tutorial_id: 'v1', thread_id: 'th7' });
    expect(result.current.lines).toHaveLength(4);
    expect(new Set(result.current.lines.map((line) => line.id)).size).toBe(4);
  });

  it('shows the question as pending while it is answered, and takes no second one meanwhile', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    const slow = deferred<ReturnType<typeof answer>>();
    h.client.mutate.mockReturnValue(slow.promise);
    const { result } = renderHook(() => useLearningAsk({}));
    await waitFor(() => expect(result.current.load).toBe('ready'));

    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.ask('Slow question');
    });
    expect(result.current.pending).toBe('Slow question');
    await act(async () => {
      await result.current.ask('Impatient second question');
    });
    expect(h.client.mutate).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe('Slow question');

    await act(async () => {
      slow.resolve(answer());
      await first;
    });
    expect(result.current.pending).toBeNull();
    expect(result.current.lines).toHaveLength(2);
  });

  it('leaves the chat as it was when the question is refused, and keeps the question to ask again', async () => {
    h.client.query.mockResolvedValue(thread());
    h.client.mutate.mockResolvedValue(refusal('RATE_LIMITED', { retry_after_s: 90 }) as never);
    h.client.mutate.mockReset();
    h.client.mutate.mockRejectedValue(refusal('RATE_LIMITED', { retry_after_s: 90 }));
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.load).toBe('ready'));

    await act(async () => {
      await result.current.ask('A private question about salaries');
    });

    expect(result.current.lines).toHaveLength(2);
    expect(result.current.failed).toEqual({ question: 'A private question about salaries', failure: { kind: 'rate', message: 'Server words', minutes: 2 } });
    expect(result.current.pending).toBeNull();
  });

  it('logs why a question failed, without its words', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    h.client.mutate.mockRejectedValue(new Error('socket hang up'));
    const { result } = renderHook(() => useLearningAsk({}));
    await waitFor(() => expect(result.current.load).toBe('ready'));

    await act(async () => {
      await result.current.ask('A private question about salaries');
    });

    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'askAi', { message: 'socket hang up' });
    expect(JSON.stringify(vi.mocked(LEARNING_LOGGER.warn).mock.calls)).not.toContain('salaries');
    expect(result.current.failed?.failure.kind).toBe('generic');
  });

  it('treats an empty answer as a failure, then clears the failure once the question is asked again and answered', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    h.client.mutate.mockResolvedValueOnce({ data: undefined }).mockResolvedValueOnce(answer());
    const { result } = renderHook(() => useLearningAsk({}));
    await waitFor(() => expect(result.current.load).toBe('ready'));

    await act(async () => {
      await result.current.ask('Question');
    });
    expect(result.current.failed?.question).toBe('Question');
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'askAi', { message: 'The server sent no answer' });

    await act(async () => {
      await result.current.ask('Question');
    });
    expect(result.current.failed).toBeNull();
    expect(result.current.lines).toHaveLength(2);
  });
});

describe('moving to another portal or video', () => {
  it('drops an answer that arrives for the chat the person has left, and starts the new chat clean', async () => {
    h.client.query.mockResolvedValueOnce(thread()).mockResolvedValueOnce({ data: { learningAiThread: null } });
    const slow = deferred<ReturnType<typeof answer>>();
    h.client.mutate.mockReturnValue(slow.promise);
    const { result, rerender } = renderHook((props: { portal: string }) => useLearningAsk(props), { initialProps: { portal: 'crm' } });
    await waitFor(() => expect(result.current.load).toBe('ready'));

    let asked: Promise<void> = Promise.resolve();
    act(() => {
      asked = result.current.ask('Question for CRM');
    });
    rerender({ portal: 'finance' });
    await waitFor(() => expect(result.current.load).toBe('ready'));
    expect(result.current.lines).toEqual([]);
    expect(result.current.pending).toBeNull();

    await act(async () => {
      slow.resolve(answer());
      await asked;
    });
    expect(result.current.lines).toEqual([]);
    expect(result.current.canClear).toBe(false);
    expect(h.client.query).toHaveBeenLastCalledWith(expect.objectContaining({ variables: { portal: 'finance', tutorial_id: null } }));
  });

  it('drops a refusal that arrives for the chat the person has left', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    const slow = deferred<never>();
    h.client.mutate.mockReturnValue(slow.promise);
    const { result, rerender } = renderHook((props: { tutorialId: string }) => useLearningAsk(props), { initialProps: { tutorialId: 'v1' } });
    await waitFor(() => expect(result.current.load).toBe('ready'));

    let asked: Promise<void> = Promise.resolve();
    act(() => {
      asked = result.current.ask('Question');
    });
    rerender({ tutorialId: 'v2' });
    await waitFor(() => expect(result.current.load).toBe('ready'));
    await act(async () => {
      slow.reject(new Error('offline'));
      await asked;
    });
    expect(result.current.failed).toBeNull();
  });

  it('drops a chat that is read late for the portal the person has left', async () => {
    const late = deferred<ReturnType<typeof thread>>();
    h.client.query.mockReturnValueOnce(late.promise).mockResolvedValueOnce({ data: { learningAiThread: null } });
    const { result, rerender } = renderHook((props: { portal: string }) => useLearningAsk(props), { initialProps: { portal: 'crm' } });
    rerender({ portal: 'finance' });
    await waitFor(() => expect(result.current.load).toBe('ready'));
    await act(async () => {
      late.resolve(thread());
      await late.promise;
    });
    expect(result.current.lines).toEqual([]);
  });

  it('does not report a late failure to read for the portal the person has left', async () => {
    const late = deferred<never>();
    h.client.query.mockReturnValueOnce(late.promise).mockResolvedValueOnce({ data: { learningAiThread: null } });
    const { result, rerender } = renderHook((props: { portal: string }) => useLearningAsk(props), { initialProps: { portal: 'crm' } });
    rerender({ portal: 'finance' });
    await waitFor(() => expect(result.current.load).toBe('ready'));
    await act(async () => {
      late.reject(new Error('offline'));
      await late.promise.catch(() => undefined);
    });
    expect(result.current.load).toBe('ready');
  });
});

describe('clearing the chat', () => {
  it('asks first, and does nothing when the person says no', async () => {
    h.client.query.mockResolvedValue(thread());
    h.confirm.mockResolvedValue(false);
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.canClear).toBe(true));

    await act(async () => {
      await result.current.clear();
    });

    expect(h.confirm).toHaveBeenCalledWith({
      title: 'Clear this chat?',
      message: 'Your questions and the answers are deleted. This cannot be undone.',
      confirmLabel: 'Clear chat',
      destructive: true,
    });
    expect(h.client.mutate).not.toHaveBeenCalled();
    expect(result.current.lines).toHaveLength(2);
  });

  it('deletes the chat on the server once the person agrees, and shows an empty one', async () => {
    h.client.query.mockResolvedValue(thread());
    h.confirm.mockResolvedValue(true);
    h.client.mutate.mockResolvedValue({ data: { clearLearningAiThread: true } });
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.canClear).toBe(true));

    await act(async () => {
      await result.current.clear();
    });

    expect(h.client.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { thread_id: 'th1' } }));
    expect(result.current.lines).toEqual([]);
    expect(result.current.canClear).toBe(false);
    expect(h.notifySuccess).toHaveBeenCalledWith('Chat cleared');
  });

  it('keeps the chat and says so when the server did not delete it', async () => {
    h.client.query.mockResolvedValue(thread());
    h.confirm.mockResolvedValue(true);
    h.client.mutate.mockResolvedValue({ data: { clearLearningAiThread: false } });
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.canClear).toBe(true));

    await act(async () => {
      await result.current.clear();
    });

    expect(result.current.lines).toHaveLength(2);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't clear the chat.");
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'askClear', { message: 'The server did not clear the chat' });
  });

  it('keeps the chat and says so when the request fails', async () => {
    h.client.query.mockResolvedValue(thread());
    h.confirm.mockResolvedValue(true);
    h.client.mutate.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.canClear).toBe(true));

    await act(async () => {
      await result.current.clear();
    });

    expect(result.current.lines).toHaveLength(2);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't clear the chat.");
  });

  it('has nothing to clear before the first answer, and does not even ask', async () => {
    h.client.query.mockResolvedValue({ data: { learningAiThread: null } });
    const { result } = renderHook(() => useLearningAsk({}));
    await waitFor(() => expect(result.current.load).toBe('ready'));

    await act(async () => {
      await result.current.clear();
    });

    expect(h.confirm).not.toHaveBeenCalled();
    expect(h.client.mutate).not.toHaveBeenCalled();
  });

  it('drops a refusal left over from before the chat was cleared', async () => {
    h.client.query.mockResolvedValue(thread());
    h.client.mutate.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { clearLearningAiThread: true } });
    h.confirm.mockResolvedValue(true);
    const { result } = renderHook(() => useLearningAsk({ portal: 'crm' }));
    await waitFor(() => expect(result.current.canClear).toBe(true));
    await act(async () => {
      await result.current.ask('Question');
    });
    expect(result.current.failed).not.toBeNull();

    await act(async () => {
      await result.current.clear();
    });

    expect(result.current.failed).toBeNull();
  });
});
