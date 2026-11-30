import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useSetBreadcrumbs } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { CHANNEL_PATH, type CampaignChannel } from '../channels';
import { CAMPAIGN_DETAIL, type CampaignDetail } from '../queries';
import { useCampaignActions } from '../shared/useCampaignActions';
import CampaignHeader from './CampaignHeader';
import CampaignTabs from './CampaignTabs';
import CampaignWarnings from './CampaignWarnings';

/** A campaign that is going out is read again this often, and left alone once it has gone. */
const POLL_MS = 10_000;

/** One campaign of any channel: where it stands, what it came to, whom it reached and what it said. */
export default function CampaignDetailPage({ channel }: Readonly<{ channel: CampaignChannel }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const [sending, setSending] = useState(false);
  const { data, loading, error, refetch } = useQuery<{ campaignDetail: CampaignDetail }>(CAMPAIGN_DETAIL, {
    variables: { channel, id },
    fetchPolicy: 'cache-and-network',
    pollInterval: sending ? POLL_MS : 0,
  });
  const detail = data?.campaignDetail;
  const going = detail?.campaign.state === 'SENDING';
  useEffect(() => setSending(going), [going]);
  useSetBreadcrumbs(detail ? [{ label: detail.campaign.name }] : null);

  const back = useCallback(() => navigate(CHANNEL_PATH[channel]), [channel, navigate]);
  const { run, busy } = useCampaignActions(
    useCallback(
      (action) => {
        if (action === 'DELETE') back();
        else refetch().catch(() => undefined);
      },
      [back, refetch],
    ),
  );

  return (
    <QueryGuard
      loading={loading && !data}
      error={data ? undefined : error}
      errorText={error && parseApiError(error, t('marketing.campaigns.loadFailed'))}
      notFound={!detail}
      notFoundText={t('marketing.campaigns.notFound')}
      notFoundSeverity="warning"
    >
      {() =>
        detail && (
          <Stack spacing={2} data-testid="campaign-detail">
            <CampaignHeader campaign={detail.campaign} busy={busy} onBack={back} onAction={(action) => run(action, detail.campaign)} />
            <CampaignWarnings campaign={detail.campaign} />
            <CampaignTabs detail={detail} />
          </Stack>
        )
      }
    </QueryGuard>
  );
}
