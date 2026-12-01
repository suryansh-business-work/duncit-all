import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { QueryGuard, SectionCard, StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { useDateFormat } from '@duncit/app-settings';
import { aiTokens, aiUsd } from '@duncit/utils';
import TrendChart from '../../../components/charts/TrendChart';
import { trendSummary } from '../../../components/charts/summaries';
import RangeSelect, { useRangeParam } from '../../ai-features/RangeSelect';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import { AI_SUBSCRIPTION_REPORT, type SubscriptionReport } from '../queries';
import SubscriptionsTable from './SubscriptionsTable';

/**
 * Usage & Limits › Own subscriptions — AI work people did in their own Claude,
 * ChatGPT or another AI app connected to Duncit. Kept apart from Duncit's own
 * spend on purpose: it uses no Duncit tokens and no limit applies to it.
 */
export default function AiSubscriptionsPage() {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const [rangeDays, setRangeDays] = useRangeParam();
  const { data, loading, error } = useQuery<{ aiSubscriptionReport: SubscriptionReport }>(AI_SUBSCRIPTION_REPORT, {
    variables: { range_days: rangeDays },
    fetchPolicy: 'cache-and-network',
  });
  const report = data?.aiSubscriptionReport;
  const rows = useMemo(() => report?.by_person ?? [], [report]);

  return (
    <Stack spacing={2}>
      <PageHeader title={t('ai.limits.subscriptions.title')} subtitle={t('ai.limits.subscriptions.subtitle')} actions={<RangeSelect value={rangeDays} onChange={setRangeDays} />} />
      <Alert severity="success">{t('ai.limits.subscriptions.free')}</Alert>
      <QueryGuard loading={loading && !report} error={report ? undefined : error} errorText={t('ai.limits.loadFailed')} spinnerSx={{ py: 6 }}>
        {() =>
          report ? (
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
                <StatCard label={t('ai.limits.subscriptions.requests')} value={aiTokens(report.calls)} hint={report.by_client.map((client) => client.name).join(', ')} />
                <StatCard label={t('ai.limits.subscriptions.people')} value={aiTokens(report.people)} />
                <StatCard label={t('ai.limits.subscriptions.size')} value={aiTokens(report.estimated_tokens)} hint={t('ai.limits.subscriptions.sizeHint')} />
                <StatCard label={t('ai.limits.subscriptions.cost')} value={aiUsd(report.duncit_cost_usd)} hint={t('ai.limits.subscriptions.costHint')} testId="ai-subscription-cost" />
              </Box>
              <SectionCard title={t('ai.limits.subscriptions.daily')}>
                <Box sx={{ height: 220 }}>
                  <TrendChart
                    type="bar"
                    days={report.series.map((point) => point.date)}
                    series={[{ label: t('ai.limits.subscriptions.requests'), data: report.series.map((point) => point.calls) }]}
                    format={aiTokens}
                    summary={trendSummary(t, t('ai.limits.subscriptions.daily'), report.series.map((point) => point.date), aiTokens(report.calls), formatDay)}
                  />
                </Box>
              </SectionCard>
              <SubscriptionsTable rows={rows} />
            </Stack>
          ) : null
        }
      </QueryGuard>
    </Stack>
  );
}
