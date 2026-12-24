import { Box, Chip, FormControlLabel, Slider, Stack, Switch, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { clampSpeed, SPEED_MAX, SPEED_MIN, SPEED_PRESETS, SPEED_STEP, speedText } from '../learningSpeed';
import type { LearningPlayerModel } from '../useLearningPlayer';

/** Speed: the presets from 0.25x to 4x, a slider for anything between, and whether the voice keeps its pitch. */
export default function SettingsSpeed({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const { rate, preservePitch } = m.prefs;
  return (
    <Stack spacing={1.5} sx={{ p: 2 }}>
      <Typography variant="h5" component="p" aria-live="polite">
        {t('learning.player.speedValue', { vars: { rate: speedText(rate) } })}
      </Typography>
      <Slider
        size="small"
        min={SPEED_MIN}
        max={SPEED_MAX}
        step={SPEED_STEP}
        value={clampSpeed(rate)}
        onChange={(_, value) => m.update({ rate: clampSpeed(Number(value)) })}
        aria-label={t('learning.player.speed')}
        getAriaValueText={(value) => t('learning.player.speedValue', { vars: { rate: speedText(value) } })}
      />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }} role="group" aria-label={t('learning.player.speedPresets')}>
        {SPEED_PRESETS.map((preset) => (
          <Chip
            key={preset}
            size="small"
            label={t('learning.player.speedValue', { vars: { rate: speedText(preset) } })}
            color={preset === rate ? 'primary' : 'default'}
            onClick={() => m.update({ rate: preset })}
            aria-pressed={preset === rate}
          />
        ))}
      </Box>
      <FormControlLabel
        control={<Switch size="small" checked={preservePitch} onChange={(_, checked) => m.update({ preservePitch: checked })} />}
        label={t('learning.player.preservePitch')}
      />
    </Stack>
  );
}
