import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DistributionCard, PageHeader, QueryGuard, StatCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { OPENWA_ANALYTICS, type AnalyticsView } from '../queries';
import { viaLabel } from '../shared';
import CallsChart from './CallsChart';

/** The windows the server answers for (it allows 1–90 days). */
const WINDOWS = [7, 30, 90] as const;

function Breakdowns({ a }: Readonly<{ a: AnalyticsView }>) {
  const { t } = useTranslation();
  const empty = t('openwa.analytics.none');
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <DistributionCard title={t('openwa.analytics.topCapabilities')} emptyText={empty} buckets={a.top_capabilities} />
        <DistributionCard title={t('openwa.analytics.byVia')} emptyText={empty} buckets={a.by_via.map((b) => ({ key: viaLabel(b.key, t), count: b.count }))} />
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <DistributionCard title={t('openwa.analytics.refusals')} emptyText={empty} buckets={a.refusals_by_code} />
        <DistributionCard title={t('openwa.analytics.sends')} emptyText={empty} buckets={a.sends_by_account} />
        <DistributionCard title={t('openwa.analytics.eventsByType')} emptyText={empty} buckets={a.events_by_type} />
      </Stack>
    </Stack>
  );
}

/** Tech › OpenWA › Analytics: who calls the gateway, what for, what is refused, and what it sends. */
export default function OpenWaAnalyticsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [days, setDays] = useState<number>(30);
  const { data, previousData, loading, error } = useQuery(OPENWA_ANALYTICS, { variables: { days }, fetchPolicy: 'cache-and-network' });
  const a = (data ?? previousData)?.openwaAnalytics;
  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('openwa.analytics.title')}
        subtitle={t('openwa.analytics.subtitle')}
        actions={
          <TextField select size="small" label={t('openwa.analytics.window')} value={days} onChange={(event) => setDays(Number(event.target.value))} sx={{ minWidth: 160 }}>
            {WINDOWS.map((count) => (
              <MenuItem key={count} value={count}>
                {t('openwa.analytics.days', { vars: { count } })}
              </MenuItem>
            ))}
          </TextField>
        }
      />
      <QueryGuard loading={loading && !a} error={a ? undefined : error} errorText={parseApiError(error)}>
        {a ? (
          <Stack spacing={2.5}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}><StatCard label={t('openwa.analytics.calls')} value={a.calls} hint={t('openwa.analytics.since', { vars: { time: formatDateTime(a.since), zone: a.timezone } })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><StatCard label={t('openwa.analytics.events')} value={a.events} hint={t('openwa.analytics.daysShown', { vars: { count: a.days } })} /></Grid>
            </Grid>
            <CallsChart days={a.calls_by_day} />
            <Breakdowns a={a} />
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
