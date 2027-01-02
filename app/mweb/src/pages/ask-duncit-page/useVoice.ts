import { useCallback, useEffect, useRef, useState } from 'react';
import { useDictation } from '@duncit/ui';
import { APP_HEADER, SURFACE_HEADER } from '@duncit/user-core';
import {
  ASK_DUNCIT_SPEAK_PATH,
  ASK_DUNCIT_TRANSCRIBE_PATH,
  aiLimitFromCode,
  dictationLanguage,
  errorKey,
  markdownToPlainText,
  raiseAiLimit,
} from '@duncit/utils';
import { logs } from '@duncit/logs';
import { urlConfigs } from '../../config/url-configs';
import { notifyError } from '../../components/notify';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Voice for Ask Duncit on mWeb: dictation (the browser writes the words live
 * where it can, and the server transcribes in the accuracy mode or where it
 * cannot, Hindi and Hinglish included) and answers read
 * aloud with the server's speech. The native app calls the same two endpoints,
 * so both platforms hear and speak identically.
 */

const authHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token');
  // Names this app like every GraphQL call does, so the AI it uses is counted as mWeb's.
  const surface = { [SURFACE_HEADER]: 'MWEB', [APP_HEADER]: 'mweb' };
  return token ? { ...surface, Authorization: `Bearer ${token}` } : surface;
};

/** A refused voice call: raises the AI limit dialog when that is why, and throws either way. */
async function refused(what: string, res: Response): Promise<never> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  raiseAiLimit(aiLimitFromCode(body.error));
  throw new Error(`${what} ${res.status}`);
}

const roleQuery = (role: string) => `?role=${encodeURIComponent(role)}`;

export function useVoice(role: string) {
  const { t, locale } = useTranslation();
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  // The newest read-aloud: an older one still on its way plays nothing.
  const reading = useRef(0);

  useEffect(
    () => () => {
      reading.current += 1;
      audio.current?.pause();
    },
    []
  );

  /** What was said, read on the server: the words, or null when nothing usable came back. */
  const transcribe = useCallback(
    async (blob: Blob): Promise<string | null> => {
      try {
        const res = await fetch(`${urlConfigs.apiBaseUrl}${ASK_DUNCIT_TRANSCRIBE_PATH}${roleQuery(role)}`, {
          method: 'POST',
          headers: { ...authHeaders(), 'Content-Type': blob.type.split(';')[0] },
          body: blob,
        });
        if (!res.ok) return await refused('transcribe', res);
        const body = (await res.json()) as { text?: string };
        return body.text?.trim() || null;
      } catch (error) {
        logs.mWeb.warn('ask-duncit', 'transcribe', { error });
        return null;
      }
    },
    [role]
  );
  const dictation = useDictation(transcribe, { lang: dictationLanguage(locale) });

  const stopSpeaking = useCallback(() => {
    reading.current += 1;
    audio.current?.pause();
    audio.current = null;
    setSpeakingId(null);
  }, []);

  /** Read one answer aloud; tapping the same answer again stops it. */
  const speak = useCallback(
    async (messageId: string, markdown: string): Promise<boolean> => {
      if (speakingId === messageId) {
        stopSpeaking();
        return true;
      }
      stopSpeaking();
      const mine = reading.current;
      setSpeakingId(messageId);
      try {
        const res = await fetch(`${urlConfigs.apiBaseUrl}${ASK_DUNCIT_SPEAK_PATH}${roleQuery(role)}`, {
          method: 'POST',
          headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: markdownToPlainText(markdown) }),
        });
        if (!res.ok) return await refused('speak', res);
        const clip = await res.blob();
        // Stopped, replaced by another answer, or the page was left meanwhile.
        if (mine !== reading.current) return true;
        const url = URL.createObjectURL(clip);
        const player = new Audio(url);
        audio.current = player;
        player.onended = () => {
          URL.revokeObjectURL(url);
          setSpeakingId(null);
        };
        await player.play();
        return true;
      } catch (error) {
        logs.mWeb.warn('ask-duncit', 'speak', { error });
        if (mine !== reading.current) return true;
        setSpeakingId(null);
        notifyError(t(errorKey('INTERNAL')));
        return false;
      }
    },
    [role, speakingId, stopSpeaking, t]
  );

  return { dictation, speakingId, speak, stopSpeaking };
}
