import { Stack } from '@mui/material';
import { campaignClickedLinks, type CampaignChannel, type CampaignRecipientLike } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { DetailSection } from '../parts/DetailSection';
import type { CampaignEventFields } from '../types';
import { CampaignClickedLinks } from './CampaignClickedLinks';
import { CampaignEventTimeline } from './CampaignEventTimeline';

interface Props {
  recipient: CampaignRecipientLike;
  events: readonly CampaignEventFields[];
  channel: CampaignChannel;
}

/** What one person did with a campaign: the links they followed, then every step in order. */
export function CampaignStory({ recipient, events, channel }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2.5}>
      {campaignClickedLinks(events).length > 0 && (
        <DetailSection title={t('campaignHistory.detail.links')}>
          <CampaignClickedLinks events={events} />
        </DetailSection>
      )}
      <DetailSection title={t('campaignHistory.detail.story')}>
        <CampaignEventTimeline recipient={recipient} events={events} channel={channel} />
      </DetailSection>
    </Stack>
  );
}
