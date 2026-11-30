import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import {
  campaignAboutFacts,
  campaignNotice,
  campaignOutcome,
  campaignRecipientFacts,
  campaignRecipientStatusView,
  campaignRowLine,
  campaignStateView,
} from '@duncit/utils';

import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { useCampaignWords } from '@/features/campaigns/useCampaignWords';
import type { CampaignPerson, LeadCampaign } from '@/features/campaigns/useLeadCampaigns';
import { DetailRow } from '@/screens/lead/tabs/parts/DetailRow';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { ChannelMark } from './campaignIcons';
import { CampaignSection, FactRows } from './CampaignParts';
import { CampaignStory } from './CampaignStory';

interface Props {
  person: CampaignPerson;
  row: LeadCampaign;
}

const NOTICE_TONE = { warning: 'warning', error: 'danger', info: 'info' } as const;

/** Everything about one campaign: why it did not reach them, the facts, what they did and the campaign itself. */
function CampaignDetails({ person, row }: Readonly<Props>) {
  const { channel, recipient, campaign } = row;
  const words = useCampaignWords(campaign?.stats.currency);
  const { t } = words;
  const notice = campaignNotice(recipient, t);
  return (
    <YStack gap="$3" testID={`campaign-details-${row.id}`}>
      {notice ? <TabAlert tone={NOTICE_TONE[notice.tone]}>{notice.text}</TabAlert> : null}
      <CampaignSection title={t('campaignHistory.detail.theirs')}>
        <FactRows
          facts={campaignRecipientFacts(recipient, channel)}
          words={words}
          testID="campaign-fact"
        />
      </CampaignSection>
      {/* Somebody who was left out did nothing, so nothing is asked. */}
      {recipient.status === 'SKIPPED' ? null : <CampaignStory person={person} row={row} />}
      {campaign ? (
        <CampaignSection title={t('campaignHistory.detail.about')}>
          <DetailRow
            label={t('campaignHistory.about.state')}
            value={
              <ToneChip
                label={t(campaignStateView(campaign.state).labelKey)}
                tone={campaignStateView(campaign.state).tone}
              />
            }
            testID="campaign-about-state"
          />
          <FactRows facts={campaignAboutFacts(campaign)} words={words} testID="campaign-about" />
        </CampaignSection>
      ) : (
        <TabAlert tone="info">{t('campaignHistory.detail.gone')}</TabAlert>
      )}
    </YStack>
  );
}

/** One campaign the person was part of: what it was and how far they got; opened, everything about it. */
export function CampaignRow({ person, row }: Readonly<Props>) {
  const words = useCampaignWords();
  const { t } = words;
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const title = row.title || t('campaignHistory.untitled');
  const line = campaignRowLine(row.recipient, row.channel, words);
  const outcome = campaignOutcome(row.recipient, row.channel);
  const chips = [campaignRecipientStatusView(row.recipient.status), ...(outcome ? [outcome] : [])];
  return (
    <YStack {...SURFACE} gap="$3" testID={`campaign-row-${row.id}`}>
      <XStack
        role="button"
        aria-expanded={open}
        aria-label={[title, line, ...chips.map((chip) => t(chip.labelKey))].join(', ')}
        onPress={() => setOpen((value) => !value)}
        alignItems="center"
        gap="$3"
        testID={`campaign-toggle-${row.id}`}
      >
        <ChannelMark channel={row.channel} />
        <YStack flex={1} gap="$1">
          <Text fontWeight="700">{title}</Text>
          <Text color="$muted" fontSize="$2">
            {line}
          </Text>
          <XStack gap="$2" flexWrap="wrap">
            {chips.map((chip) => (
              <ToneChip key={chip.labelKey} label={t(chip.labelKey)} tone={chip.tone} />
            ))}
          </XStack>
        </YStack>
        <MaterialIcons
          name={open ? 'expand-less' : 'expand-more'}
          size={24}
          color={theme.muted?.val}
          accessibilityElementsHidden
        />
      </XStack>
      {open ? <CampaignDetails person={person} row={row} /> : null}
    </YStack>
  );
}
