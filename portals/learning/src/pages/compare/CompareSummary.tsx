import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import LabeledProgress from '../../components/LabeledProgress';
import { formatPercent } from '../../lib/format';
import type { LearningColleaguePage } from '../../lib/types';
import { hasRanking } from './useColleagues';

/**
 * Your bar next to the team's average, with a plain sentence that says who is
 * ahead. Nothing ranks or shames: it only states the two figures.
 */
export default function CompareSummary({ page }: Readonly<{ page: LearningColleaguePage }>) {
  const { t } = useTranslation();
  const mine = page.me?.percent_complete ?? 0;
  const average = page.average_percent_complete;
  const sentence = page.me
    ? t('learning.compare.sentence', { vars: { average: formatPercent(average), mine: formatPercent(mine) } })
    : t('learning.compare.noMe', { vars: { average: formatPercent(average) } });
  return (
    <Stack spacing={1.5} data-testid="compare-summary">
      <Typography variant="body1">{sentence}</Typography>
      {page.me && (
        <LabeledProgress
          value={mine}
          color="success"
          label={t('learning.compare.myBar', { vars: { percent: formatPercent(mine) } })}
          text={t('learning.compare.you', { vars: { percent: formatPercent(mine) } })}
        />
      )}
      <LabeledProgress
        value={average}
        label={t('learning.compare.averageBar', { vars: { percent: formatPercent(average) } })}
        text={t('learning.compare.average', { vars: { percent: formatPercent(average) } })}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {page.my_rank && hasRanking(page)
          ? t('learning.compare.rank', { vars: { rank: page.my_rank, size: page.team_size } })
          : t('learning.compare.teamSize', { count: page.team_size })}
      </Typography>
    </Stack>
  );
}
