import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { formatElapsedMs, useTranslation } from '@duncit/app-settings';
import { Loader, SectionCard, StatCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import TrendChart from '../../entity-analytics/TrendChart';
import { USER_APP_TIME } from '../queries';
import { durationTrend } from '../time-spent/time-spent-copy';

const GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } } as const;

type View = 'daily' | 'monthly';

/** User Analytics: how long the member spends in the Duncit app, as tiles and daily or monthly time. */
export default function UserAppTimeCard({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>('daily');
  const { data, loading, error } = useQuery(USER_APP_TIME, { variables: { user_id: userId } });
  const time = data?.userAppTime;
  const none = t('analytics.product.timeSpent.none');
  const value = (ms: number | null | undefined) => (ms === null || ms === undefined ? none : formatElapsedMs(ms));
  const toggle = (
    <ToggleButtonGroup size="small" exclusive value={view} onChange={(_e, next: View | null) => next && setView(next)} aria-label={t('analytics.product.timeSpent.viewLabel')}>
      <ToggleButton value="daily">{t('analytics.product.timeSpent.daily')}</ToggleButton>
      <ToggleButton value="monthly">{t('analytics.product.timeSpent.monthly')}</ToggleButton>
    </ToggleButtonGroup>
  );
  return (
    <SectionCard title={t('analytics.product.timeSpent.userTitle')} subtitle={t('analytics.product.timeSpent.userSubtitle')} action={time ? toggle : undefined}>
      <Stack spacing={2} data-testid="product-user-app-time">
        {loading && !time && <Loader variant="inline" />}
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {time && time.lifetime_sessions === 0 && <Alert severity="info">{t('analytics.product.timeSpent.userEmpty')}</Alert>}
        {time && time.lifetime_sessions > 0 && (
          <>
            <Box sx={GRID}>
              <StatCard label={t('analytics.product.timeSpent.today')} value={value(time.today_ms)} />
              <StatCard label={t('analytics.product.timeSpent.last7Days')} value={value(time.last_7_days_ms)} />
              <StatCard label={t('analytics.product.timeSpent.thisMonth')} value={value(time.this_month_ms)} />
              <StatCard label={t('analytics.product.timeSpent.lifetime')} value={value(time.lifetime_ms)} />
              <StatCard
                label={t('analytics.product.timeSpent.avgDaily')}
                value={value(time.avg_per_active_day_ms)}
                hint={t('analytics.product.timeSpent.activeDaysOf30', { vars: { days: time.active_days_30 } })}
              />
              <StatCard label={t('analytics.product.timeSpent.avgSession')} value={value(time.avg_session_ms)} />
              <StatCard label={t('analytics.product.timeSpent.avgMonthly')} value={value(time.avg_per_active_month_ms)} />
              <StatCard label={t('analytics.product.timeSpent.last30Days')} value={value(time.last_30_days_ms)} />
            </Box>
            <TrendChart
              label={view === 'daily' ? t('analytics.product.timeSpent.userDailyTrend') : t('analytics.product.timeSpent.userMonthlyTrend')}
              trend={
                view === 'daily'
                  ? durationTrend('prd_user_time_daily', time.daily.map((day) => day.date), [{ key: 'prd_series_time_total', values: time.daily.map((day) => day.time_ms) }])
                  : durationTrend(
                      'prd_user_time_monthly',
                      time.monthly.map((month) => month.month),
                      [{ key: 'prd_series_time_total', values: time.monthly.map((month) => month.time_ms) }],
                      'MONTH'
                    )
              }
            />
          </>
        )}
      </Stack>
    </SectionCard>
  );
}
