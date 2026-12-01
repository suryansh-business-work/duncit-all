import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, MenuItem, Stack, TextField } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { QueryGuard, SectionCard, StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { useDateFormat } from '@duncit/app-settings';
import { aiTokens, aiUsd } from '@duncit/utils';
import TrendChart from '../../../components/charts/TrendChart';
import { trendSummary } from '../../../components/charts/summaries';
import RangeSelect, { useRangeParam } from '../../ai-features/RangeSelect';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import DetailsLink from '../../overview-dashboard/DetailsLink';
import { AI_USAGE_REPORT, type UsageReport, type UsageRow } from '../queries';
import ReportTable from './ReportTable';

type Tab = 'person' | 'app' | 'device' | 'feature' | 'model';
const CHANNELS = ['MWEB', 'NATIVE', 'PORTAL', 'SYSTEM', 'OTHER'] as const;
const TAB_ID_PREFIX = 'ai-history';

type Translate = ReturnType<typeof useTranslation>['t'];

const buildTabs = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'person', label: t('ai.limits.history.byPerson') },
  { value: 'app', label: t('ai.limits.history.byApp') },
  { value: 'device', label: t('ai.limits.history.byDevice') },
  { value: 'feature', label: t('ai.limits.history.byFeature') },
  { value: 'model', label: t('ai.limits.history.byModel') },
];

const channelLabels = (t: Translate): Record<(typeof CHANNELS)[number], string> => ({
  MWEB: t('ai.limits.channel.MWEB'),
  NATIVE: t('ai.limits.channel.NATIVE'),
  PORTAL: t('ai.limits.channel.PORTAL'),
  SYSTEM: t('ai.limits.channel.SYSTEM'),
  OTHER: t('ai.limits.channel.OTHER'),
});

const rowsOf = (report: UsageReport, tab: Tab): UsageRow[] =>
  ({ person: report.by_person, app: report.by_app, device: report.by_device, feature: report.by_feature, model: report.by_model })[tab];

/**
 * Usage & Limits › History — who used AI, from which app, on which device and
 * for what. Read from the calls themselves, so it goes back further than the
 * limits do; one call at a time is in OpenAI › Logs.
 */
export default function AiUsageHistoryPage() {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const [rangeDays, setRangeDays] = useRangeParam();
  const [channel, setChannel] = useState('');
  const items = useMemo(() => buildTabs(t), [t]);
  const tabs = useTabParam<Tab>({ items, fallback: 'person' });
  const { data, loading, error } = useQuery<{ aiUsageReport: UsageReport }>(AI_USAGE_REPORT, {
    variables: { range_days: rangeDays, channel: channel || null },
    fetchPolicy: 'cache-and-network',
  });
  const report = data?.aiUsageReport;
  const labels = channelLabels(t);

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('ai.limits.history.title')}
        subtitle={t('ai.limits.history.subtitle')}
        actions={
          <Stack direction="row" spacing={1}>
            <TextField select size="small" label={t('ai.limits.history.from')} value={channel} onChange={(event) => setChannel(event.target.value)} sx={{ minWidth: 150 }}>
              <MenuItem value="">{t('ai.limits.history.everywhere')}</MenuItem>
              {CHANNELS.map((key) => (
                <MenuItem key={key} value={key}>
                  {labels[key]}
                </MenuItem>
              ))}
            </TextField>
            <RangeSelect value={rangeDays} onChange={setRangeDays} />
          </Stack>
        }
      />
      <QueryGuard loading={loading && !report} error={report ? undefined : error} errorText={t('ai.limits.loadFailed')} spinnerSx={{ py: 6 }}>
        {() =>
          report ? (
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
                <StatCard label={t('ai.limits.overview.spent')} value={aiUsd(report.cost_usd)} />
                <StatCard label={t('ai.limits.people.calls')} value={aiTokens(report.calls)} />
                <StatCard label={t('ai.limits.people.tokens')} value={aiTokens(report.total_tokens)} />
                <StatCard label={t('ai.limits.people.refused')} value={aiTokens(report.skipped_calls)} />
              </Box>
              <SectionCard title={t('ai.limits.history.daily')} action={<DetailsLink to="/openai/logs" label={t('ai.limits.history.allCalls')} />}>
                <Box sx={{ height: 240 }}>
                  <TrendChart
                    type="line"
                    days={report.series.map((point) => point.date)}
                    series={[{ label: t('ai.limits.overview.spent'), data: report.series.map((point) => point.cost_usd) }]}
                    format={aiUsd}
                    summary={trendSummary(t, t('ai.limits.history.daily'), report.series.map((point) => point.date), aiUsd(report.cost_usd), formatDay)}
                  />
                </Box>
              </SectionCard>
              <DuncitTabs {...tabs} idPrefix={TAB_ID_PREFIX} searchable={false} variant="scrollable" aria-label={t('ai.limits.history.title')} />
              <Box {...tabPanelProps(TAB_ID_PREFIX, tabs.value)}>
                <ReportTable key={tabs.value} tableId={`ai-history-${tabs.value}`} label={t('ai.limits.history.title')} rows={rowsOf(report, tabs.value)} />
              </Box>
            </Stack>
          ) : null
        }
      </QueryGuard>
    </Stack>
  );
}
