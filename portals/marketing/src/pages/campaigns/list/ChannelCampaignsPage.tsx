import { Suspense, useMemo } from 'react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { Loader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignChannel } from '../channels';
import { channelSummary, channelTitle } from '../labels';
import { screensOf } from '../registry';
import CampaignListPage from './CampaignListPage';

type Tab = 'campaigns' | 'earlier';

/** One channel's campaigns and, beside them, whatever this console sent on it before there were campaigns. */
export default function ChannelCampaignsPage({ channel }: Readonly<{ channel: CampaignChannel }>) {
  const { t } = useTranslation();
  const { Earlier, Notice } = screensOf(channel);
  const channels = useMemo(() => [channel], [channel]);
  const tabs = useTabParam<Tab>({
    items: [
      { value: 'campaigns', label: t('shell.nav.campaigns') },
      { value: 'earlier', label: t('marketing.campaigns.earlier') },
    ],
    fallback: 'campaigns',
  });
  const notice = Notice && (
    <Suspense fallback={null}>
      <Notice channel={channel} />
    </Suspense>
  );
  const list = <CampaignListPage channels={channels} title={channelTitle(t, channel)} subtitle={channelSummary(t, channel)} notice={notice} />;

  if (!Earlier) return list;
  return (
    <Stack spacing={2}>
      <DuncitTabs {...tabs} idPrefix="channel" />
      <Box {...tabPanelProps('channel', tabs.value)}>
        {tabs.value === 'earlier' ? (
          <Suspense fallback={<Loader />}>
            <Earlier />
          </Suspense>
        ) : (
          list
        )}
      </Box>
    </Stack>
  );
}
