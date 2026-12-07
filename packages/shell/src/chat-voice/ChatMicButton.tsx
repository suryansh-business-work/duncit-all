import MicIcon from '@mui/icons-material/Mic';
import { notifyError } from '@duncit/dialogs';
import { DictationMicButton, type DictationRefusal } from '@duncit/ui';
import { useAiSwitchedOff } from '@duncit/user-context';
import { aiSwitchedOffNotice, raiseAiLimit } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import type { ChatVoice } from './useChatVoice';

const REFUSAL_KEYS: Record<DictationRefusal, string> = { UNSUPPORTED: 'shell.chatVoice.micUnsupported', PERMISSION: 'shell.chatVoice.micDenied' };

interface Props {
  voice: ChatVoice;
  disabled?: boolean;
}

/**
 * The mic pill every portal chat shares, as in Duncit Intel: the up arrow
 * picks Live or Live + accuracy check (remembered on this browser), the mic
 * opens the recording bar in place of the box.
 */
export default function ChatMicButton({ voice, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const off = useAiSwitchedOff();
  const { dictation } = voice;

  const start = async () => {
    if (off) {
      raiseAiLimit(aiSwitchedOffNotice());
      return;
    }
    const refused = await dictation.start();
    if (refused) notifyError(t(REFUSAL_KEYS[refused]));
  };

  return (
    <DictationMicButton
      micLabel={t('shell.chatVoice.mic')}
      micIcon={<MicIcon fontSize="small" />}
      size="small"
      off={off}
      disabled={disabled || voice.reading}
      onStart={() => {
        start().catch(() => undefined);
      }}
      mode={dictation.mode}
      onModeChange={dictation.setMode}
      liveSupported={dictation.liveSupported}
      labels={{
        open: t('shell.chatVoice.micModeOpen'),
        title: t('shell.chatVoice.micModeTitle'),
        unavailable: t('shell.chatVoice.micModeUnavailable'),
        modes: {
          LIVE: { label: t('shell.chatVoice.micModeLive'), hint: t('shell.chatVoice.micModeLiveHint') },
          LIVE_ACCURATE: { label: t('shell.chatVoice.micModeAccurate'), hint: t('shell.chatVoice.micModeAccurateHint') },
        },
      }}
    />
  );
}
