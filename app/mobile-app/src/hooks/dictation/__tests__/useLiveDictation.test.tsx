import { act, renderHook } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { DICTATION_BARS, DICTATION_TICK_MS, type DictationMode } from '@duncit/utils';

import {
  LIVE_STOP_WAIT_MS,
  liveDictationAvailable,
  useLiveDictation,
} from '@/hooks/dictation/useLiveDictation';

/**
 * Live dictation on a phone: the recognizer writes the words while somebody
 * speaks (Android in segments, iOS as one growing text), its volume draws the
 * wave, it listens again after a pause on older Android, and the words follow
 * the mode: live at once, or its recording read on the server in Live +
 * accuracy check, the live words standing in when that cannot happen.
 */

type Handler = (event: never) => void;
const handlers = new Map<string, Handler>();
const speech = jest.mocked(ExpoSpeechRecognitionModule);
const emit = (name: string, event: unknown = null) =>
  act(() => handlers.get(name)?.(event as never));
const hear = (transcript: string, isFinal: boolean) =>
  emit('result', { isFinal, results: [{ transcript }] });

beforeEach(() => {
  jest.clearAllMocks();
  handlers.clear();
  jest.mocked(useSpeechRecognitionEvent).mockImplementation((name, handler) => {
    handlers.set(name, handler as Handler);
  });
  speech.requestPermissionsAsync.mockResolvedValue({ granted: true } as never);
  speech.supportsRecording.mockReturnValue(true);
  // A stopped recognizer hands over its last words and ends.
  speech.stop.mockImplementation(() => handlers.get('end')?.(null as never));
  speech.start.mockImplementation(() => undefined);
});

const readClip = jest.fn(
  async (_uri: string, _mime: string): Promise<string | null> => 'kal ke pods dikhao',
);

const render = (mode: DictationMode = 'LIVE') =>
  renderHook(() => useLiveDictation('hi-IN', mode, readClip));

const listen = async (hook: ReturnType<typeof render>) => {
  let refused: string | null = 'unset';
  await act(async () => {
    refused = await hook.result.current.start();
  });
  expect(refused).toBeNull();
};

const finish = async (hook: ReturnType<typeof render>) => {
  let words: string | null = 'unset';
  await act(async () => {
    words = await hook.result.current.stop();
  });
  return words;
};

describe('useLiveDictation', () => {
  it('listens in the language given, writes the words and the wave live, and keeps them in Live', async () => {
    const hook = render();
    await listen(hook);
    expect(speech.start).toHaveBeenCalledWith(
      expect.objectContaining({
        lang: 'hi-IN',
        interimResults: true,
        continuous: true,
        volumeChangeEventOptions: { enabled: true, intervalMillis: DICTATION_TICK_MS },
        recordingOptions: undefined,
      }),
    );
    expect(hook.result.current.phase).toBe('LISTENING');
    hear('kal ke', false);
    expect(hook.result.current.heard).toBe('kal ke');
    hear('kal ke', true);
    hear('pods', false);
    expect(hook.result.current.heard).toBe('kal ke pods');
    emit('volumechange', { value: 5 });
    expect(hook.result.current.levels).toHaveLength(DICTATION_BARS);
    expect(hook.result.current.levels.at(-1)).toBe(0.5);
    expect(await finish(hook)).toBe('kal ke pods');
    expect(readClip).not.toHaveBeenCalled();
    expect(hook.result.current.phase).toBe('IDLE');
    expect(hook.result.current.heard).toBe('');
  });

  it('joins Android segments, and is nothing when nobody spoke', async () => {
    const hook = render();
    await listen(hook);
    hear('kal ke', true);
    hear('pods', true);
    emit('result', { isFinal: false, results: [] });
    expect(hook.result.current.heard).toBe('kal ke pods');
    expect(await finish(hook)).toBe('kal ke pods');
    await listen(hook);
    expect(await finish(hook)).toBeNull();
  });

  it('in Live + accuracy check keeps the recording, and the server reads it', async () => {
    const hook = render('LIVE_ACCURATE');
    await listen(hook);
    expect(speech.start).toHaveBeenCalledWith(
      expect.objectContaining({
        recordingOptions: {
          persist: true,
          outputSampleRate: 16000,
          outputEncoding: 'pcmFormatInt16',
        },
      }),
    );
    hear('kal ke pod', true);
    emit('audioend', { uri: 'file:///cache/recording.wav' });
    expect(await finish(hook)).toBe('kal ke pods dikhao');
    expect(readClip).toHaveBeenCalledWith('file:///cache/recording.wav', 'audio/wav');
  });

  it('in Live + accuracy check keeps the live words where the phone cannot record, or the server fails', async () => {
    speech.supportsRecording.mockReturnValue(false);
    const hook = render('LIVE_ACCURATE');
    await listen(hook);
    expect(speech.start).toHaveBeenCalledWith(
      expect.objectContaining({ recordingOptions: undefined }),
    );
    hear('kal ke pods', true);
    expect(await finish(hook)).toBe('kal ke pods');
    expect(readClip).not.toHaveBeenCalled();
    speech.supportsRecording.mockReturnValue(true);
    readClip.mockRejectedValueOnce(new Error('offline'));
    await listen(hook);
    hear('kal ke pods', true);
    emit('audioend', { uri: 'file:///cache/recording.wav' });
    expect(await finish(hook)).toBe('kal ke pods');
  });

  it('listens again after a pause, and then does not read a recording that misses the first part', async () => {
    const hook = render('LIVE_ACCURATE');
    await listen(hook);
    hear('kal ke', false);
    emit('error', { error: 'no-speech' });
    emit('end');
    expect(speech.start).toHaveBeenCalledTimes(2);
    hear('pods', true);
    emit('audioend', { uri: 'file:///cache/second.wav' });
    expect(await finish(hook)).toBe('kal ke pods');
    expect(readClip).not.toHaveBeenCalled();
  });

  it('stops listening again when the recognizer breaks off or refuses, keeping what it heard', async () => {
    const hook = render();
    await listen(hook);
    hear('kal ke', false);
    emit('error', { error: 'network' });
    emit('end');
    expect(speech.start).toHaveBeenCalledTimes(1);
    expect(await finish(hook)).toBe('kal ke');
    await listen(hook);
    hear('pods', true);
    speech.start.mockImplementationOnce(() => {
      throw new Error('busy');
    });
    emit('end');
    // It never answers the stop: the wait ends on its own.
    speech.stop.mockImplementationOnce(() => undefined);
    jest.useFakeTimers();
    let words: string | null = 'unset';
    await act(async () => {
      const done = hook.result.current.stop().then((heard) => {
        words = heard;
      });
      jest.advanceTimersByTime(LIVE_STOP_WAIT_MS);
      await done;
    });
    jest.useRealTimers();
    expect(words).toBe('pods');
  });

  it('says why it cannot listen', async () => {
    const hook = render();
    speech.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    await act(async () => expect(await hook.result.current.start()).toBe('PERMISSION'));
    speech.start.mockImplementationOnce(() => {
      throw new Error('no service');
    });
    await act(async () => expect(await hook.result.current.start()).toBe('UNSUPPORTED'));
    expect(hook.result.current.phase).toBe('IDLE');
  });

  it('cancel throws the words away, and nothing happens when it is not listening', async () => {
    const hook = render();
    for (const name of ['result', 'volumechange', 'error', 'audioend', 'end'])
      emit(name, {
        isFinal: true,
        results: [{ transcript: 'x' }],
        value: 5,
        error: 'network',
        uri: 'u',
      });
    expect(hook.result.current.heard).toBe('');
    await act(async () => {
      await hook.result.current.cancel();
    });
    expect(await finish(hook)).toBeNull();
    await listen(hook);
    hear('kal ke', false);
    await act(async () => {
      await hook.result.current.cancel();
    });
    expect(speech.abort).toHaveBeenCalledTimes(1);
    expect(hook.result.current.phase).toBe('IDLE');
    expect(hook.result.current.heard).toBe('');
  });
});

describe('liveDictationAvailable', () => {
  it('asks the phone, and is false when the phone cannot answer', () => {
    speech.isRecognitionAvailable.mockReturnValueOnce(true);
    expect(liveDictationAvailable()).toBe(true);
    speech.isRecognitionAvailable.mockImplementationOnce(() => {
      throw new Error('no module');
    });
    expect(liveDictationAvailable()).toBe(false);
  });
});
