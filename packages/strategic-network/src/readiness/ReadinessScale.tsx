import { Box, Stack, Typography } from '@mui/material';
import { NEARBY_BAND_HINT_KEY, NEARBY_BAND_KEY, NEARBY_BANDS, NEARBY_LEVELS, nearbyBand, nearbyShade } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { useBandColors } from './useBandColors';

/** The benchmark: twelve shades from the palest to the deepest, a zone's own one ringed, and what each colour means. */
export default function ReadinessScale({ level }: Readonly<{ level?: number }>) {
  const { t } = useTranslation();
  const colors = useBandColors();
  return (
    <Stack spacing={1} data-testid="nearby-scale">
      <Typography variant="subtitle2" component="h3">
        {t('strategic.nearby.readiness.scale')}
      </Typography>
      <Stack component="ol" direction="row" spacing={0.25} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {NEARBY_LEVELS.map((step) => (
          <Box
            key={step}
            component="li"
            aria-current={step === level ? 'true' : undefined}
            aria-label={t('strategic.nearby.readiness.shade', { vars: { level: step, band: t(NEARBY_BAND_KEY[nearbyBand(step)]) } })}
            sx={{ flex: 1, height: (theme) => theme.spacing(step === level ? 4 : 3), alignSelf: 'flex-end', borderRadius: 0.5, border: step === level ? 2 : 1, borderColor: step === level ? 'text.primary' : 'divider', bgcolor: nearbyShade(step, colors) }}
          />
        ))}
      </Stack>
      <Stack component="dl" spacing={0.5} sx={{ m: 0 }}>
        {NEARBY_BANDS.map((band) => (
          <Stack key={band} direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0, sm: 1 }}>
            <Typography variant="caption" component="dt" sx={{ fontWeight: 700 }}>
              {t(NEARBY_BAND_KEY[band])}
            </Typography>
            <Typography variant="caption" component="dd" sx={{ m: 0, color: 'text.secondary' }}>
              {t(NEARBY_BAND_HINT_KEY[band])}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('strategic.nearby.readiness.rule')}
      </Typography>
    </Stack>
  );
}
