import { LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import { scoreColor } from './hostDisplay';

/** The month's score as a bar the eye can scan down, with the percent beside it. */
export default function HostScoreBar({ score }: Readonly<{ score: number }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }}>
      <LinearProgress
        variant="determinate"
        value={score}
        color={scoreColor(score)}
        sx={{ flex: 1 }}
        aria-label={t('clubAdmin.hosts.scoreAria', { vars: { score } })}
      />
      <Typography variant="caption" sx={{ fontWeight: 700 }}>
        {t('clubAdmin.hosts.scorePercent', { vars: { score } })}
      </Typography>
    </Stack>
  );
}
