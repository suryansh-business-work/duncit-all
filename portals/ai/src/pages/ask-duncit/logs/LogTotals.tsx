import { useQuery } from '@apollo/client/react';
import Grid from '@mui/material/Grid';
import { Alert } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ASK_DUNCIT_LOG_TOTALS } from '../shared/accessQueries';

interface Totals {
  days: number;
  messages: number;
  resolution_rate: number;
  avg_response_ms: number;
  tool_calls: number;
  violations: number;
  out_of_context: number;
}

const DAYS = 30;

/** The numbers above Ask Duncit Logs: how much is asked, how much is settled, how fast. */
export default function LogTotals() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ askDuncitDashboard: Totals }>(ASK_DUNCIT_LOG_TOTALS, { variables: { days: DAYS }, fetchPolicy: 'cache-and-network' });
  if (error) return <Alert severity="error" sx={{ mb: 2 }}>{t('ai.askDuncit.loadFailed')}</Alert>;
  const d = data?.askDuncitDashboard;
  const cards = [
    { key: 'questions', label: t('ai.askDuncit.logs.kpiQuestions', { vars: { days: DAYS } }), value: d?.messages },
    { key: 'resolved', label: t('ai.askDuncit.logs.kpiResolved'), value: d && `${Math.round(d.resolution_rate * 100)}%` },
    { key: 'speed', label: t('ai.askDuncit.logs.kpiSpeed'), value: d && t('ai.askDuncit.logs.seconds', { vars: { n: (d.avg_response_ms / 1000).toFixed(1) } }) },
    { key: 'tools', label: t('ai.askDuncit.logs.kpiTools'), value: d?.tool_calls },
    { key: 'offTopic', label: t('ai.askDuncit.logs.kpiOffTopic'), value: d?.out_of_context, to: '/ask-duncit/out-of-context' },
    { key: 'blocked', label: t('ai.askDuncit.logs.kpiBlocked'), value: d?.violations, to: '/ask-duncit/violations' },
  ];
  return (
    <Grid container spacing={2} sx={{ mb: 3 }}>
      {cards.map((card) => (
        <Grid key={card.key} size={{ xs: 6, sm: 4, lg: 2 }}>
          <StatCard label={card.label} labelVariant="caption" value={card.value ?? 0} valueVariant="h6" to={card.to} loading={loading && !d} />
        </Grid>
      ))}
    </Grid>
  );
}
