import type { ComponentType } from 'react';
import { Box, IconButton, Popover, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useTranslation } from '../i18n/useTranslation';
import { useStageContainer } from './learningStage';
import { menuPaperSx } from './learningStyles';
import SettingsAudio from './settings/SettingsAudio';
import SettingsCaptions from './settings/SettingsCaptions';
import { SettingsLanguage, SettingsLoop, SettingsQuality, SettingsSleep } from './settings/SettingsChoices';
import SettingsMain from './settings/SettingsMain';
import SettingsPicture from './settings/SettingsPicture';
import SettingsSpeed from './settings/SettingsSpeed';
import type { SettingsView } from './settings/settingsViews';
import type { LearningPlayerModel } from './useLearningPlayer';

/** The title of each page, as a translation key. */
const TITLES: Record<Exclude<SettingsView, 'main'>, string> = {
  speed: 'learning.player.speed',
  quality: 'learning.player.quality',
  language: 'learning.player.language',
  captions: 'learning.player.captions',
  audio: 'learning.player.audio.title',
  picture: 'learning.player.picture.title',
  loop: 'learning.player.loop',
  sleep: 'learning.player.sleepTimer',
};

const PAGES: Partial<Record<SettingsView, ComponentType<{ m: LearningPlayerModel }>>> = {
  speed: SettingsSpeed,
  quality: SettingsQuality,
  language: SettingsLanguage,
  captions: SettingsCaptions,
  audio: SettingsAudio,
  loop: SettingsLoop,
  sleep: SettingsSleep,
};

/**
 * The gear menu: one page at a time, each with a way back. It opens inside the
 * player (so it shows in full screen) and keeps its keys to itself.
 */
export default function LearningSettingsMenu({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { settingsView: view, setSettingsView: onView, picture, setPicture: onPicture } = m;
  const { t } = useTranslation();
  const container = useStageContainer();
  const close = () => {
    m.setSettingsAnchor(null);
    onView('main');
  };
  const Page = PAGES[view];
  let body = <SettingsMain m={m} onView={onView} onAction={(run) => { close(); run(); }} picture={picture} />;
  if (view === 'picture') body = <SettingsPicture picture={picture} onChange={onPicture} />;
  else if (Page) body = <Page m={m} />;
  return (
    <Popover
      open={m.settingsAnchor !== null}
      anchorEl={m.settingsAnchor}
      onClose={close}
      container={container}
      disableScrollLock
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      onKeyDown={(event) => event.stopPropagation()}
      slotProps={{ paper: { sx: menuPaperSx } }}
    >
      {view !== 'main' && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, pt: 1 }}>
          <IconButton size="small" onClick={() => onView('main')} aria-label={t('learning.player.back')}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
          <Typography variant="subtitle2" component="h3">
            {t(TITLES[view])}
          </Typography>
        </Box>
      )}
      {body}
    </Popover>
  );
}
