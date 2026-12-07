import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useUserData } from '@duncit/user-context';
import { SlackAlertRouteCard, useSlackAlertsTranslation } from '@duncit/slack/mui';

/**
 * Who may change Finance's Slack alerts. Mirrors the server's FINANCE write list
 * (server/src/modules/platform/slack/alerts/slackAlert.resolver.ts). UI only:
 * the server re-checks it on every save and test.
 */
export const SLACK_ALERT_WRITE_ROLES: readonly string[] = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'FINANCE_MANAGER'];

/**
 * Finance › Settings › Slack alerts: one channel per money event, from
 * withdrawals waiting for approval to refunds the gateway refused. A Finance
 * reader sees where each goes but cannot change it.
 */
export default function SlackAlertsPage() {
  const { t } = useSlackAlertsTranslation();
  const { user } = useUserData();
  const canEdit = (user?.roles ?? []).some((role) => SLACK_ALERT_WRITE_ROLES.includes(role));
  return (
    <Stack spacing={2}>
      <PageHeader title={t('slackAlerts.title')} subtitle={t('slackAlerts.pageSubtitle')} />
      <SlackAlertRouteCard portal="FINANCE" canEdit={canEdit} />
    </Stack>
  );
}
