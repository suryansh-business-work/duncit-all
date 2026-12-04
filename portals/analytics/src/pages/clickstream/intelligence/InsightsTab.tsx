import { useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamInsight } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import { asCount, asShare } from '../common/format';
import { BASIS_LABEL } from '../common/labels';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_INSIGHTS } from './queries';
import { run } from '../common/run';

const SEVERITY_COLOR: Record<string, 'error' | 'warning' | 'info'> = { HIGH: 'error', MEDIUM: 'warning', LOW: 'info' };

/** One finding: what was seen, whether measured or inferred, how sure, and the counts behind it. */
export function InsightCard({ insight }: Readonly<{ insight: ClickstreamInsight }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={insight.title} subtitle={insight.detail}>
      <Stack spacing={1} data-testid={`clickstream-insight-${insight.id}`}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Chip size="small" color={insight.basis === 'OBSERVED' ? 'success' : 'warning'} label={t(BASIS_LABEL[insight.basis] ?? insight.basis)} data-testid="clickstream-insight-basis" />
          <Chip size="small" color={SEVERITY_COLOR[insight.severity] ?? 'default'} variant="outlined" label={insight.severity} />
          <Chip size="small" variant="outlined" label={t('analytics.clickstream.insights.confidence', { vars: { share: asShare(insight.confidence) } })} />
          <Chip size="small" variant="outlined" label={t('analytics.clickstream.insights.sample', { vars: { count: asCount(insight.sample) } })} />
        </Stack>
        {insight.evidence.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            {t('analytics.clickstream.insights.evidence', { vars: { list: insight.evidence.map((item) => `${item.key} (${asCount(item.count)})`).join(', ') } })}
          </Typography>
        )}
      </Stack>
    </SectionCard>
  );
}

/** Rule-based findings with their evidence — associations, never causes. Needs the Behaviour Intelligence switch. */
export default function InsightsTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_INSIGHTS, { variables: { filter } });
  const insights = data?.getClickstreamBehaviourInsights;
  return (
    <QueryState loading={loading && !insights} error={error} onRetry={() => run(refetch(), 'InsightsTab')} testId="clickstream-insights">
      {insights && (
        <Stack spacing={2} data-testid="clickstream-insights">
          <Alert severity="info">{t('analytics.clickstream.insights.associationNote')}</Alert>
          {insights.note && <Typography variant="body2">{insights.note}</Typography>}
          {insights.insights.length === 0 ? (
            <Typography variant="body2" color="text.secondary" data-testid="clickstream-insights-empty">
              {t('analytics.clickstream.insights.none')}
            </Typography>
          ) : (
            insights.insights.map((insight) => <InsightCard key={insight.id} insight={insight} />)
          )}
        </Stack>
      )}
    </QueryState>
  );
}
