import { Box, Stack, Typography } from '@mui/material';
import { NEARBY_BAND_KEY, NEARBY_READINESS_LEVELS, nearbyBand, nearbyShade } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { useBandColors } from './useBandColors';

/** One zone's level as its shade and its number, so it never rests on colour alone. */
export default function ReadinessChip({ level }: Readonly<{ level: number }>) {
  const { t } = useTranslation();
  const colors = useBandColors();
  const band = t(NEARBY_BAND_KEY[nearbyBand(level)]);
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} title={t('strategic.nearby.readiness.shade', { vars: { level, band } })}>
      <Box
        component="span"
        aria-hidden
        sx={{ width: (theme) => theme.spacing(2), height: (theme) => theme.spacing(2), borderRadius: 0.5, border: 1, borderColor: 'divider', bgcolor: nearbyShade(level, colors) }}
      />
      <Typography variant="body2">{`${t('strategic.nearby.readiness.level', { vars: { level, levels: NEARBY_READINESS_LEVELS } })}, ${band}`}</Typography>
    </Stack>
  );
}
