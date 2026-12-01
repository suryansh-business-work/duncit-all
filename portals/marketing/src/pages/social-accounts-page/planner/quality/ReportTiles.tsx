import { Box } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { QualityReport } from '../queries';

/** The period in four numbers. */
export default function ReportTiles({ report }: Readonly<{ report: QualityReport }>) {
  const { t, locale } = useTranslation();
  const number = (value: number) => value.toLocaleString(locale);
  const average = report.average_score === null ? t('marketing.planner.notYet') : t('marketing.planner.scoreValue', { vars: { score: report.average_score } });
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }} data-testid="planner-report-tiles">
      <StatCard label={t('marketing.planner.averageScore')} value={average} />
      <StatCard label={t('marketing.planner.checkedPosts')} value={t('marketing.planner.checkedOf', { vars: { checked: number(report.checked), posts: number(report.posts) } })} />
      <StatCard label={t('marketing.planner.belowTarget', { vars: { min: report.min_score } })} value={number(report.below_min)} />
      <StatCard label={t('marketing.planner.changedSince')} value={number(report.stale)} />
    </Box>
  );
}
