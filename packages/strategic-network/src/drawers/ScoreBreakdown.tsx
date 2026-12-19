import { Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '../i18n';
import { ScoreChip } from '../StrategicChips';
import type { Compatibility } from '../types';
import ScoreFactors from './ScoreFactors';

/** One direction of the pair: what earned points, then what nobody has proven, kept apart. */
export default function ScoreBreakdown({ title, compatibility }: Readonly<{ title: string; compatibility: Compatibility | null | undefined }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <Stack component="section" spacing={1.25} aria-label={title}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="subtitle2" component="h3">
          {title}
        </Typography>
        <ScoreChip score={compatibility?.score} />
      </Stack>
      {compatibility ? (
        <>
          <ScoreFactors breakdown={compatibility.breakdown} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('strategic.scores.version', { vars: { rules: compatibility.rules_version, weights: compatibility.weights_version, date: formatDateTime(compatibility.calculated_at) } })}
          </Typography>
        </>
      ) : (
        <Typography variant="body2">{t('strategic.scores.notScored')}</Typography>
      )}
    </Stack>
  );
}
