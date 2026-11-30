import { Suspense, useMemo, type ReactNode } from 'react';
import { Box } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { Loader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { isSocialChannel } from '../channels';
import type { CampaignDetail } from '../queries';
import { screensOf } from '../registry';
import AudienceTab from './AudienceTab';
import LinksTab from './LinksTab';
import OverviewTab from './OverviewTab';
import RecipientsTab from './recipients/RecipientsTab';

type Tab = 'overview' | 'recipients' | 'links' | 'content' | 'audience';

/** What a tab shows. */
function Panel({ tab, detail }: Readonly<{ tab: Tab; detail: CampaignDetail }>): ReactNode {
  const { campaign, links } = detail;
  const { Content } = screensOf(campaign.channel);
  switch (tab) {
    case 'recipients':
      return <RecipientsTab campaign={campaign} />;
    case 'links':
      return <LinksTab links={links} />;
    case 'content':
      return (
        Content && (
          <Suspense fallback={<Loader />}>
            <Content campaignId={campaign.id} detail={detail} />
          </Suspense>
        )
      );
    case 'audience':
      return <AudienceTab detail={detail} />;
    default:
      return <OverviewTab detail={detail} />;
  }
}

/** Everything about one campaign, a tab at a time. A post has followers, not a list of people. */
export default function CampaignTabs({ detail }: Readonly<{ detail: CampaignDetail }>) {
  const { t } = useTranslation();
  const { channel } = detail.campaign;
  const items = useMemo(() => {
    const people = !isSocialChannel(channel);
    const all: { value: Tab; label: string; shown: boolean }[] = [
      { value: 'overview', label: t('marketing.campaigns.tab.overview'), shown: true },
      { value: 'recipients', label: t('marketing.campaigns.tab.recipients'), shown: people },
      { value: 'links', label: t('marketing.campaigns.tab.links'), shown: true },
      { value: 'content', label: t('marketing.campaigns.tab.content'), shown: Boolean(screensOf(channel).Content) },
      { value: 'audience', label: t('marketing.common.audience'), shown: people },
    ];
    return all.filter((tab) => tab.shown).map(({ value, label }) => ({ value, label }));
  }, [channel, t]);
  const tabs = useTabParam<Tab>({ items, fallback: 'overview' });

  return (
    <>
      <DuncitTabs {...tabs} idPrefix="campaign" variant="scrollable" scrollButtons="auto" />
      <Box {...tabPanelProps('campaign', tabs.value)} sx={{ pt: 2 }}>
        <Panel tab={tabs.value} detail={detail} />
      </Box>
    </>
  );
}
