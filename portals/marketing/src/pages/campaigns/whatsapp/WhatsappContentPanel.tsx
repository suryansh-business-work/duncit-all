import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignState } from '../queries';
import type { ContentPanelProps } from '../registry';
import { SentMessage } from './communications';
import ContentFacts from './content/ContentFacts';
import SyncCard from './content/SyncCard';
import LinkList from './message/LinkList';
import { savedLinks, sentLinks } from './message/links';
import { WHATSAPP_CAMPAIGN, type WhatsappCampaignSource } from './queries';

/** Not gone out yet: what it says is what it would say. */
const WAITING: ReadonlySet<CampaignState> = new Set<CampaignState>(['DRAFT', 'SCHEDULED']);

/** What a WhatsApp campaign said, which of its links are tracked, and what AiSensy says happened to it. */
export default function WhatsappContentPanel({ campaignId, detail }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ campaignDetail: WhatsappCampaignSource }>(WHATSAPP_CAMPAIGN, {
    variables: { id: campaignId },
    fetchPolicy: 'no-cache',
  });
  const whatsapp = data?.campaignDetail.whatsapp;
  const waiting = WAITING.has(detail.campaign.state);
  const ownCode = t('marketing.campaigns.whatsapp.ownCode');
  const heading = waiting ? { title: t('marketing.campaigns.whatsapp.previewTitle'), hint: t('marketing.campaigns.whatsapp.notSentYet') } : {};
  const reread = async () => (await refetch()).data?.campaignDetail.whatsapp?.sync_error;

  return (
    <QueryGuard
      loading={loading && !data}
      error={data ? undefined : error}
      errorText={error && parseApiError(error, t('marketing.campaigns.loadFailed'))}
      notFound={!whatsapp}
      notFoundText={t('marketing.campaigns.whatsapp.notWritten')}
    >
      {() =>
        whatsapp && (
          <Stack spacing={2}>
            <SectionCard title={t('marketing.campaigns.whatsapp.content')}>
              <Stack spacing={2}>
                <ContentFacts whatsapp={whatsapp} />
                <SentMessage
                  campaignName={whatsapp.wa_campaign_name}
                  params={whatsapp.template_params}
                  media={whatsapp.media ?? undefined}
                  buttons={whatsapp.buttons.map(({ index, value, url }) => ({ index, value: url ? ownCode : value }))}
                  note={t('marketing.campaigns.whatsapp.eachPerson')}
                  {...heading}
                />
              </Stack>
            </SectionCard>
            <SectionCard title={t('marketing.campaigns.whatsapp.linksTitle')} subtitle={t('marketing.campaigns.whatsapp.linksText')}>
              <LinkList links={waiting ? savedLinks(whatsapp) : sentLinks(detail.links)} none={t('marketing.campaigns.links.empty')} />
            </SectionCard>
            {!waiting && <SyncCard campaignId={campaignId} whatsapp={whatsapp} reread={reread} />}
          </Stack>
        )
      }
    </QueryGuard>
  );
}
