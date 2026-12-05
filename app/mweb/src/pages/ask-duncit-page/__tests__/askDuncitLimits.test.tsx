import '@testing-library/jest-dom/vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForAiLimit } from '@duncit/utils';

/** Ask Duncit's stream and voice pass no Apollo link, so each raises the AI limit dialog itself. */
const socket = vi.hoisted(() => ({ handlers: new Map<string, (event: unknown) => void>(), on: vi.fn(), disconnect: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: () => socket }));
/** The recorder is the shared one: what this app adds is how the words are read. */
const recorder = vi.hoisted(() => ({ transcribe: null as null | ((audio: Blob) => Promise<string | null>), options: null as null | { lang: string } }));
vi.mock('@duncit/ui', () => ({
  useDictation: (transcribe: (audio: Blob) => Promise<string | null>, options: { lang: string }) => {
    recorder.transcribe = transcribe;
    recorder.options = options;
    return { phase: 'IDLE', levels: [] };
  },
}));

import { useAskDuncitSocket } from '../useAskDuncitSocket';
import { useVoice } from '../useVoice';

const heard = vi.fn();

beforeEach(() => {
  heard.mockReset();
  socket.handlers.clear();
  socket.on.mockImplementation((event: string, handler: (payload: unknown) => void) => {
    socket.handlers.set(event, handler);
  });
  localStorage.setItem('token', 'jwt');
});

describe('a streamed answer', () => {
  it('raises the dialog for one a limit stopped, and still fails the message', () => {
    const stop = listenForAiLimit(heard);
    const onError = vi.fn();
    renderHook(() => useAskDuncitSocket({ onDelta: vi.fn(), onTool: vi.fn(), onAction: vi.fn(), onDone: vi.fn(), onError, onReconnect: vi.fn() }));
    const fail = socket.handlers.get('askDuncit:error');
    act(() => fail?.({ message_id: 'm1', code: 'UPSTREAM' }));
    expect(heard).not.toHaveBeenCalled();
    act(() => fail?.({ message_id: 'm2', code: 'LIMIT_REACHED' }));
    expect(heard).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls.map(([event]) => event.message_id)).toEqual(['m1', 'm2']);
    stop();
  });
});

describe('reading what was said', () => {
  const read = async (response: Partial<Response> | Error) => {
    const fetched = vi.spyOn(globalThis, 'fetch');
    if (response instanceof Error) fetched.mockRejectedValue(response);
    else fetched.mockResolvedValue(response as Response);
    renderHook(() => useVoice('HOST'));
    const words = await recorder.transcribe?.(new Blob(['voice'], { type: 'audio/webm;codecs=opus' }));
    return { words, fetched };
  };

  it("listens live in the app's language", () => {
    renderHook(() => useVoice('HOST'));
    expect(recorder.options).toEqual({ lang: 'en-IN' });
  });

  it('sends the recording as this app, for the role, and hands back the words', async () => {
    const { words, fetched } = await read({ ok: true, json: async () => ({ text: '  kal ke pods ' }) });
    expect(words).toBe('kal ke pods');
    const [url, init] = fetched.mock.calls[0];
    expect(String(url)).toContain('/ask-duncit/transcribe?role=HOST');
    expect(init?.headers).toMatchObject({ 'Content-Type': 'audio/webm', 'x-duncit-surface': 'MWEB', Authorization: 'Bearer jwt' });
    fetched.mockRestore();
  });

  it('is nothing when no words came back, when a limit refused it (with the dialog), or when offline', async () => {
    const stop = listenForAiLimit(heard);
    const empty = await read({ ok: true, json: async () => ({}) });
    expect(empty.words).toBeNull();
    empty.fetched.mockRestore();
    const limited = await read({ ok: false, status: 403, json: async () => ({ error: 'LIMIT_REACHED' }) });
    expect(limited.words).toBeNull();
    expect(heard).toHaveBeenCalledTimes(1);
    limited.fetched.mockRestore();
    const offline = await read(new TypeError('Failed to fetch'));
    expect(offline.words).toBeNull();
    offline.fetched.mockRestore();
    stop();
  });
});

describe('reading an answer aloud', () => {
  const answerWith = (response: Partial<Response>) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(response as Response);

  it('names this app on the call, and raises the dialog when a limit refused it', async () => {
    const stop = listenForAiLimit(heard);
    const fetched = answerWith({ ok: false, status: 403, json: async () => ({ error: 'LIMIT_REACHED' }) });
    const { result } = renderHook(() => useVoice('MEMBER'));
    await act(async () => {
      await result.current.speak('m1', 'Hello');
    });
    await waitFor(() => expect(heard).toHaveBeenCalledTimes(1));
    const [, init] = fetched.mock.calls[0];
    expect(init?.headers).toMatchObject({ 'x-duncit-surface': 'MWEB', 'x-duncit-app': 'mweb', Authorization: 'Bearer jwt' });
    stop();
    fetched.mockRestore();
  });

  it('stays quiet for another refusal, even one with no body, and for a signed-out reader', async () => {
    localStorage.removeItem('token');
    const stop = listenForAiLimit(heard);
    const fetched = answerWith({ ok: false, status: 502, json: () => Promise.reject(new Error('not json')) });
    const { result } = renderHook(() => useVoice('MEMBER'));
    await act(async () => {
      await result.current.speak('m1', 'Hello');
    });
    expect(heard).not.toHaveBeenCalled();
    expect(fetched.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
    stop();
    fetched.mockRestore();
  });
});
