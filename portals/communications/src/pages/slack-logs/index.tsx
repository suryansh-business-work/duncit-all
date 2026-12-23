import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useApolloTableFetch } from '@duncit/table';
import type { SlackAlertLog, SlackAlertLogSummary } from '@duncit/slack';
import { useSlackAlertsTranslation } from '@duncit/slack/mui';
import SlackLogsTable from './SlackLogsTable';
import { SLACK_ALERT_LOGS, SLACK_ALERT_LOG_SUMMARY } from './queries';

const TILES = [
  { key: 'total', color: 'default' },
  { key: 'sent', color: 'success' },
  { key: 'failed', color: 'error' },
  { key: 'support', color: 'default' },
  { key: 'finance', color: 'default' },
  { key: 'onboarding', color: 'default' },
  { key: 'venues', color: 'default' },
] as const;

/** Communications › Slack › Logs: what Support, Finance, Onboarding and Venues posted on Slack, filterable. */
export default function SlackLogsPage() {
  const { t } = useSlackAlertsTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<SlackAlertLog>(client, SLACK_ALERT_LOGS, 'slackAlertLogs');
  const { data, error } = useQuery<{ slackAlertLogSummary: SlackAlertLogSummary }>(SLACK_ALERT_LOG_SUMMARY, {
    fetchPolicy: 'cache-and-network',
  });
  const summary = data?.slackAlertLogSummary;

  return (
    <Stack spacing={2}>
      <PageHeader title={t('slackAlerts.logs.title')} subtitle={t('slackAlerts.logs.subtitle')} />
      {error && <Alert severity="error">{error.message}</Alert>}
      {summary && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {TILES.map(({ key, color }) => (
            <Chip key={key} color={color} variant="outlined" label={[t(`slackAlerts.logs.${key}`), summary[key] ?? 0].join(': ')} />
          ))}
        </Stack>
      )}
      <SlackLogsTable fetchRows={fetchRows} />
    </Stack>
  );
}
