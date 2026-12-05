import MicIcon from '@mui/icons-material/Mic';
import { useTranslation } from '@duncit/app-settings';
import { notifyError } from '@duncit/dialogs';
import { DictationMicButton, type DictationRefusal } from '@duncit/ui';
import { useAiSwitchedOff } from '@duncit/user-context';
import { aiSwitchedOffNotice, raiseAiLimit, type DictationMode } from '@duncit/utils';

const REFUSAL_KEYS: Record<DictationRefusal, string> = { UNSUPPORTED: 'intel.composer.micUnsupported', PERMISSION: 'intel.composer.micDenied' };

interface Props {
  mic: { start: () => Promise<DictationRefusal | null>; mode: DictationMode; setMode: (mode: DictationMode) => void; liveSupported: boolean };
  disabled?: boolean;
}

/**
 * Speak a question: opens the recording bar in place of the box. The words
 * appear live where the browser can write them; the up arrow beside the mic
 * picks Live or Live + accuracy check (read again on the server, Hindi and
 * Hinglish included).
 */
export default function MicButton({ mic, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const off = useAiSwitchedOff();

  const start = async () => {
    if (off) {
      raiseAiLimit(aiSwitchedOffNotice());
      return;
    }
    const refused = await mic.start();
    if (refused) notifyError(t(REFUSAL_KEYS[refused]));
  };

  const labels = {
    open: t('intel.composer.micModeOpen'),
    title: t('intel.composer.micModeTitle'),
    unavailable: t('intel.composer.micModeUnavailable'),
    modes: {
      LIVE: { label: t('intel.composer.micModeLive'), hint: t('intel.composer.micModeLiveHint') },
      LIVE_ACCURATE: { label: t('intel.composer.micModeAccurate'), hint: t('intel.composer.micModeAccurateHint') },
    },
  };
  return (
    <DictationMicButton
      micLabel={t('intel.composer.mic')}
      micIcon={<MicIcon fontSize="small" />}
      size="small"
      off={off}
      disabled={disabled}
      onStart={() => {
        start().catch(() => undefined);
      }}
      mode={mic.mode}
      onModeChange={mic.setMode}
      liveSupported={mic.liveSupported}
      labels={labels}
    />
  );
}
