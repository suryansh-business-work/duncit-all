import { List } from '@mui/material';
import AutoModeIcon from '@mui/icons-material/AutoMode';
import BedtimeIcon from '@mui/icons-material/Bedtime';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';
import HdIcon from '@mui/icons-material/Hd';
import InsightsIcon from '@mui/icons-material/Insights';
import KeyboardIcon from '@mui/icons-material/Keyboard';
import PhotoFilterIcon from '@mui/icons-material/PhotoFilter';
import PictureInPictureIcon from '@mui/icons-material/PictureInPicture';
import PictureInPictureAltIcon from '@mui/icons-material/PictureInPictureAlt';
import RepeatIcon from '@mui/icons-material/Repeat';
import SpeedIcon from '@mui/icons-material/Speed';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import TranslateIcon from '@mui/icons-material/Translate';
import { formatTutorialDuration, TUTORIAL_CAPTION_LABEL_KEYS, TUTORIAL_LANGUAGE_LABEL_KEYS } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { isNeutralAudio } from '../learningAudio';
import { speedText } from '../learningSpeed';
import { isDefaultPicture, type PictureSettings } from '../learningStyle';
import type { LearningPlayerModel } from '../useLearningPlayer';
import SettingsRow from './SettingsRow';
import type { SettingsView } from './settingsViews';

interface Props {
  m: LearningPlayerModel;
  onView: (view: SettingsView) => void;
  /** Runs an action and closes the menu. */
  onAction: (run: () => void) => void;
  picture: PictureSettings;
}

/** The first page of the settings: each setting with what it is now, opening its own page or acting at once. */
export default function SettingsMain({ m, onView, onAction, picture }: Readonly<Props>) {
  const { t } = useTranslation();
  const { prefs, source, captions, loop, sleep } = m;
  const on = (flag: boolean) => t(flag ? 'learning.player.on' : 'learning.player.off');
  const quality = source.source.auto ? t('learning.player.qualityAutoNow', { vars: { quality: source.source.option.original ? t('learning.player.qualityOriginal') : source.source.option.label } }) : source.source.option.label;
  const loopText = loop.loop.a === null ? on(false) : `${formatTutorialDuration(loop.loop.a)} - ${loop.loop.b === null ? '...' : formatTutorialDuration(loop.loop.b)}`;
  const sleepText = sleep.mode === 'off' ? on(false) : t(sleep.mode === 'end' ? 'learning.player.sleepEnd' : 'learning.player.sleepMinutes', { vars: { minutes: sleep.mode } });
  return (
    <List dense aria-label={t('learning.player.settings')}>
      <SettingsRow icon={<SpeedIcon />} label={t('learning.player.speed')} value={t('learning.player.speedValue', { vars: { rate: speedText(prefs.rate) } })} onClick={() => onView('speed')} />
      <SettingsRow icon={<HdIcon />} label={t('learning.player.quality')} value={quality} onClick={() => onView('quality')} />
      {source.variants.length > 1 && (
        <SettingsRow icon={<TranslateIcon />} label={t('learning.player.language')} value={t(TUTORIAL_LANGUAGE_LABEL_KEYS[source.variant.language])} onClick={() => onView('language')} />
      )}
      <SettingsRow icon={<ClosedCaptionIcon />} label={t('learning.player.captions')} value={t(TUTORIAL_CAPTION_LABEL_KEYS[captions.choice])} onClick={() => onView('captions')} />
      <SettingsRow icon={<GraphicEqIcon />} label={t('learning.player.audio.title')} value={on(!isNeutralAudio(prefs.audio, prefs.volume))} onClick={() => onView('audio')} />
      <SettingsRow icon={<PhotoFilterIcon />} label={t('learning.player.picture.title')} value={on(!isDefaultPicture(picture))} onClick={() => onView('picture')} />
      <SettingsRow icon={<RepeatIcon />} label={t('learning.player.loop')} value={loopText} onClick={() => onView('loop')} />
      <SettingsRow icon={<BedtimeIcon />} label={t('learning.player.sleepTimer')} value={sleepText} onClick={() => onView('sleep')} />
      <SettingsRow icon={<AutoModeIcon />} label={t('learning.player.autoplayNext')} checked={prefs.autoplayNext} onClick={() => m.update({ autoplayNext: !prefs.autoplayNext })} />
      <SettingsRow icon={<PictureInPictureAltIcon />} label={t('learning.player.miniPlayer')} checked={prefs.miniPlayer} onClick={() => m.update({ miniPlayer: !prefs.miniPlayer })} />
      <SettingsRow icon={<InsightsIcon />} label={t('learning.player.statsToggle')} checked={m.panels.stats} onClick={() => m.togglePanel('stats')} />
      <SettingsRow icon={<CameraAltIcon />} label={t('learning.player.snapshot')} onClick={() => onAction(m.commands.snapshot)} />
      {m.display.pipSupported && <SettingsRow icon={<PictureInPictureIcon />} label={t('learning.player.pip')} onClick={() => onAction(m.commands.togglePip)} />}
      <SettingsRow icon={<SubtitlesIcon />} label={t('learning.player.transcript')} checked={m.panels.transcript} onClick={() => m.togglePanel('transcript')} />
      <SettingsRow icon={<KeyboardIcon />} label={t('learning.player.shortcuts')} onClick={() => onAction(m.commands.toggleHelp)} />
    </List>
  );
}
