import { Box, Stack } from '@mui/material';
import { Navigate, useNavigate, useParams } from 'react-router';
import type { SurveyLogChannel } from '@duncit/gql-types';
import { DuncitTabs, tabPanelProps, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import SurveyLogsTable from './SurveyLogsTable';

type Tab = 'external' | 'internal';
const CHANNEL: Record<Tab, SurveyLogChannel> = { external: 'EXTERNAL', internal: 'INTERNAL' };
const isTab = (value: string | undefined): value is Tab => value === 'external' || value === 'internal';

/**
 * Onboarding › Surveys › Survey Logs. The channel is the URL's last segment
 * (/surveys/logs/external, /surveys/logs/internal), so each tab — and the link
 * an Onboarding Slack alert carries — is its own address.
 */
export default function SurveyLogsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { channel } = useParams<{ channel: string }>();
  if (!isTab(channel)) return <Navigate to="/surveys/logs/external" replace />;

  const items: DuncitTabItem<Tab>[] = [
    { value: 'external', label: t('externalSurveys.logs.channel.EXTERNAL') },
    { value: 'internal', label: t('externalSurveys.logs.channel.INTERNAL') },
  ];

  return (
    <Stack spacing={2}>
      <PageHeader title={t('externalSurveys.logs.title')} subtitle={t('externalSurveys.logs.subtitle')} />
      <DuncitTabs items={items} value={channel} onChange={(next) => navigate(`/surveys/logs/${next}`)} idPrefix="survey-logs" />
      <Box {...tabPanelProps('survey-logs', channel)}>
        <SurveyLogsTable key={channel} channel={CHANNEL[channel]} />
      </Box>
    </Stack>
  );
}
