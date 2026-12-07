import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { SlackAlertRouteCard } from '@duncit/slack/mui';
import FormFieldsCard from './FormFieldsCard';

/** This page's own event; the other five are on Support › Slack alerts. */
const EVENTS = ['SUPPORT_REPORTED_PROBLEM'] as const;

/** Everything Support decides about Report a Problem: what the app asks, and
 * who gets told when someone answers. */
export default function ReportProblemSettingsPage() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('support.problemSettings.title')}
        subtitle={t('support.problemSettings.subtitle')}
      />
      <FormFieldsCard />
      <SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />
    </Stack>
  );
}
