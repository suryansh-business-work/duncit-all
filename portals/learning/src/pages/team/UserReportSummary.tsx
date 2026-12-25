import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import FlagChips from '../../components/FlagChips';
import { formatCount, formatHours } from '../../lib/format';
import { roleName } from '../../lib/learning';
import type { LearningUserReport } from '../../lib/types';

const TILES_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' } } as const;

/** The head of a person's report: who, the one-sentence verdict, the notes, and the five figures. */
export default function UserReportSummary({ report }: Readonly<{ report: LearningUserReport }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        {report.roles.map((role) => (
          <Chip key={role} size="small" variant="outlined" label={roleName(role)} />
        ))}
        <Chip
          size="small"
          color={report.continuous ? 'success' : 'default'}
          variant={report.continuous ? 'filled' : 'outlined'}
          label={report.continuous ? t('learning.report.continuous') : t('learning.report.gaps', { count: report.longest_gap_days })}
        />
      </Stack>
      <Alert severity="info" icon={false} data-testid="report-verdict">
        <Typography variant="subtitle2" component="p">
          {report.verdict}
        </Typography>
      </Alert>
      <FlagChips flags={report.flags} />
      <Box sx={TILES_SX}>
        <StatCard testId="report-completed" label={t('learning.hero.completed')} value={`${formatCount(report.videos_completed)} / ${formatCount(report.videos_total)}`} />
        <StatCard testId="report-hours" label={t('learning.hero.hours')} value={formatHours(report.hours_watched)} />
        <StatCard testId="report-active" label={t('learning.report.activeDays')} value={formatCount(report.active_days)} />
        <StatCard testId="report-streak" label={t('learning.hero.streak')} value={t('learning.hero.days', { count: report.streak_days })} />
        <StatCard testId="report-gap" label={t('learning.report.longestGap')} value={t('learning.hero.days', { count: report.longest_gap_days })} />
      </Box>
    </Stack>
  );
}
