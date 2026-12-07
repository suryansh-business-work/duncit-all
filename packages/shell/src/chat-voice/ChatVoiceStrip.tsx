import { Typography } from '@mui/material';
import { DictationBar } from '@duncit/ui';
import { useTranslation } from '../i18n/useTranslation';
import type { ChatVoice } from './useChatVoice';

/**
 * What a chat shows of the voice it is hearing: the live wave and its three
 * ways out while it listens, then a quiet status while the words are read.
 * The composer hides (never removes) its box while `voice.speaking`.
 */
export default function ChatVoiceStrip({ voice }: Readonly<{ voice: ChatVoice }>) {
  const { t } = useTranslation();
  if (voice.speaking) {
    return (
      <DictationBar
        levels={voice.dictation.levels}
        heard={voice.dictation.heard}
        labels={{
          cancel: t('shell.chatVoice.micCancel'),
          done: t('shell.chatVoice.micDone'),
          send: t('shell.chatVoice.micSend'),
          listening: t('shell.chatVoice.micListening'),
          reading: t('shell.chatVoice.micReading'),
        }}
        onEnd={voice.end}
      />
    );
  }
  if (!voice.reading) return null;
  return (
    <Typography role="status" variant="caption" sx={{ color: 'text.secondary', px: 1 }} data-testid="chat-voice-reading">
      {t('shell.chatVoice.micReading')}
    </Typography>
  );
}
