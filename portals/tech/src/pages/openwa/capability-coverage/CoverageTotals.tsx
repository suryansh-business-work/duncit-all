import { Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DistributionCard, StatCard } from '@duncit/ui';
import type { CoverageView } from '../queries';
import { accessLabel, capabilityStatusLabel } from '../shared';

/** How much of the gateway Duncit covers: counts by status, access, area and reason, and what is tested. */
export default function CoverageTotals({ coverage: c }: Readonly<{ coverage: CoverageView }>) {
  const { t } = useTranslation();
  const cards = [
    { label: t('openwa.coverage.total'), value: c.total, hint: t('openwa.coverage.returned', { vars: { count: c.returned } }) },
    { label: t('openwa.coverage.tested'), value: c.tested, hint: t('openwa.coverage.verified', { vars: { count: c.verified } }) },
    { label: t('openwa.coverage.gaps'), value: c.gaps, hint: '' },
    { label: t('openwa.coverage.assessed'), value: c.assessed_version, hint: c.engine ? t('openwa.coverage.engine', { vars: { engine: c.engine } }) : t('openwa.coverage.engineUnknown') },
  ];
  const empty = t('openwa.coverage.none');
  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        {cards.map((card) => (
          <Grid key={card.label} size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard label={card.label} value={card.value} hint={card.hint} />
          </Grid>
        ))}
      </Grid>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <DistributionCard title={t('openwa.coverage.byStatus')} emptyText={empty} buckets={c.by_status.map((b) => ({ key: capabilityStatusLabel(b.key, t), count: b.count }))} />
        <DistributionCard title={t('openwa.coverage.byAccess')} emptyText={empty} buckets={c.by_access.map((b) => ({ key: accessLabel(b.key, t), count: b.count }))} />
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <DistributionCard title={t('openwa.coverage.byArea')} emptyText={empty} buckets={c.by_area} />
        <DistributionCard title={t('openwa.coverage.byReason')} emptyText={empty} buckets={c.by_reason} />
      </Stack>
    </Stack>
  );
}
