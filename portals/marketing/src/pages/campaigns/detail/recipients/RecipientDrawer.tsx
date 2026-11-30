import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { DetailsDrawer, InfoRow, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import DeviceList from '../../app/parts/DeviceList';
import type { CampaignChannel } from '../../channels';
import { CAMPAIGN_RECIPIENT, type CampaignRecipient, type CampaignRecipientDetail } from '../../queries';
import { CampaignRecipientFacts, CampaignRecipientNotice, CampaignStory } from '../../shared/history';

interface Props {
  channel: CampaignChannel;
  campaignId: string;
  currency: string;
  recipient: CampaignRecipient;
  onClose: () => void;
}

/** One person of a campaign: how they were reached, and every open, click and reply of theirs in order. */
export default function RecipientDrawer({ channel, campaignId, currency, recipient, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ campaignRecipient: CampaignRecipientDetail }>(CAMPAIGN_RECIPIENT, {
    variables: { channel, id: campaignId, recipient_id: recipient.id },
    fetchPolicy: 'no-cache',
  });
  const detail = data?.campaignRecipient;

  return (
    <DetailsDrawer open title={recipient.name || recipient.address} subtitle={recipient.name ? recipient.address : undefined} closeLabel={t('shell.common.close')} onClose={onClose}>
      <QueryGuard loading={loading} error={error} errorText={error && parseApiError(error, t('marketing.campaigns.recipient.loadFailed'))}>
        {() =>
          detail && (
            <Stack spacing={2}>
              <CampaignRecipientNotice recipient={detail.recipient} />
              <SectionCard title={t('marketing.campaigns.recipient.facts')}>
                <CampaignRecipientFacts recipient={detail.recipient} channel={channel} currency={currency} />
                {channel === 'NOTIFICATION' && <InfoRow label={t('marketing.campaigns.notification.pushDevices')} value={<DeviceList devices={detail.recipient.push_devices ?? []} />} sx={{ mt: 2 }} />}
              </SectionCard>
              <CampaignStory recipient={detail.recipient} events={detail.events} channel={channel} />
            </Stack>
          )
        }
      </QueryGuard>
    </DetailsDrawer>
  );
}
