import type { SxProps, Theme } from '@mui/material';
import MicNoneOutlinedIcon from '@mui/icons-material/MicNoneOutlined';
import { DictationMicButton } from '@duncit/ui';
import { DICTATION_MODE_KEYS, type DictationControls } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  dictation: DictationControls;
  /** AI is switched off for the person: the mic looks off, and pressing it says why. */
  off: boolean;
  micSx: SxProps<Theme>;
  /** The last words are still being read: the mic waits for them. */
  disabled?: boolean;
  onStart: () => void;
}

/** The composer's mic with its up arrow: Live, or Live + accuracy check. Native twin: AskMicButton. */
export default function ComposerMic({ dictation, off, micSx, onStart, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = {
    open: t(DICTATION_MODE_KEYS.open),
    title: t(DICTATION_MODE_KEYS.title),
    unavailable: t(DICTATION_MODE_KEYS.unavailable),
    modes: {
      LIVE: { label: t(DICTATION_MODE_KEYS.LIVE.label), hint: t(DICTATION_MODE_KEYS.LIVE.hint) },
      LIVE_ACCURATE: { label: t(DICTATION_MODE_KEYS.LIVE_ACCURATE.label), hint: t(DICTATION_MODE_KEYS.LIVE_ACCURATE.hint) },
    },
  };
  return (
    <DictationMicButton
      micLabel={t('askDuncit.voice.start')}
      micIcon={<MicNoneOutlinedIcon />}
      micSx={micSx}
      onStart={onStart}
      off={off}
      disabled={disabled}
      mode={dictation.mode}
      onModeChange={dictation.setMode}
      liveSupported={dictation.liveSupported}
      labels={labels}
    />
  );
}
