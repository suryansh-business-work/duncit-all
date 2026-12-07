import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { SlackAlertRouteCard, useSlackAlertsTranslation } from '@duncit/slack/mui';

/**
 * Onboarding › Surveys › Slack Alerts: one channel for external survey
 * answers (duncit.com) and one for internal onboarding survey answers (app,
 * CRM). Onboarding managers may change it; the server enforces the same list.
 */
export default function SurveySlackAlertsPage() {
  const { t } = useSlackAlertsTranslation();
  return (
    <Stack spacing={2}>
      <PageHeader title={t('slackAlerts.title')} subtitle={t('slackAlerts.pageSubtitle')} />
      <SlackAlertRouteCard portal="ONBOARDING" />
    </Stack>
  );
}
