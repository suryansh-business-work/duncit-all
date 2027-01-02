import { act, renderHook } from '@testing-library/react-native';
import {
  AudioModule,
  createAudioPlayer,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { AI_LIMIT_ERROR_CODE, ASK_DUNCIT_TRANSCRIBE_PATH, DICTATION_BARS } from '@duncit/utils';

import { useAskDuncitVoice } from '@/hooks/useAskDuncitVoice';
import { getAuthToken } from '@/services/auth-token';
import { raiseAiLimit } from '@/stores/ai-limit.store';

/**
 * Ask Duncit's native voice: the microphone listens with a live wave and the
 * clip is read by the server once; answers are read aloud from its MP3.
 */

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  EncodingType: { Base64: 'base64' },
  readAsStringAsync: jest.fn(async () => 'Y2xpcA=='),
  writeAsStringAsync: jest.fn(async () => undefined),
}));
jest.mock('@/services/auth-token', () => ({ getAuthToken: jest.fn(async () => 'token-1') }));
jest.mock('@/stores/ai-limit.store', () => ({ raiseAiLimit: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

const recorder = {
  uri: 'file:///cache/clip.m4a' as string | null,
  prepareToRecordAsync: jest.fn(async () => undefined),
  record: jest.fn(),
  stop: jest.fn(async () => undefined),
};
const fetchMock = jest.fn();
const reply = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  json: async () => body,
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
});

beforeEach(() => {
  jest.clearAllMocks();
  recorder.uri = 'file:///cache/clip.m4a';
  jest.mocked(useAudioRecorder).mockReturnValue(recorder as never);
  jest.mocked(useAudioRecorderState).mockReturnValue({ isRecording: false } as never);
  global.fetch = fetchMock as unknown as typeof fetch;
});

const listening = async () => {
  const hook = renderHook(() => useAskDuncitVoice('member'));
  let refused: string | null = 'unset';
  await act(async () => {
    refused = await hook.result.current.dictation.start();
  });
  expect(refused).toBeNull();
  return hook;
};

describe('dictation', () => {
  it('starts listening with a flat wave once the microphone is allowed', async () => {
    const hook = await listening();
    expect(hook.result.current.dictation.phase).toBe('LISTENING');
    expect(hook.result.current.dictation.levels).toHaveLength(DICTATION_BARS);
    expect(recorder.record).toHaveBeenCalledTimes(1);
    expect(setAudioModeAsync).toHaveBeenCalledWith({
      allowsRecording: true,
      playsInSilentMode: true,
    });
  });

  it('says so when the microphone is refused, or cannot record at all', async () => {
    jest.mocked(AudioModule.requestRecordingPermissionsAsync).mockResolvedValueOnce({
      granted: false,
    } as never);
    const hook = renderHook(() => useAskDuncitVoice('member'));
    await act(async () => {
      expect(await hook.result.current.dictation.start()).toBe('PERMISSION');
    });
    recorder.prepareToRecordAsync.mockRejectedValueOnce(new Error('busy'));
    await act(async () => {
      expect(await hook.result.current.dictation.start()).toBe('UNSUPPORTED');
    });
    expect(hook.result.current.dictation.phase).toBe('IDLE');
    expect(recorder.record).not.toHaveBeenCalled();
  });

  it('draws each reading of the meter as the newest bar, only while listening', async () => {
    const hook = renderHook(() => useAskDuncitVoice('member'));
    jest.mocked(useAudioRecorderState).mockReturnValue({ metering: -25 } as never);
    hook.rerender({});
    expect(hook.result.current.dictation.levels.every((level) => level === 0)).toBe(true);
    await act(async () => {
      await hook.result.current.dictation.start();
    });
    jest.mocked(useAudioRecorderState).mockReturnValue({ metering: 0 } as never);
    hook.rerender({});
    expect(hook.result.current.dictation.levels.at(-1)).toBe(1);
  });

  it('reads the clip once on stop and gives back the words', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { text: '  show my pods ' }));
    const hook = await listening();
    let heard: string | null = null;
    await act(async () => {
      heard = await hook.result.current.dictation.stop();
    });
    expect(heard).toBe('show my pods');
    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(FileSystem.readAsStringAsync).toHaveBeenCalledWith('file:///cache/clip.m4a', {
      encoding: 'base64',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain(`${ASK_DUNCIT_TRANSCRIBE_PATH}?role=member`);
    expect(init.headers.Authorization).toBe('Bearer token-1');
    expect(JSON.parse(init.body)).toEqual({ audio_base64: 'Y2xpcA==', mime: 'audio/mp4' });
    expect(hook.result.current.dictation.phase).toBe('IDLE');
  });

  it('hears nothing when there is no clip, no words, or the server refuses', async () => {
    const stopOnce = async () => {
      const hook = await listening();
      let heard: string | null = 'unset';
      await act(async () => {
        heard = await hook.result.current.dictation.stop();
      });
      expect(hook.result.current.dictation.phase).toBe('IDLE');
      return heard;
    };
    recorder.uri = null;
    expect(await stopOnce()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    recorder.uri = 'file:///cache/clip.m4a';
    jest.mocked(getAuthToken).mockResolvedValueOnce(null);
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    expect(await stopOnce()).toBeNull();
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();

    fetchMock.mockResolvedValueOnce(reply(429, { error: AI_LIMIT_ERROR_CODE }));
    expect(await stopOnce()).toBeNull();
    expect(raiseAiLimit).toHaveBeenCalledWith(
      expect.objectContaining({ reason: expect.any(String) }),
    );
  });

  it('does nothing on stop or cancel when it is not listening', async () => {
    const hook = renderHook(() => useAskDuncitVoice('member'));
    await act(async () => {
      expect(await hook.result.current.dictation.stop()).toBeNull();
      await hook.result.current.dictation.cancel();
    });
    expect(recorder.stop).not.toHaveBeenCalled();
  });

  it('throws the recording away on cancel, even when the recorder will not stop cleanly', async () => {
    const hook = await listening();
    await act(async () => {
      await hook.result.current.dictation.cancel();
    });
    expect(hook.result.current.dictation.phase).toBe('IDLE');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setAudioModeAsync).toHaveBeenLastCalledWith({
      allowsRecording: false,
      playsInSilentMode: true,
    });

    const again = await listening();
    recorder.stop.mockRejectedValueOnce(new Error('already stopped'));
    await act(async () => {
      await again.result.current.dictation.cancel();
    });
    expect(again.result.current.dictation.phase).toBe('IDLE');
  });
});

describe('leaving while it records', () => {
  it('gives the audio session back to playback, and only then', async () => {
    const idle = renderHook(() => useAskDuncitVoice('member'));
    idle.unmount();
    expect(setAudioModeAsync).not.toHaveBeenCalled();

    const hook = await listening();
    jest.mocked(setAudioModeAsync).mockRejectedValueOnce(new Error('session gone'));
    await act(async () => hook.unmount());
    expect(setAudioModeAsync).toHaveBeenLastCalledWith({
      allowsRecording: false,
      playsInSilentMode: true,
    });
  });
});

describe('live dictation', () => {
  const speech = jest.mocked(ExpoSpeechRecognitionModule);
  const handlers = new Map<string, (event: never) => void>();

  beforeEach(() => {
    handlers.clear();
    jest.mocked(useSpeechRecognitionEvent).mockImplementation((name, handler) => {
      handlers.set(name, handler as (event: never) => void);
    });
    speech.stop.mockImplementation(() => handlers.get('end')?.(null as never));
  });
  afterEach(() => speech.isRecognitionAvailable.mockReturnValue(false));

  const liveHook = () => {
    speech.isRecognitionAvailable.mockReturnValue(true);
    return renderHook(() => useAskDuncitVoice('member'));
  };

  it('stops the recognizer when the screen is left, which would otherwise keep listening', async () => {
    const hook = liveHook();
    await act(async () => {
      expect(await hook.result.current.dictation.start()).toBeNull();
    });
    hook.unmount();
    expect(speech.abort).toHaveBeenCalledTimes(1);
    act(() => handlers.get('end')?.(null as never));
    expect(speech.start).toHaveBeenCalledTimes(1);
  });

  it('never starts listening when the screen was left while permission was being asked', async () => {
    let allow: () => void = () => undefined;
    speech.requestPermissionsAsync.mockImplementationOnce(
      () => new Promise((resolve) => (allow = () => resolve({ granted: true } as never))),
    );
    const hook = liveHook();
    const starting = hook.result.current.dictation.start();
    hook.unmount();
    allow();
    await act(async () => expect(await starting).toBeNull());
    expect(speech.start).not.toHaveBeenCalled();
    expect(speech.abort).not.toHaveBeenCalled();
  });

  it('says it cannot listen when asking for permission itself fails', async () => {
    speech.requestPermissionsAsync.mockRejectedValueOnce(new Error('no service'));
    const hook = liveHook();
    await act(async () => {
      expect(await hook.result.current.dictation.start()).toBe('UNSUPPORTED');
    });
    expect(hook.result.current.dictation.phase).toBe('IDLE');
  });

  it('records with expo-audio and offers no live words on a phone without a recognizer', () => {
    const hook = renderHook(() => useAskDuncitVoice('member'));
    expect(hook.result.current.dictation.liveSupported).toBe(false);
    expect(hook.result.current.dictation.mode).toBe('LIVE');
  });

  it("uses the phone's recognizer where there is one, and Live + accuracy check reads its recording on the server", async () => {
    speech.isRecognitionAvailable.mockReturnValue(true);
    const hook = renderHook(() => useAskDuncitVoice('member'));
    expect(hook.result.current.dictation.liveSupported).toBe(true);
    act(() => hook.result.current.dictation.setMode?.('LIVE_ACCURATE'));
    expect(hook.result.current.dictation.mode).toBe('LIVE_ACCURATE');
    await act(async () => {
      expect(await hook.result.current.dictation.start()).toBeNull();
    });
    expect(recorder.record).not.toHaveBeenCalled();
    expect(speech.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en-IN' }));
    act(() =>
      handlers.get('result')?.({ isFinal: true, results: [{ transcript: 'kal ke pod' }] } as never),
    );
    expect(hook.result.current.dictation.heard).toBe('kal ke pod');
    act(() => handlers.get('audioend')?.({ uri: 'file:///cache/recording.wav' } as never));
    fetchMock.mockResolvedValueOnce(reply(200, { text: 'kal ke pods' }));
    let heard: string | null = null;
    await act(async () => {
      heard = await hook.result.current.dictation.stop();
    });
    expect(heard).toBe('kal ke pods');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      audio_base64: 'Y2xpcA==',
      mime: 'audio/wav',
    });
  });
});

describe('reading an answer aloud', () => {
  const player = () => jest.mocked(createAudioPlayer).mock.results.at(-1)?.value;

  it('plays the server’s audio, stops when it ends, and a second press stops it', async () => {
    fetchMock.mockResolvedValue(reply(200, {}));
    const hook = renderHook(() => useAskDuncitVoice('member'));
    await act(async () => {
      expect(await hook.result.current.speak('m1', '**Hello**')).toBe(true);
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ text: 'Hello' });
    expect(FileSystem.writeAsStringAsync).toHaveBeenCalledTimes(1);
    expect(hook.result.current.speakingId).toBe('m1');
    const playing = player();
    expect(playing.play).toHaveBeenCalledTimes(1);

    const onStatus = playing.addListener.mock.calls[0][1];
    act(() => onStatus({ didJustFinish: false }));
    expect(hook.result.current.speakingId).toBe('m1');
    act(() => onStatus({ didJustFinish: true }));
    expect(hook.result.current.speakingId).toBeNull();
    expect(playing.remove).toHaveBeenCalled();

    await act(async () => {
      await hook.result.current.speak('m2', 'Again');
    });
    await act(async () => {
      expect(await hook.result.current.speak('m2', 'Again')).toBe(true);
    });
    expect(hook.result.current.speakingId).toBeNull();
  });

  /** A voice reply the test releases when it chooses. */
  const holdReply = () => {
    // Made before the call: the app reads its token first, so it asks a moment later.
    let resolve: (value: unknown) => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    const answer = new Promise((ok, no) => {
      resolve = ok;
      reject = no;
    });
    fetchMock.mockImplementationOnce(() => answer);
    return { ok: () => resolve(reply(200, {})), fail: () => reject(new Error('offline')) };
  };

  it('plays only the answer asked for last, however late the earlier one arrives', async () => {
    const first = holdReply();
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    const hook = renderHook(() => useAskDuncitVoice('member'));
    let slow: Promise<boolean> = Promise.resolve(false);
    act(() => {
      slow = hook.result.current.speak('m1', 'One');
    });
    await act(async () => {
      await hook.result.current.speak('m2', 'Two');
    });
    await act(async () => {
      first.ok();
      expect(await slow).toBe(true);
    });
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(hook.result.current.speakingId).toBe('m2');
  });

  it.each(['stopped', 'left'])('plays nothing once the read-aloud was %s', async (how) => {
    const pending = holdReply();
    const hook = renderHook(() => useAskDuncitVoice('member'));
    let slow: Promise<boolean> = Promise.resolve(false);
    act(() => {
      slow = hook.result.current.speak('m1', 'One');
    });
    if (how === 'stopped') act(() => hook.result.current.stopSpeaking());
    else hook.unmount();
    await act(async () => {
      pending.ok();
      await slow;
    });
    expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
    expect(createAudioPlayer).not.toHaveBeenCalled();
  });

  it('plays nothing when it was stopped while the audio was being saved', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    const hook = renderHook(() => useAskDuncitVoice('member'));
    jest.mocked(FileSystem.writeAsStringAsync).mockImplementationOnce(async () => {
      hook.result.current.stopSpeaking();
    });
    await act(async () => {
      await hook.result.current.speak('m1', 'One');
    });
    expect(createAudioPlayer).not.toHaveBeenCalled();
    expect(hook.result.current.speakingId).toBeNull();
  });

  it('says so when an answer cannot be read aloud, but not for one already given up on', async () => {
    const pending = holdReply();
    const hook = renderHook(() => useAskDuncitVoice('member'));
    let slow: Promise<boolean> = Promise.resolve(false);
    act(() => {
      slow = hook.result.current.speak('m1', 'One');
    });
    act(() => hook.result.current.stopSpeaking());
    await act(async () => {
      pending.fail();
      expect(await slow).toBe(true);
    });
    expect(hook.result.current.speakError).toBeNull();

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      expect(await hook.result.current.speak('m2', 'Two')).toBe(false);
    });
    expect(hook.result.current.speakError).toBe('askDuncit.errors.INTERNAL');
    act(() => hook.result.current.clearSpeakError());
    expect(hook.result.current.speakError).toBeNull();
  });

  it('gives up quietly when the voice is refused, and lets the player go on unmount', async () => {
    fetchMock.mockResolvedValueOnce(reply(429, { error: AI_LIMIT_ERROR_CODE }));
    const hook = renderHook(() => useAskDuncitVoice('member'));
    await act(async () => {
      expect(await hook.result.current.speak('m1', 'Hi')).toBe(false);
    });
    expect(raiseAiLimit).toHaveBeenCalledTimes(1);
    expect(hook.result.current.speakingId).toBeNull();

    fetchMock.mockResolvedValueOnce({
      ...reply(500, {}),
      json: async () => Promise.reject(new SyntaxError('not json')),
    });
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await act(async () => {
      expect(await hook.result.current.speak('m1', 'Hi')).toBe(false);
      expect(await hook.result.current.speak('m3', 'Hi')).toBe(true);
    });
    const playing = player();
    hook.unmount();
    expect(playing.remove).toHaveBeenCalled();
  });
});

it('keeps the answer’s audio beside the app when the phone has no cache folder', async () => {
  let hookFn: typeof useAskDuncitVoice = useAskDuncitVoice;
  let written: jest.Mock = jest.fn();
  // One React for the hook and the renderer, or its hooks have no dispatcher.
  const react = jest.requireActual<object>('react');
  jest.isolateModules(() => {
    jest.doMock('react', () => react);
    // A fresh copy of the file-system mock, read by the hook as it loads.
    const files = jest.requireMock<{
      cacheDirectory: string | null;
      writeAsStringAsync: jest.Mock;
    }>('expo-file-system/legacy');
    files.cacheDirectory = null;
    written = files.writeAsStringAsync;
    hookFn = jest.requireActual<{ useAskDuncitVoice: typeof useAskDuncitVoice }>(
      '@/hooks/useAskDuncitVoice',
    ).useAskDuncitVoice;
  });
  fetchMock.mockResolvedValueOnce(reply(200, {}));
  const hook = renderHook(() => hookFn('member'));
  await act(async () => {
    expect(await hook.result.current.speak('m1', 'Hi')).toBe(true);
  });
  expect(written).toHaveBeenCalledWith('ask-duncit-speech.mp3', 'AQID', { encoding: 'base64' });
});
