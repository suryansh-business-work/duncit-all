import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/mobile/EmptyState';
import { StateView } from '@/components/StateView';
import { useLeadCampaigns, type CampaignPerson } from '@/features/campaigns/useLeadCampaigns';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { CampaignRow } from './CampaignRow';
import { CampaignSummary } from './CampaignSummary';
import { ChannelFilter } from './ChannelFilter';

type Campaigns = ReturnType<typeof useLeadCampaigns>;

/** The figures and the channels over the list; a line when the figures could not be read. */
function Overview({ campaigns }: Readonly<{ campaigns: Campaigns }>) {
  const { t } = useTranslation();
  const { summary, rows } = campaigns;
  if (!summary.data) {
    return summary.error ? (
      <TabAlert tone="warning">{t('campaignHistory.summaryFailed')}</TabAlert>
    ) : (
      <StateView inline loading />
    );
  }
  const figures = summary.data.leadCampaignSummary;
  // Every campaign says which money it is in; the figures are in the same one.
  const currency = rows.find((row) => row.campaign)?.campaign?.stats.currency;
  return (
    <>
      <CampaignSummary summary={figures} currency={currency} />
      {figures.by_channel.length > 0 ? (
        <ChannelFilter
          summary={figures}
          value={campaigns.channel}
          onChange={campaigns.setChannel}
        />
      ) : null}
    </>
  );
}

function List({ campaigns, person }: Readonly<{ campaigns: Campaigns; person: CampaignPerson }>) {
  const { t } = useTranslation();
  const { list, rows } = campaigns;
  const none = campaigns.channel
    ? { title: t('campaignHistory.emptyChannelTitle'), body: t('campaignHistory.emptyChannelBody') }
    : { title: t('campaignHistory.emptyTitle'), body: t('campaignHistory.emptyBody') };
  return (
    <YStack gap="$2">
      {rows.map((row) => (
        <CampaignRow key={row.id} person={person} row={row} />
      ))}
      <StateView
        loading={list.loading && rows.length === 0}
        error={list.error}
        empty={rows.length === 0 ? none.title : null}
        emptyHint={none.body}
        emptyIcon="campaign"
        onRetry={campaigns.retry}
      />
      {rows.length > 0 ? (
        <Text color="$muted" fontSize="$2" aria-live="polite">
          {t('campaignHistory.showing', { vars: { shown: rows.length, total: list.total } })}
        </Text>
      ) : null}
      {list.hasMore ? (
        <DuncitButton
          label={t('campaignHistory.loadMore')}
          onPress={list.loadMore}
          variant="outline"
          loading={list.loading}
          testID="campaign-load-more"
        />
      ) : null}
    </YStack>
  );
}

/**
 * Every marketing campaign one lead was part of — the CRM portal's Campaigns
 * tab: the figures, a filter by channel, and a row per campaign that opens to
 * everything about it.
 */
export function CampaignHistory({ person }: Readonly<{ person: CampaignPerson }>) {
  const { t } = useTranslation();
  const campaigns = useLeadCampaigns(person);
  if (campaigns.refused) {
    return (
      <EmptyState
        icon="lock-outline"
        title={t('campaignHistory.refusedTitle')}
        body={t('campaignHistory.refusedBody')}
        testID="campaigns-refused"
      />
    );
  }
  return (
    <YStack gap="$3" testID="lead-campaigns">
      <YStack gap="$1">
        <Text role="heading" fontSize="$5" fontWeight="800">
          {t('campaignHistory.title')}
        </Text>
        <Text color="$muted" fontSize="$2">
          {t('campaignHistory.subtitle')}
        </Text>
      </YStack>
      <Overview campaigns={campaigns} />
      <List campaigns={campaigns} person={person} />
    </YStack>
  );
}
