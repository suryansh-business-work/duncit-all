import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { SlackAlertRouteCard, useSlackAlertsTranslation } from '@duncit/slack/mui';

/**
 * Support › Slack alerts: one channel per queue (SOS alerts, callback requests,
 * tickets, Chat with Us, FAQ submissions, reported problems). Every Support role
 * may change it; the server enforces the same list.
 */
export default function SlackAlertsPage() {
  const { t } = useSlackAlertsTranslation();
  return (
    <Stack spacing={2}>
      <PageHeader title={t('slackAlerts.title')} subtitle={t('slackAlerts.pageSubtitle')} />
      <SlackAlertRouteCard portal="SUPPORT" />
    </Stack>
  );
}
