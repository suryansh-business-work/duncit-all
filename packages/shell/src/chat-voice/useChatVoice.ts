import { useCallback } from 'react';
import { notifyError } from '@duncit/dialogs';
import { createLogger } from '@duncit/logs';
import { useDictation } from '@duncit/ui';
import { dictationLanguage, endDictation, type DictationBox, type DictationEnd } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { useChatTranscriber } from './useChatTranscriber';

// The console's own name and sign-in come from the shell's configureLogs context.
const logger = createLogger('portal');

export interface ChatVoiceBox {
  /** What the box holds now. */
  text: string;
  /** The new text, or how to change what the box holds by then (React's state setter takes both). */
  setText: DictationBox['setText'];
  /** Send spoken words: the composer puts them back in the box when it cannot send right now. */
  send: (text: string) => void;
}

/**
 * Speaking into a portal chat, with the same behaviour as Duncit Intel: a live
 * wave and live words while it listens; Stop puts the words in the box at once
 * and anything still to come (the accuracy check) arrives behind it without
 * blocking the box; Stop and send sends. Pair it with ChatMicButton and
 * ChatVoiceStrip.
 */
export function useChatVoice(box: ChatVoiceBox) {
  const { t, locale } = useTranslation();
  const language = dictationLanguage(locale);
  const transcribe = useChatTranscriber(language);
  const dictation = useDictation(transcribe, { lang: language });
  const { text, setText, send } = box;

  const end = useCallback(
    async (how: DictationEnd) => {
      try {
        const heard = await endDictation(how, dictation, { typed: text.trim(), setText, send });
        if (!heard) notifyError(t('shell.chatVoice.micNothing'));
      } catch (error) {
        // The live words are already in the box; only the second reading failed.
        logger.warn('chat-voice', 'dictation', { error });
        notifyError(t('shell.chatVoice.micFailed'));
      }
    },
    [dictation, text, setText, send, t]
  );

  return {
    dictation,
    /** Finish listening in one of the bar's three ways. */
    end: (how: DictationEnd) => {
      end(how).catch(() => undefined);
    },
    /** The bar shows in place of the box while it listens. */
    speaking: dictation.phase === 'LISTENING',
    /** The words are still being read: the box is free, only the mic waits. */
    reading: dictation.phase === 'READING',
  };
}

export type ChatVoice = ReturnType<typeof useChatVoice>;

/** A React Hook Form field as a ChatVoiceBox setter: it takes the new text or an updater, like React's own. */
export function formTextSetter(read: () => string, write: (text: string) => void): DictationBox['setText'] {
  return (next) => write(typeof next === 'function' ? next(read()) : next);
}
