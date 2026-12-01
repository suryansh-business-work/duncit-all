import { XStack } from 'tamagui';
import { campaignChannelKey, type CampaignChannel } from '@duncit/utils';

import { SelectChip } from '@/components/mobile/SelectChip';
import type { LeadCampaignSummary } from '@/features/campaigns/useLeadCampaigns';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  summary: LeadCampaignSummary;
  /** The one picked; null is all of them. */
  value: CampaignChannel | null;
  onChange: (channel: CampaignChannel | null) => void;
}

/** Every channel the person has campaigns on, with how many; one at a time, or all — the portal's chips. */
export function ChannelFilter({ summary, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack
      gap="$2"
      flexWrap="wrap"
      role="radiogroup"
      aria-label={t('campaignHistory.filter.label')}
    >
      <SelectChip
        label={t('campaignHistory.filter.all', { vars: { count: summary.campaigns } })}
        selected={value === null}
        onPress={() => onChange(null)}
        testID="campaign-filter-ALL"
      />
      {summary.by_channel.map(({ channel, count }) => (
        <SelectChip
          key={channel}
          label={t('campaignHistory.filter.one', {
            vars: { channel: t(campaignChannelKey(channel)), count },
          })}
          selected={value === channel}
          onPress={() => onChange(channel)}
          testID={`campaign-filter-${channel}`}
        />
      ))}
    </XStack>
  );
}
