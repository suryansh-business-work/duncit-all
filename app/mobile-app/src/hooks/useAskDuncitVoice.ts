import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioModule,
  RecordingPresets,
  createAudioPlayer,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type AudioPlayer,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import {
  ASK_DUNCIT_SPEAK_PATH,
  ASK_DUNCIT_TRANSCRIBE_PATH,
  DICTATION_TICK_MS,
  aiLimitFromCode,
  bytesToBase64,
  levelFromDecibels,
  markdownToPlainText,
  pushLevel,
  silentLevels,
  type DictationControls,
  type DictationPhase,
} from '@duncit/utils';
import { APP_HEADER, SURFACE_HEADER, nativePlatformHeaders } from '@duncit/user-core';
import { logs } from '@duncit/logs';

import { config } from '@/constants/config';
import { getAuthToken } from '@/services/auth-token';
import { raiseAiLimit } from '@/stores/ai-limit.store';

/**
 * Voice for Ask Duncit on native — the twin of mWeb's useVoice, against the
 * same two server endpoints: dictation (expo-audio records with its metering
 * drawn as a live wave, and the clip is sent as base64 JSON to be transcribed)
 * and answers read aloud from the server's MP3.
 */

export type VoiceError = 'PERMISSION' | 'UNSUPPORTED' | 'FAILED';

const SPEECH_FILE = `${FileSystem.cacheDirectory ?? ''}ask-duncit-speech.mp3`;
/** Metering is what draws the wave; the rest is the usual voice preset. */
const DICTATION_PRESET = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAuthToken();
  // Names this app like every GraphQL call does, so the AI it uses is counted as native's.
  const surface = {
    [SURFACE_HEADER]: 'NATIVE',
    [APP_HEADER]: 'native',
    ...nativePlatformHeaders(Platform.OS),
  };
  return token ? { ...surface, Authorization: `Bearer ${token}` } : surface;
}

/** A refused voice call: raises the AI limit dialog when that is why, and throws either way. */
async function refused(what: string, res: Response): Promise<never> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  raiseAiLimit(aiLimitFromCode(body.error));
  throw new Error(`${what} ${res.status}`);
}

/** The microphone as a live wave while it listens, and the words when it stops. */
function useDictationRecorder(query: string): DictationControls {
  const recorder = useAudioRecorder(DICTATION_PRESET);
  const status = useAudioRecorderState(recorder, DICTATION_TICK_MS);
  const [phase, setPhase] = useState<DictationPhase>('IDLE');
  const [levels, setLevels] = useState<number[]>(silentLevels);

  // One bar per reading of the meter, only while it listens.
  useEffect(() => {
    if (phase === 'LISTENING')
      setLevels((before) => pushLevel(before, levelFromDecibels(status.metering)));
  }, [phase, status]);

  const start = useCallback(async (): Promise<VoiceError | null> => {
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) return 'PERMISSION';
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setLevels(silentLevels());
      setPhase('LISTENING');
      return null;
    } catch (error) {
      logs.mobileApp.warn('ask-duncit', 'record', { error });
      return 'UNSUPPORTED';
    }
  }, [recorder]);

  /** Stop recording and give the microphone back to playback. */
  const release = useCallback(async () => {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  }, [recorder]);

  const stop = useCallback(async (): Promise<string | null> => {
    if (phase !== 'LISTENING') return null;
    setPhase('READING');
    try {
      await release();
      const uri = recorder.uri;
      if (!uri) return null;
      const audio = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const res = await fetch(`${config.apiUrl}${ASK_DUNCIT_TRANSCRIBE_PATH}${query}`, {
        method: 'POST',
        headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio_base64: audio, mime: 'audio/mp4' }),
      });
      if (!res.ok) return await refused('transcribe', res);
      const body = (await res.json()) as { text?: string };
      return body.text?.trim() || null;
    } catch (error) {
      logs.mobileApp.warn('ask-duncit', 'transcribe', { error });
      return null;
    } finally {
      setPhase('IDLE');
    }
  }, [phase, query, recorder, release]);

  const cancel = useCallback(async (): Promise<void> => {
    if (phase !== 'LISTENING') return;
    setPhase('IDLE');
    try {
      await release();
    } catch (error) {
      logs.mobileApp.warn('ask-duncit', 'cancel', { error });
    }
  }, [phase, release]);

  return { phase, levels, start, stop, cancel };
}

export function useAskDuncitVoice(role: string) {
  const query = `?role=${encodeURIComponent(role)}`;
  const dictation = useDictationRecorder(query);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const player = useRef<AudioPlayer | null>(null);

  useEffect(() => () => player.current?.remove(), []);

  const stopSpeaking = useCallback(() => {
    player.current?.remove();
    player.current = null;
    setSpeakingId(null);
  }, []);

  const speak = useCallback(
    async (messageId: string, markdown: string): Promise<boolean> => {
      if (speakingId === messageId) {
        stopSpeaking();
        return true;
      }
      stopSpeaking();
      setSpeakingId(messageId);
      try {
        const res = await fetch(`${config.apiUrl}${ASK_DUNCIT_SPEAK_PATH}${query}`, {
          method: 'POST',
          headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: markdownToPlainText(markdown) }),
        });
        if (!res.ok) return await refused('speak', res);
        const bytes = new Uint8Array(await res.arrayBuffer());
        await FileSystem.writeAsStringAsync(SPEECH_FILE, bytesToBase64(bytes), {
          encoding: FileSystem.EncodingType.Base64,
        });
        const next = createAudioPlayer({ uri: SPEECH_FILE });
        player.current = next;
        next.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish) stopSpeaking();
        });
        next.play();
        return true;
      } catch (error) {
        logs.mobileApp.warn('ask-duncit', 'speak', { error });
        setSpeakingId(null);
        return false;
      }
    },
    [query, speakingId, stopSpeaking],
  );

  return { dictation, speakingId, speak, stopSpeaking };
}
