import { Card, CardContent, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { EM_DASH } from '@duncit/table';
import { crmFormatDuration } from '@duncit/utils';
import MetricList from '../MetricList';
import { costText, percentText, providerLabel } from '../labels';
import type { CrmCallProviderStats } from '../queries';

/** One carrier over the period: calls, answers, talk time and what it cost. */
export default function ProviderStatsCard({ stats }: Readonly<{ stats: CrmCallProviderStats }>) {
  const { t } = useTranslation();
  const money = (value: number | null | undefined) => costText(value, stats.currency);
  return (
    <Card sx={{ flex: 1, minWidth: 260 }}>
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
          {providerLabel(t, stats.provider)}
        </Typography>
        <MetricList
          items={[
            { label: t('tech.calls.statCalls'), value: stats.calls.toLocaleString() },
            {
              label: t('tech.calls.statAnswered'),
              value: t('tech.calls.statAnsweredValue', {
                vars: { answered: stats.answered.toLocaleString(), rate: percentText(stats.answered, stats.calls) },
              }),
            },
            { label: t('tech.calls.statFailed'), value: stats.failed.toLocaleString() },
            { label: t('tech.calls.statTalkTime'), value: crmFormatDuration(stats.talk_seconds) },
            {
              label: t('tech.calls.statCost'),
              // No call has a cost yet: "0.00" would claim the calls were free.
              value: stats.costed_calls > 0 ? money(stats.cost) : EM_DASH,
              hint: t('tech.calls.statCostedCalls', { vars: { costed: stats.costed_calls, calls: stats.calls } }),
            },
            { label: t('tech.calls.statAvgCost'), value: money(stats.avg_cost_per_call) },
            { label: t('tech.calls.statAiCalls'), value: stats.ai_calls.toLocaleString() },
          ]}
        />
      </CardContent>
    </Card>
  );
}
