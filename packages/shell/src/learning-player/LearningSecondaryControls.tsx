import { Box, Button } from '@mui/material';
import ClosedCaptionDisabledIcon from '@mui/icons-material/ClosedCaptionDisabled';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import KeyboardIcon from '@mui/icons-material/Keyboard';
import PictureInPictureAltIcon from '@mui/icons-material/PictureInPictureAlt';
import SettingsIcon from '@mui/icons-material/Settings';
import SpeedIcon from '@mui/icons-material/Speed';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import TheatersIcon from '@mui/icons-material/Theaters';
import { TUTORIAL_CAPTION_LABEL_KEYS } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import LearningIconButton from './LearningIconButton';
import LearningLanguageSwitch from './LearningLanguageSwitch';
import { iconOnPicture } from './learningStyles';
import { speedText } from './learningSpeed';
import type { LearningPlayerModel } from './useLearningPlayer';

/** On a phone these are in the gear menu instead. */
const FROM_TABLET = { display: { xs: 'none', sm: 'inline-flex' } } as const;

/** The right of the control bar: language, subtitles, transcript, speed, settings, picture-in-picture, theater, shortcuts and full screen. */
export default function LearningSecondaryControls({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const { captions, display, commands, source, prefs } = m;
  const captionsOn = captions.choice !== 'off';
  const rate = speedText(prefs.rate);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap', ml: 'auto' }}>
      <LearningLanguageSwitch languages={source.variants.map((variant) => variant.language)} current={source.variant.language} onChange={source.chooseLanguage} />
      {captions.available.length > 0 && (
        <LearningIconButton
          label={t('learning.player.captionsState', { vars: { language: t(TUTORIAL_CAPTION_LABEL_KEYS[captions.choice]) } })}
          onClick={commands.cycleCaptions}
          pressed={captionsOn}
        >
          {captionsOn ? <ClosedCaptionIcon /> : <ClosedCaptionDisabledIcon />}
        </LearningIconButton>
      )}
      <LearningIconButton label={t('learning.player.transcript')} onClick={() => m.togglePanel('transcript')} pressed={m.panels.transcript} sx={FROM_TABLET}>
        <SubtitlesIcon />
      </LearningIconButton>
      <Button
        size="small"
        color="inherit"
        startIcon={<SpeedIcon />}
        onClick={(event) => m.openSettings(event.currentTarget, 'speed')}
        aria-label={t('learning.player.speedState', { vars: { rate } })}
        sx={[iconOnPicture, { minWidth: 0, textTransform: 'none' }]}
      >
        {t('learning.player.speedValue', { vars: { rate } })}
      </Button>
      <LearningIconButton label={t('learning.player.settings')} onClick={(event) => m.openSettings(event.currentTarget)} expanded={m.settingsAnchor !== null}>
        <SettingsIcon />
      </LearningIconButton>
      {display.pipSupported && (
        <LearningIconButton label={t('learning.player.pip')} onClick={commands.togglePip} pressed={display.pip} sx={FROM_TABLET}>
          <PictureInPictureAltIcon />
        </LearningIconButton>
      )}
      <LearningIconButton label={t(m.theater ? 'learning.player.exitTheater' : 'learning.player.theater')} onClick={commands.toggleTheater} pressed={m.theater} sx={FROM_TABLET}>
        <TheatersIcon />
      </LearningIconButton>
      <LearningIconButton label={t('learning.player.shortcuts')} onClick={commands.toggleHelp} sx={FROM_TABLET}>
        <KeyboardIcon />
      </LearningIconButton>
      <LearningIconButton label={t(display.fullscreen ? 'learning.player.exitFullscreen' : 'learning.player.fullscreen')} onClick={commands.toggleFullscreen}>
        {display.fullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
      </LearningIconButton>
    </Box>
  );
}
