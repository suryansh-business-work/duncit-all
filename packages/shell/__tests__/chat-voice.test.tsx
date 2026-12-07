/**
 * The voice kit every staff portal chat shares: the round send, the mic pill,
 * the recording strip, and the hooks that read a recording again on the server.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  notifyError: vi.fn(),
  raiseAiLimit: vi.fn(),
  endDictation: vi.fn(),
  useDictation: vi.fn(),
  off: { value: false },
  warn: vi.fn(),
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<object>()), notifyError: mocks.notifyError }));
vi.mock('@duncit/user-context', async (importOriginal) => ({ ...(await importOriginal<object>()), useAiSwitchedOff: () => mocks.off.value }));
vi.mock('@duncit/logs', async (importOriginal) => ({ ...(await importOriginal<object>()), createLogger: () => ({ warn: mocks.warn, error: vi.fn(), info: vi.fn() }) }));
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  endDictation: mocks.endDictation,
  raiseAiLimit: mocks.raiseAiLimit,
}));
vi.mock('@duncit/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useDictation: mocks.useDictation }));

import {
  blobToBase64,
  ChatMicButton,
  ChatSendButton,
  ChatVoiceStrip,
  formTextSetter,
  TRANSCRIBE_CHAT_AUDIO,
  useChatTranscriber,
  useChatVoice,
  type ChatVoice,
} from '../src/chat-voice';

const dictationIn = (phase: 'IDLE' | 'LISTENING' | 'READING' = 'IDLE') => ({
  phase,
  levels: [0.2, 0.4, 0.1],
  heard: 'hello the',
  mode: 'LIVE' as const,
  setMode: vi.fn(),
  liveSupported: true,
  start: vi.fn(async () => null as 'UNSUPPORTED' | 'PERMISSION' | null),
  stop: vi.fn(async () => null),
  cancel: vi.fn(async () => undefined),
});

const voiceIn = (phase: 'IDLE' | 'LISTENING' | 'READING' = 'IDLE'): ChatVoice =>
  ({ dictation: dictationIn(phase), end: vi.fn(), speaking: phase === 'LISTENING', reading: phase === 'READING' }) as unknown as ChatVoice;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.off.value = false;
  mocks.useDictation.mockReturnValue(dictationIn());
});

describe('ChatSendButton', () => {
  it('is a disabled round send while there is nothing to send', () => {
    render(<ChatSendButton canSend={false} />);
    const button = screen.getByTestId('chat-send');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-label', 'Send');
    expect(button).toHaveAttribute('type', 'submit');
  });

  it('sends on click when it has a handler, as a plain button', () => {
    const onClick = vi.fn();
    render(<ChatSendButton canSend onClick={onClick} testId="reel-chat-send" />);
    const button = screen.getByTestId('reel-chat-send');
    expect(button).toHaveAttribute('type', 'button');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner and says it is sending, never a blank button, while a message is on its way', () => {
    render(<ChatSendButton canSend sending />);
    const button = screen.getByTestId('chat-send');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-label', 'Sending…');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

describe('ChatVoiceStrip', () => {
  it('shows the recording bar while listening, and each way out ends the dictation that way', () => {
    const voice = voiceIn('LISTENING');
    render(<ChatVoiceStrip voice={voice} />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop and edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop and send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(voice.end).toHaveBeenNthCalledWith(1, 'KEEP');
    expect(voice.end).toHaveBeenNthCalledWith(2, 'SEND');
    expect(voice.end).toHaveBeenNthCalledWith(3, 'CANCEL');
  });

  it('says the words are being read once listening stops', () => {
    render(<ChatVoiceStrip voice={voiceIn('READING')} />);
    expect(screen.getByRole('status')).toHaveTextContent('Turning your voice into text…');
  });

  it('draws nothing at rest', () => {
    const { container } = render(<ChatVoiceStrip voice={voiceIn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ChatMicButton', () => {
  it('starts listening when the mic is pressed', async () => {
    const voice = voiceIn();
    render(<ChatMicButton voice={voice} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speak your message' }));
    await waitFor(() => expect(voice.dictation.start).toHaveBeenCalledTimes(1));
    expect(mocks.notifyError).not.toHaveBeenCalled();
  });

  it.each([
    ['UNSUPPORTED', 'Voice input is not supported in this browser.'],
    ['PERMISSION', 'Microphone access was refused. Allow it in the browser to speak a message.'],
  ] as const)('says why it could not listen when the browser refuses (%s)', async (refusal, message) => {
    const voice = voiceIn();
    vi.mocked(voice.dictation.start).mockResolvedValueOnce(refusal);
    render(<ChatMicButton voice={voice} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speak your message' }));
    await waitFor(() => expect(mocks.notifyError).toHaveBeenCalledWith(message));
  });

  it('offers the voice typing modes behind its up arrow', () => {
    render(<ChatMicButton voice={voiceIn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voice typing options' }));
    expect(screen.getByText('Live + accuracy check')).toBeInTheDocument();
  });

  it('is waiting, not pressable, while the last words are still being read, or when the chat is disabled', () => {
    const { rerender } = render(<ChatMicButton voice={voiceIn('READING')} />);
    expect(screen.getByRole('button', { name: 'Speak your message' })).toBeDisabled();
    rerender(<ChatMicButton voice={voiceIn()} disabled />);
    expect(screen.getByRole('button', { name: 'Speak your message' })).toBeDisabled();
  });
});

describe('formTextSetter', () => {
  it('writes the new text, or what an updater makes of the current text', () => {
    const write = vi.fn();
    const set = formTextSetter(() => 'hello', write);
    set('fresh');
    set((current) => `${current} there`);
    expect(write.mock.calls).toEqual([['fresh'], ['hello there']]);
  });
});

describe('blobToBase64', () => {
  /** A FileReader that answers with what a test gives it. */
  const fakeReader = (answer: (reader: { result: unknown; error: Error | null; onload?: () => void; onerror?: () => void }) => void) =>
    vi.spyOn(globalThis, 'FileReader').mockImplementation(function (this: object) {
      const reader = { result: null as unknown, error: null as Error | null, onload: undefined, onerror: undefined, readAsDataURL: () => answer(reader) };
      return reader as unknown as FileReader;
    } as unknown as () => FileReader);

  it("fails with the reader's own error when the recording cannot be read", async () => {
    const failure = new Error('disk gone');
    const spy = fakeReader((reader) => {
      reader.error = failure;
      reader.onerror?.();
    });
    await expect(blobToBase64(new Blob(['x']))).rejects.toBe(failure);
    spy.mockRestore();
  });

  it('fails with a plain sentence when the reader names no error', async () => {
    const spy = fakeReader((reader) => reader.onerror?.());
    await expect(blobToBase64(new Blob(['x']))).rejects.toThrow('The recording could not be read.');
    spy.mockRestore();
  });

  it('gives an empty string when the reader returns no text', async () => {
    const spy = fakeReader((reader) => {
      reader.result = new ArrayBuffer(1);
      reader.onload?.();
    });
    await expect(blobToBase64(new Blob(['x']))).resolves.toBe('');
    spy.mockRestore();
  });

  it('gives the recording as base64 without the data-URL lead', async () => {
    await expect(blobToBase64(new Blob(['voice'], { type: 'audio/webm' }))).resolves.toBe(btoa('voice'));
  });
});

const transcribed = (text: string | null, mime = 'audio/webm') => ({
  request: { query: TRANSCRIBE_CHAT_AUDIO, variables: { input: { audio_base64: btoa('voice'), mime, language: 'en' } } },
  result: { data: text === null ? null : { transcribeChatAudio: { text } } },
});
const withMocks =
  (mocked: ReturnType<typeof transcribed>[]) =>
  ({ children }: { children: ReactNode }) => <MockedProvider mocks={mocked}>{children}</MockedProvider>;

describe('useChatTranscriber', () => {
  it('reads the recording on the server and gives back the words, trimmed', async () => {
    const { result } = renderHook(() => useChatTranscriber('en'), { wrapper: withMocks([transcribed('  namaste  ')]) });
    await expect(result.current(new Blob(['voice'], { type: 'audio/webm' }))).resolves.toBe('namaste');
  });

  it('sends a recording with no stated type as webm, and answers null when nothing was heard', async () => {
    const { result } = renderHook(() => useChatTranscriber('en'), { wrapper: withMocks([transcribed('   ')]) });
    await expect(result.current(new Blob(['voice']))).resolves.toBeNull();
  });

  it('answers null when the server sends no answer at all', async () => {
    const { result } = renderHook(() => useChatTranscriber('en'), { wrapper: withMocks([transcribed(null)]) });
    await expect(result.current(new Blob(['voice'], { type: 'audio/webm' }))).resolves.toBeNull();
  });
});

describe('useChatVoice', () => {
  const box = () => ({ text: '  typed  ', setText: vi.fn(), send: vi.fn() });
  const wrapper = withMocks([]);

  it('reports the phase of the dictation it drives', () => {
    mocks.useDictation.mockReturnValue(dictationIn('LISTENING'));
    const { result, rerender } = renderHook(() => useChatVoice(box()), { wrapper });
    expect(result.current).toMatchObject({ speaking: true, reading: false });
    mocks.useDictation.mockReturnValue(dictationIn('READING'));
    rerender();
    expect(result.current).toMatchObject({ speaking: false, reading: true });
  });

  it('ends with what is typed so far and the box to put the words in', async () => {
    mocks.endDictation.mockResolvedValueOnce(true);
    const b = box();
    const { result } = renderHook(() => useChatVoice(b), { wrapper });
    act(() => result.current.end('SEND'));
    await waitFor(() => expect(mocks.endDictation).toHaveBeenCalledWith('SEND', expect.anything(), { typed: 'typed', setText: b.setText, send: b.send }));
    expect(mocks.notifyError).not.toHaveBeenCalled();
  });

  it('says so when nothing was heard', async () => {
    mocks.endDictation.mockResolvedValueOnce(false);
    const { result } = renderHook(() => useChatVoice(box()), { wrapper });
    act(() => result.current.end('KEEP'));
    await waitFor(() => expect(mocks.notifyError).toHaveBeenCalledWith('Nothing could be heard. Try again closer to the microphone.'));
  });

  it('logs and says so when the second reading fails, leaving the live words in the box', async () => {
    const failure = new Error('reader down');
    mocks.endDictation.mockRejectedValueOnce(failure);
    const { result } = renderHook(() => useChatVoice(box()), { wrapper });
    act(() => result.current.end('KEEP'));
    await waitFor(() => expect(mocks.notifyError).toHaveBeenCalledWith('Your voice message could not be transcribed. Try again or type it.'));
    expect(mocks.warn).toHaveBeenCalledWith('chat-voice', 'dictation', { error: failure });
  });
});

describe('ChatMicButton when AI is switched off', () => {
  it('raises the AI notice instead of listening', async () => {
    mocks.off.value = true;
    const voice = voiceIn();
    render(<ChatMicButton voice={voice} />);
    const mic = screen.getByRole('button', { name: 'Speak your message' });
    // It stays pressable while off, so pressing it explains why.
    expect(mic).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(mic);
    await waitFor(() => expect(mocks.raiseAiLimit).toHaveBeenCalledTimes(1));
    expect(voice.dictation.start).not.toHaveBeenCalled();
  });
});
