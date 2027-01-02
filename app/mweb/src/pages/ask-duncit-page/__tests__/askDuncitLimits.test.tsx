import '@testing-library/jest-dom/vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForAiLimit } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';

/** Ask Duncit's stream and voice pass no Apollo link, so each raises the AI limit dialog itself. */
const socket = vi.hoisted(() => ({ handlers: new Map<string, (event: unknown) => void>(), on: vi.fn(), disconnect: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: () => socket }));
const notified = vi.hoisted(() => ({ notifyError: vi.fn() }));
vi.mock('../../../components/notify', () => notified);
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
  notified.notifyError.mockReset();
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

describe('reading an answer aloud that is no longer wanted', () => {
  const clip = { ok: true, blob: async () => new Blob(['mp3']) } as unknown as Response;
  const played = vi.fn(async () => undefined);
  const paused = vi.fn();

  beforeEach(() => {
    played.mockClear();
    paused.mockClear();
    vi.stubGlobal('Audio', class { play = played; pause = paused; onended = null; });
    URL.createObjectURL = vi.fn(() => 'blob:clip');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** A voice reply the test releases when it chooses. */
  const holdReply = () => {
    let resolve: (value: Response) => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      () =>
        new Promise<Response>((ok, no) => {
          resolve = ok;
          reject = no;
        })
    );
    return { ok: () => resolve(clip), fail: () => reject(new TypeError('offline')) };
  };

  it('plays only the answer asked for last', async () => {
    const first = holdReply();
    const { result } = renderHook(() => useVoice('MEMBER'));
    let slow: Promise<boolean> = Promise.resolve(false);
    act(() => {
      slow = result.current.speak('m1', 'One');
    });
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(clip);
    await act(async () => {
      await result.current.speak('m2', 'Two');
    });
    await act(async () => {
      first.ok();
      expect(await slow).toBe(true);
    });
    expect(played).toHaveBeenCalledTimes(1);
    expect(result.current.speakingId).toBe('m2');
  });

  it('plays nothing once the page is left', async () => {
    const pending = holdReply();
    const { result, unmount } = renderHook(() => useVoice('MEMBER'));
    let slow: Promise<boolean> = Promise.resolve(false);
    act(() => {
      slow = result.current.speak('m1', 'One');
    });
    unmount();
    pending.ok();
    await act(async () => {
      await slow;
    });
    expect(played).not.toHaveBeenCalled();
  });

  it('says so when it cannot be read, but not for one already stopped', async () => {
    const pending = holdReply();
    const { result } = renderHook(() => useVoice('MEMBER'));
    let slow: Promise<boolean> = Promise.resolve(false);
    act(() => {
      slow = result.current.speak('m1', 'One');
    });
    act(() => result.current.stopSpeaking());
    await act(async () => {
      pending.fail();
      expect(await slow).toBe(true);
    });
    expect(notified.notifyError).not.toHaveBeenCalled();
    vi.mocked(globalThis.fetch).mockRejectedValueOnce(new TypeError('offline'));
    await act(async () => {
      expect(await result.current.speak('m2', 'Two')).toBe(false);
    });
    expect(notified.notifyError).toHaveBeenCalledWith(fallbackT('askDuncit.errors.INTERNAL'));
  });
});
