import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { KpiGrid } from '../../../analytics-shared/AnalyticsLayout';
import { useCampaignNumbers } from '../../rates';
import type { ContentPanelProps } from '../../registry';
import LeftOutCard from '../../whatsapp/LeftOutCard';
import { NOTIFICATION_CAMPAIGN, type NotificationSource } from '../queries';
import { notificationTiles } from './app-tiles';

/** One that is going out is read again this often, as the rest of its page is. */
const POLL_MS = 10_000;

function Overview({ campaignId, detail }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { campaign, skips } = detail;
  const { data, error } = useQuery<{ campaignDetail: NotificationSource }>(NOTIFICATION_CAMPAIGN, {
    variables: { id: campaignId },
    fetchPolicy: 'no-cache',
    pollInterval: campaign.state === 'SENDING' ? POLL_MS : 0,
  });
  const app = data?.campaignDetail.app;

  return (
    <Stack spacing={2}>
      {error && !data && <Alert severity="error">{parseApiError(error, t('marketing.campaigns.loadFailed'))}</Alert>}
      {app && <KpiGrid tiles={notificationTiles({ t, numbers, campaign, app })} />}
      <LeftOutCard skips={skips} />
    </Stack>
  );
}

/** What became of a notification's push, and who was left out of it and why. A draft has none of it. */
export default function NotificationOverview(props: Readonly<ContentPanelProps>) {
  return props.detail.campaign.state === 'DRAFT' ? null : <Overview {...props} />;
}
