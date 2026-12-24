import { Stack, Typography } from '@mui/material';
import { formatTutorialDuration, TUTORIAL_LANGUAGE_LABEL_KEYS } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { QUALITY_AUTO, QUALITY_ORIGINAL } from '../learningPrefs';
import { sizeText } from '../learningSource';
import { SLEEP_MINUTES, type SleepMode } from '../useLearningSleepTimer';
import type { LearningPlayerModel } from '../useLearningPlayer';
import SettingsOptionList from './SettingsOptionList';

type Props = Readonly<{ m: LearningPlayerModel }>;

/** Quality: Auto (with what it picked), the original, and each lower-quality copy with its size. */
export function SettingsQuality({ m }: Props) {
  const { t } = useTranslation();
  const { sources, source } = m.source;
  const auto = m.prefs.quality === QUALITY_AUTO || !sources.some((option) => (option.original ? QUALITY_ORIGINAL : option.label) === m.prefs.quality);
  const nameOf = (option: (typeof sources)[number]) => (option.original ? t('learning.player.qualityOriginal') : option.label);
  return (
    <SettingsOptionList
      label={t('learning.player.quality')}
      onSelect={(id) => m.source.chooseQuality(id)}
      options={[
        { id: QUALITY_AUTO, label: t('learning.player.qualityAuto'), hint: auto ? nameOf(source.option) : undefined, selected: auto },
        ...sources.map((option) => ({ id: option.original ? QUALITY_ORIGINAL : option.label, label: nameOf(option), hint: sizeText(option.size_bytes) || undefined, selected: !auto && option === source.option })),
      ]}
    />
  );
}

/** Language: each recording the video has. */
export function SettingsLanguage({ m }: Props) {
  const { t } = useTranslation();
  return (
    <SettingsOptionList
      label={t('learning.player.language')}
      onSelect={(id) => m.source.chooseLanguage(id as (typeof m.source.variant)['language'])}
      options={m.source.variants.map((variant) => ({ id: variant.language, label: t(TUTORIAL_LANGUAGE_LABEL_KEYS[variant.language]), selected: variant.language === m.source.variant.language }))}
    />
  );
}

/** Sleep timer: off, a number of minutes, or the end of this video. */
export function SettingsSleep({ m }: Props) {
  const { t } = useTranslation();
  const modes: SleepMode[] = ['off', ...SLEEP_MINUTES, 'end'];
  const nameOf = (mode: SleepMode) => {
    if (mode === 'off') return t('learning.player.sleepOff');
    return mode === 'end' ? t('learning.player.sleepEnd') : t('learning.player.sleepMinutes', { vars: { minutes: mode } });
  };
  return (
    <SettingsOptionList
      label={t('learning.player.sleepTimer')}
      onSelect={(id) => m.sleep.choose(id === 'off' || id === 'end' ? id : (Number(id) as SleepMode))}
      options={modes.map((mode) => ({ id: String(mode), label: nameOf(mode), hint: mode === m.sleep.mode && typeof mode === 'number' ? formatTutorialDuration(m.sleep.remainingSec) : undefined, selected: mode === m.sleep.mode }))}
    />
  );
}

/** A–B loop: set A and B at the playhead, then the video repeats between them. */
export function SettingsLoop({ m }: Props) {
  const { t } = useTranslation();
  const { a, b } = m.loop.loop;
  const at = formatTutorialDuration(m.video.position);
  return (
    <Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary', px: 2, pt: 1.5 }} aria-live="polite">
        {a === null ? t('learning.player.loopNone') : t('learning.player.loopRange', { vars: { from: formatTutorialDuration(a), to: b === null ? '...' : formatTutorialDuration(b) } })}
      </Typography>
      <SettingsOptionList
        label={t('learning.player.loop')}
        onSelect={(id) => (id === 'clear' ? m.loop.clear() : m.loop.setPoint(id === 'a' ? 'a' : 'b'))}
        options={[
          { id: 'a', label: t('learning.player.loopSetA'), hint: at },
          { id: 'b', label: t('learning.player.loopSetB'), hint: at },
          { id: 'clear', label: t('learning.player.loopClear') },
        ]}
      />
    </Stack>
  );
}
