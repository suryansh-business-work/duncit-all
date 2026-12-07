/**
 * Speaking a question: the mic turns the box into a live wave; cancel throws the
 * sound away, done puts the words after what was typed, send asks at once; and
 * every way it can go wrong is said. The mic says why it cannot listen, and
 * looks off without asking for the microphone when AI is switched off. Where
 * the browser has a speech engine the words are written live; the arrow beside
 * the mic picks Live or Live + accuracy check, which reads the words on the server.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { notifyError } from '@duncit/dialogs';
import Composer from '../../src/pages/chat/composer/Composer';
import { bootstrap, renderWithProviders } from '../testkit';

const rest = vi.hoisted(() => ({ transcribe: vi.fn() }));
const ai = vi.hoisted(() => ({ off: false }));
vi.mock('../../src/lib/rest', async (importOriginal) => ({ ...(await importOriginal<object>()), transcribeAudio: rest.transcribe }));
vi.mock('@duncit/user-context', async (importOriginal) => ({ ...(await importOriginal<object>()), useAiSwitchedOff: () => ai.off }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifyError: vi.fn() }));

const track = { stop: vi.fn() };
const getUserMedia = vi.fn();

class FakeRecorder {
  stream = { getTracks: () => [track] };
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start = vi.fn();
  stop = () => {
    this.ondataavailable?.({ data: new Blob(['voice']) });
    this.onstop?.();
  };
}

/** The browser's speech engine: hears what the test says, and ends when stopped. */
class FakeEngine {
  static last: FakeEngine | null = null;
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    FakeEngine.last = this;
  }
  start = vi.fn();
  stop = () => this.onend?.();
  abort = vi.fn();
  hear(words: string) {
    this.onresult?.({ results: [Object.assign({ 0: { transcript: words } }, { isFinal: true })] });
  }
}

const boot = bootstrap();
const MIC = 'intel.composer.mic';

/** The composer over a real draft, as the chat page keeps it. */
function draw({ draft = '' }: { draft?: string } = {}) {
  const onSend = vi.fn();
  let startStreaming = () => undefined as void;
  function Harness() {
    const [streaming, setStreaming] = useState(false);
    const [text, setText] = useState(draft);
    startStreaming = () => setStreaming(true);
    return <Composer settings={{ model: 'gpt-4o', effort: '', environment: 'STAGING', sources: [] }} onSettings={vi.fn()} models={boot.models} defaultModel="gpt-4o" deepThinkModel="" environments={['STAGING']} allowedSources={[]} busy={false} streaming={streaming} draft={text} onDraft={setText} onSend={onSend} onStop={vi.fn()} uploadMaxMb={5} uploadTypes={[]} />;
  }
  renderWithProviders(<Harness />);
  return { onSend, startStreaming: () => act(() => startStreaming()) };
}

const box = () => screen.getByRole('textbox', { name: 'intel.composer.placeholder', hidden: true });

const speak = async () => {
  fireEvent.click(screen.getByRole('button', { name: MIC }));
  await screen.findByTestId('dictation-bar');
};

beforeEach(() => {
  ai.off = false;
  track.stop.mockReset();
  vi.mocked(notifyError).mockClear();
  rest.transcribe.mockReset().mockResolvedValue('kitna revenue hua');
  localStorage.clear();
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track] });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});
afterEach(() => vi.unstubAllGlobals());

describe('speaking a question', () => {
  it('shows the wave in place of the box until it is put in the box after what was typed', async () => {
    const { onSend } = draw({ draft: 'Pods today ' });
    await speak();
    expect(screen.getByRole('status')).toHaveTextContent('intel.composer.micListening');
    expect(screen.getByRole('textbox', { name: 'intel.composer.placeholder', hidden: true })).not.toBeVisible();
    expect(screen.getByRole('button', { name: MIC })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micDone' }));
    await waitFor(() => expect(box()).toHaveValue('Pods today kitna revenue hua'));
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.queryByTestId('dictation-bar')).toBeNull();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('sends at once, and empties the box', async () => {
    const { onSend } = draw();
    await speak();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micSend' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('kitna revenue hua', []));
    expect(box()).toHaveValue('');
  });

  it('waits in the box when an answer is still coming', async () => {
    const { onSend, startStreaming } = draw();
    await speak();
    startStreaming();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micSend' }));
    await waitFor(() => expect(box()).toHaveValue('kitna revenue hua'));
    expect(onSend).not.toHaveBeenCalled();
  });

  it('waits in the box when it is longer than a question can be', async () => {
    rest.transcribe.mockResolvedValue('x'.repeat(12_001));
    const { onSend } = draw();
    await speak();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micSend' }));
    await waitFor(() => expect(box()).toHaveValue('x'.repeat(12_001)));
    expect(onSend).not.toHaveBeenCalled();
  });

  it('cancel throws the sound away without reading it', async () => {
    draw({ draft: 'kept' });
    await speak();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micCancel' })));
    expect(screen.queryByTestId('dictation-bar')).toBeNull();
    expect(rest.transcribe).not.toHaveBeenCalled();
    expect(box()).toHaveValue('kept');
  });

  it('reads behind an open box: the bar goes at once, the box is usable, and only the mic waits', async () => {
    let read: (words: string) => void = () => undefined;
    rest.transcribe.mockImplementationOnce(() => new Promise<string>((resolve) => (read = resolve)));
    draw({ draft: 'Pods today' });
    await speak();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micDone' }));
    await waitFor(() => expect(screen.getByTestId('intel-mic-reading')).toHaveTextContent('intel.composer.micReading'));
    expect(screen.queryByTestId('dictation-bar')).toBeNull();
    expect(box()).toBeVisible();
    expect(screen.getByRole('button', { name: MIC })).toBeDisabled();
    fireEvent.change(box(), { target: { value: 'Pods today and' } });
    await act(async () => read('kitna revenue hua'));
    // What was typed meanwhile stays; the words go after it.
    await waitFor(() => expect(box()).toHaveValue('Pods today and kitna revenue hua'));
    expect(screen.queryByTestId('intel-mic-reading')).toBeNull();
  });

  it('says when nothing was heard, and when the words could not be read', async () => {
    rest.transcribe.mockResolvedValueOnce('').mockRejectedValueOnce(new Error('503'));
    draw();
    await speak();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micDone' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('intel.composer.micNothing'));
    await speak();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micDone' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('intel.composer.micFailed'));
  });
});

describe('live words', () => {
  it('are written while speaking in the app language, and are the words in Live, with no server call', async () => {
    vi.stubGlobal('SpeechRecognition', FakeEngine);
    draw();
    await speak();
    expect(FakeEngine.last?.lang).toBe('en-IN');
    act(() => FakeEngine.last?.hear('aaj ke pods'));
    expect(screen.getByTestId('dictation-heard')).toHaveTextContent('aaj ke pods');
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micDone' }));
    await waitFor(() => expect(box()).toHaveValue('aaj ke pods'));
    expect(rest.transcribe).not.toHaveBeenCalled();
  });

  it('are read again on the server after picking Live + accuracy check from the arrow beside the mic', async () => {
    vi.stubGlobal('SpeechRecognition', FakeEngine);
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micModeOpen' }));
    expect(screen.getByText('intel.composer.micModeTitle')).toBeInTheDocument();
    const accurate = screen.getAllByRole('menuitemradio')[1];
    expect(accurate).toHaveTextContent('intel.composer.micModeAccurateHint');
    fireEvent.click(accurate);
    await speak();
    act(() => FakeEngine.last?.hear('aaj ke pod'));
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micDone' }));
    await waitFor(() => expect(box()).toHaveValue('kitna revenue hua'));
    expect(rest.transcribe).toHaveBeenCalledTimes(1);
  });

  it('are not offered in a browser with no engine, and the options say so', () => {
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.micModeOpen' }));
    expect(screen.getByText('intel.composer.micModeUnavailable')).toBeInTheDocument();
  });
});

describe('the mic', () => {
  it('says why it cannot listen', async () => {
    getUserMedia.mockRejectedValueOnce(new Error('denied'));
    draw();
    fireEvent.click(screen.getByRole('button', { name: MIC }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('intel.composer.micDenied'));
    vi.stubGlobal('MediaRecorder', undefined);
    fireEvent.click(screen.getByRole('button', { name: MIC }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('intel.composer.micUnsupported'));
    expect(screen.queryByTestId('dictation-bar')).toBeNull();
  });

  it('looks off and says why when AI is switched off for the person, without asking for the microphone', async () => {
    const { listenForAiLimit } = await import('@duncit/utils');
    const heard = vi.fn();
    const stopListening = listenForAiLimit(heard);
    ai.off = true;
    draw();
    const mic = screen.getByRole('button', { name: MIC });
    expect(mic).toHaveAttribute('aria-disabled', 'true');
    expect(mic).toBeEnabled();
    fireEvent.click(mic);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ reason: 'BLOCKED', scope: 'USER' }));
    expect(getUserMedia).not.toHaveBeenCalled();
    stopListening();
  });
});
