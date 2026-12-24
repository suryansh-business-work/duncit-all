import { MenuItem, Slider, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { EQ_BANDS_HZ, EQ_PRESET_IDS, EQ_PRESETS, EQ_RANGE_DB, presetOf, toEqBands, type AudioSettings, type EqBands } from '../learningAudio';

interface Props {
  eq: EqBands;
  disabled: boolean;
  onChange: (patch: Partial<AudioSettings>) => void;
}

/** The five-band equaliser: a preset (or "Custom" once a band is moved) and one slider per band. */
export default function SettingsEqualizer({ eq, disabled, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const preset = presetOf(eq);
  const hzText = (hz: number) => (hz >= 1000 ? t('learning.player.audio.khz', { vars: { khz: hz / 1000 } }) : t('learning.player.audio.hz', { vars: { hz } }));
  return (
    <Stack spacing={1}>
      <TextField
        select
        size="small"
        label={t('learning.player.audio.equalizer')}
        value={preset ?? 'custom'}
        disabled={disabled}
        onChange={(event) => {
          const next = EQ_PRESETS[event.target.value as keyof typeof EQ_PRESETS];
          if (next) onChange({ eq: next });
        }}
      >
        {preset === null && (
          <MenuItem value="custom" disabled>
            {t('learning.player.audio.preset.custom')}
          </MenuItem>
        )}
        {EQ_PRESET_IDS.map((id) => (
          <MenuItem key={id} value={id}>
            {t(`learning.player.audio.preset.${id}`)}
          </MenuItem>
        ))}
      </TextField>
      {EQ_BANDS_HZ.map((hz, band) => (
        <Stack key={hz} direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Typography variant="caption" sx={{ width: (theme) => theme.spacing(8), color: 'text.secondary' }}>
            {hzText(hz)}
          </Typography>
          <Slider
            size="small"
            min={-EQ_RANGE_DB}
            max={EQ_RANGE_DB}
            step={1}
            value={eq[band]}
            disabled={disabled}
            onChange={(_, value) => onChange({ eq: toEqBands(eq.map((gain, index) => (index === band ? Number(value) : gain))) })}
            aria-label={t('learning.player.audio.band', { vars: { band: hzText(hz) } })}
            getAriaValueText={(value) => t('learning.player.audio.db', { vars: { db: value } })}
          />
        </Stack>
      ))}
    </Stack>
  );
}
