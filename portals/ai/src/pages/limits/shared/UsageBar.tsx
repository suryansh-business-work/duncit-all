import { LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { AI_STATE_TONES, aiPercent } from '@duncit/utils';
import type { Allowance } from '../queries';
import { usedText } from './usage-text';

/** How much of an allowance is used: the figure, and the bar under it. */
export default function UsageBar({ row }: Readonly<{ row: Allowance }>) {
  const { t } = useTranslation();
  const percent = aiPercent(row.percent);
  return (
    <Stack spacing={0.5} sx={{ width: '100%' }}>
      <Typography variant="body2">{usedText(row, t)}</Typography>
      <LinearProgress
        variant="determinate"
        value={percent}
        color={AI_STATE_TONES[row.state]}
        aria-label={t('ai.limits.meter', { vars: { name: row.name || row.key, percent } })}
      />
    </Stack>
  );
}
