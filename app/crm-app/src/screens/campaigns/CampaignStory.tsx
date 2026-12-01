import { Text, XStack, YStack } from 'tamagui';
import {
  campaignClickedLinks,
  campaignEventDevice,
  campaignEventPlace,
  campaignEventSource,
  campaignStory,
  type CampaignStoryItem,
} from '@duncit/utils';

import { StateView } from '@/components/StateView';
import { useCampaignWords } from '@/features/campaigns/useCampaignWords';
import type {
  CampaignPerson,
  LeadCampaign,
  LeadCampaignEvent,
} from '@/features/campaigns/useLeadCampaigns';
import { CrmAppLeadCampaignEventsDocument } from '@/graphql/leadCampaigns';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { LinkText } from '@/screens/lead/tabs/parts/LinkText';
import { StepIcon } from './campaignIcons';
import { CampaignSection } from './CampaignParts';

function ClickedLinks({ events }: Readonly<{ events: readonly LeadCampaignEvent[] }>) {
  const { t, dateTime } = useCampaignWords();
  const links = campaignClickedLinks(events);
  if (links.length === 0) return null;
  return (
    <CampaignSection title={t('campaignHistory.detail.links')}>
      {links.map((link) => (
        <YStack key={link.url} testID="campaign-link">
          <LinkText href={link.url} />
          <Text color="$muted" fontSize="$2">
            {t('campaignHistory.detail.linkTimes', {
              count: link.clicks,
              vars: { last: dateTime(link.last_at) },
            })}
          </Text>
        </YStack>
      ))}
    </CampaignSection>
  );
}

function Step({ item }: Readonly<{ item: CampaignStoryItem<LeadCampaignEvent> }>) {
  const { t, dateTime } = useCampaignWords();
  const { event } = item;
  const on = event ? [campaignEventDevice(event, t), campaignEventPlace(event)] : [];
  const source = event ? campaignEventSource(event, t) : '';
  return (
    <XStack gap="$3" testID={`campaign-step-${item.kind}`}>
      <StepIcon kind={item.kind} tone={item.view.tone} />
      <YStack flex={1}>
        <Text fontWeight="700">{t(item.view.labelKey)}</Text>
        <Text color="$muted" fontSize="$2">
          {[dateTime(item.at), ...on].filter(Boolean).join(' · ')}
        </Text>
        {event?.url ? <LinkText href={event.url} /> : null}
        {source ? (
          <Text color="$muted" fontSize="$2">
            {source}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}

interface Props {
  person: CampaignPerson;
  row: LeadCampaign;
}

/**
 * What the person did with one campaign, read when it is opened: the links
 * they followed, then every step in order with the time, the device, the place
 * and where it was learned from.
 */
export function CampaignStory({ person, row }: Readonly<Props>) {
  const { t } = useCampaignWords();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppLeadCampaignEventsDocument,
    { ...person, recipient_id: row.id },
    { fallbackError: t('campaignHistory.detail.storyFailed') },
  );
  if (!data) return <StateView inline loading={loading} error={error} onRetry={refetch} />;
  const events = data.leadCampaignEvents;
  const story = campaignStory(row.recipient, events, row.channel);
  return (
    <>
      <ClickedLinks events={events} />
      <CampaignSection title={t('campaignHistory.detail.story')}>
        {story.length === 0 ? (
          <Text color="$muted">{t('campaignHistory.detail.storyEmpty')}</Text>
        ) : (
          <YStack gap="$3" testID="campaign-timeline">
            {story.map((item) => (
              <Step key={item.id} item={item} />
            ))}
          </YStack>
        )}
      </CampaignSection>
    </>
  );
}
