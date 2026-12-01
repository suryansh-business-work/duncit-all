import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, List, ListItem, ListItemText, Rating, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { QueryGuard, StatCard } from '@duncit/ui';
import { INSIGHTS } from '../../graphql/operations';
import { formatCount, formatDuration, formatRate } from '../../lib/format';
import type { Improvement, Insights } from '../../lib/types';
import Improvements from './Improvements';

/** The score and what it is made of. A part nobody measured is said so, never drawn as zero. */
function Score({ insights }: Readonly<{ insights: Insights }>) {
  const { t } = useTranslation();
  const { parts, score } = insights;
  const rows = [
    { label: t('workflows.insights.partSuccess'), rate: parts.success_rate },
    { label: t('workflows.insights.partUseful'), rate: parts.useful_rate },
    { label: t('workflows.insights.partRating'), rate: parts.rating },
    { label: t('workflows.insights.partDecisions'), rate: parts.decision_accuracy },
  ];
  return (
    <Stack spacing={1.25}>
      <StatCard label={t('workflows.insights.score')} value={score === null ? t('workflows.common.notMeasured') : Math.round(score)} hint={score === null ? t('workflows.insights.noScore') : t('workflows.insights.scoreHint')} percent={score ?? undefined} progressColor="primary" />
      {rows.map((row) => (
        <Stack key={row.label} spacing={0.25}>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2">{row.label}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {formatRate(row.rate, t)}
            </Typography>
          </Stack>
          {row.rate === null ? null : <LinearProgress variant="determinate" value={Math.round(row.rate * 100)} aria-label={row.label} />}
        </Stack>
      ))}
    </Stack>
  );
}

/** How often it ran and what it used. */
function Usage({ insights }: Readonly<{ insights: Insights }>) {
  const { t, locale } = useTranslation();
  const { totals } = insights;
  const rows: [string, string][] = [
    [t('workflows.dashboard.runs'), formatCount(totals.runs, locale)],
    [t('workflows.dashboard.noOutput'), formatCount(totals.no_output, locale)],
    [t('workflows.dashboard.averageTime'), formatDuration(totals.average_ms, t)],
    [t('workflows.dashboard.changes'), formatCount(totals.changes, locale)],
    [t('workflows.step.tokens'), formatCount(totals.tokens_used, locale)],
    [t('workflows.approvals.title'), t('workflows.insights.approvals', { vars: { yes: insights.approvals_approved, no: insights.approvals_rejected } })],
  ];
  return (
    <Stack component="dl" spacing={0.5} sx={{ m: 0 }}>
      {rows.map(([label, value]) => (
        <Stack key={label} direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
            {label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>
            {value}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function Ratings({ insights }: Readonly<{ insights: Insights }>) {
  const { t } = useTranslation();
  if (!insights.ratings.length) return <Typography variant="body2">{t('workflows.insights.noRatings')}</Typography>;
  return (
    <List dense disablePadding>
      {insights.ratings.map((row) => (
        <ListItem key={row.id} disableGutters>
          <ListItemText primary={<Rating size="small" readOnly value={row.stars} aria-label={t('workflows.run.rating', { vars: { n: row.stars } })} />} secondary={[row.user_name, row.comment].filter(Boolean).join(': ')} />
        </ListItem>
      ))}
    </List>
  );
}

/** How good a workflow is, why, and how it could be better. */
export default function InsightsPanel({ workflowId }: Readonly<{ workflowId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ workflowInsights: Insights; workflowImprovements: Improvement[] }>(INSIGHTS, { variables: { workflow_id: workflowId, days: 90 }, fetchPolicy: 'cache-and-network' });
  const insights = data?.workflowInsights;
  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error}>
      {insights ? (
        <Stack spacing={2} data-testid="workflow-insights">
          <Score insights={insights} />
          <Usage insights={insights} />
          {insights.failure_causes.length ? (
            <Stack spacing={1}>
              <Typography variant="overline">{t('workflows.insights.failures')}</Typography>
              {insights.failure_causes.map((cause) => (
                <Alert key={cause.code} severity="error">
                  {`${cause.message || cause.code} (${t('workflows.dashboard.timesCount', { vars: { count: cause.count } })})`}
                </Alert>
              ))}
            </Stack>
          ) : null}
          <Improvements workflowId={workflowId} rows={data.workflowImprovements} onChanged={() => refetch()} />
          <Typography variant="overline">{t('workflows.insights.ratings')}</Typography>
          <Ratings insights={insights} />
        </Stack>
      ) : null}
    </QueryGuard>
  );
}
