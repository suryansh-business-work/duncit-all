import { Stack } from '@mui/material';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import ClosedCaptionDisabledIcon from '@mui/icons-material/ClosedCaptionDisabled';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { nextPlaybackRate, TUTORIAL_CAPTION_LABEL_KEYS, TUTORIAL_LANGUAGE_LABEL_KEYS, type TutorialAudio } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { LearningCaptions } from './useLearningCaptions';

interface Props {
  id: string;
  /** The language it is heard in; the button shows when there is another to pick. */
  audio: TutorialAudio;
  onNextAudio: () => void;
  captions: LearningCaptions;
  rate: number;
  onRate: (rate: number) => void;
  fullscreen: { supported: boolean; active: boolean; toggle: () => void };
}

const CONTROL_SX = { color: 'common.white', minWidth: 0, minHeight: 32, px: 1, fontWeight: 600, textTransform: 'none' } as const;

/**
 * The small row above the seek bar: the language it is heard in, subtitles
 * (EN → हिन्दी → off), speed and full screen. Subtitles only show when a track is ready, full screen only
 * where the browser has it. Native twin: TutorialPlayerControls.
 */
export default function LearningPlayerControls({ id, audio, onNextAudio, captions, rate, onRate, fullscreen }: Readonly<Props>) {
  const { t } = useTranslation();
  const rateText = t('mweb.tutorials.speedValue', { vars: { rate } });
  const language = t(TUTORIAL_CAPTION_LABEL_KEYS[captions.choice]);
  const spoken = t(TUTORIAL_LANGUAGE_LABEL_KEYS[audio.language]);
  return (
    <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
      {audio.available.length > 1 && (
        <DuncitButton
          size="small"
          data-testid={`learning-audio-${id}`}
          aria-label={t('mweb.tutorials.audioState', { vars: { language: spoken } })}
          startIcon={<RecordVoiceOverIcon />}
          onClick={onNextAudio}
          sx={CONTROL_SX}
        >
          {spoken}
        </DuncitButton>
      )}
      {captions.available.length > 0 && (
        <DuncitButton
          size="small"
          data-testid={`learning-captions-${id}`}
          aria-label={t('mweb.tutorials.captionsState', { vars: { language } })}
          aria-pressed={captions.choice !== 'off'}
          startIcon={captions.choice === 'off' ? <ClosedCaptionDisabledIcon /> : <ClosedCaptionIcon />}
          onClick={captions.cycle}
          sx={CONTROL_SX}
        >
          {language}
        </DuncitButton>
      )}
      <DuncitButton
        size="small"
        data-testid={`learning-speed-${id}`}
        aria-label={t('mweb.tutorials.speedState', { vars: { rate } })}
        onClick={() => onRate(nextPlaybackRate(rate))}
        sx={CONTROL_SX}
      >
        {rateText}
      </DuncitButton>
      {fullscreen.supported && (
        <DuncitIconButton
          size="small"
          data-testid={`learning-fullscreen-${id}`}
          aria-label={fullscreen.active ? t('mweb.tutorials.exitFullscreen') : t('mweb.tutorials.fullscreen')}
          onClick={fullscreen.toggle}
          sx={{ color: 'common.white' }}
        >
          {fullscreen.active ? <FullscreenExitIcon /> : <FullscreenIcon />}
        </DuncitIconButton>
      )}
    </Stack>
  );
}
