import { Alert, Button, FormControlLabel, Slider, Stack, Switch, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { DEFAULT_AUDIO, HIGH_CUT_MIN_HZ, HIGH_CUT_OFF_HZ, LOW_CUT_MAX_HZ, type AudioSettings } from '../learningAudio';
import type { LearningPlayerModel } from '../useLearningPlayer';
import SettingsEqualizer from './SettingsEqualizer';

const FLAGS = ['voice', 'bass', 'treble', 'night', 'mono'] as const;

/** Sound: voice clarity, bass and treble boost, night mode, mono, low and high cut, the equaliser. */
export default function SettingsAudio({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const audio = m.prefs.audio;
  const disabled = m.audioFx.problem !== null;
  const change = (patch: Partial<AudioSettings>) => m.update({ audio: { ...audio, ...patch } });
  const cutText = (hz: number, off: boolean) => (off ? t('learning.player.audio.off') : t('learning.player.audio.hz', { vars: { hz } }));
  return (
    <Stack spacing={1} sx={{ p: 2 }}>
      {disabled && <Alert severity="warning">{t(m.audioFx.problem === 'cors' ? 'learning.player.audioFxBlocked' : 'learning.player.audioFxUnsupported')}</Alert>}
      {FLAGS.map((flag) => (
        <FormControlLabel
          key={flag}
          control={<Switch size="small" checked={audio[flag]} disabled={disabled} onChange={(_, checked) => change({ [flag]: checked })} />}
          label={t(`learning.player.audio.${flag}`)}
        />
      ))}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('learning.player.audio.lowCut')}: {cutText(audio.lowCut, audio.lowCut <= 0)}
      </Typography>
      <Slider size="small" min={0} max={LOW_CUT_MAX_HZ} step={10} value={audio.lowCut} disabled={disabled} onChange={(_, value) => change({ lowCut: Number(value) })} aria-label={t('learning.player.audio.lowCut')} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('learning.player.audio.highCut')}: {cutText(audio.highCut, audio.highCut >= HIGH_CUT_OFF_HZ)}
      </Typography>
      <Slider size="small" min={HIGH_CUT_MIN_HZ} max={HIGH_CUT_OFF_HZ} step={500} value={audio.highCut} disabled={disabled} onChange={(_, value) => change({ highCut: Number(value) })} aria-label={t('learning.player.audio.highCut')} />
      <SettingsEqualizer eq={audio.eq} disabled={disabled} onChange={change} />
      <Button size="small" onClick={() => m.update({ audio: DEFAULT_AUDIO })}>
        {t('learning.player.audio.reset')}
      </Button>
    </Stack>
  );
}
