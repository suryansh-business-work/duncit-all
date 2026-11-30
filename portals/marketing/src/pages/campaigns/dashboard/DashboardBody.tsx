import { useId } from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid, type Kpi } from '../../analytics-shared/AnalyticsLayout';
import HeatmapCard from '../charts/HeatmapCard';
import TimelineCard from '../charts/TimelineCard';
import { useCampaignNumbers } from '../rates';
import CampaignListCard from './CampaignListCard';
import ChannelBreakdown from './ChannelBreakdown';
import { messageTiles, postTiles } from './figure-tiles';
import { joined, postsToShow } from './halves';
import { campaignLines } from './list-lines';
import type { CampaignDashboardHalves } from './queries';

/** One half's headline. */
function Headline({ title, tiles }: Readonly<{ title: string; tiles: readonly Kpi[] }>) {
  const id = useId();
  return (
    <Stack component="section" spacing={1} aria-labelledby={id}>
      <Typography id={id} variant="h6" component="h2">
        {title}
      </Typography>
      <KpiGrid tiles={tiles} />
    </Stack>
  );
}

/** The dashboard's figures, charts and lists. Messages and posts are counted apart: a post is seen, not sent to anybody. */
export default function DashboardBody({ messages, posts }: Readonly<CampaignDashboardHalves>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { attention, running, upcoming, top, drafts } = joined({ messages, posts });
  const lines = campaignLines(t, numbers, formatDateTime);
  const published = postsToShow({ messages, posts });

  return (
    <Stack spacing={2}>
      {attention.length > 0 && <Alert severity="warning">{t('marketing.campaigns.dashboard.needsYou', { count: attention.length })}</Alert>}
      {drafts > 0 && <Alert severity="info">{t('marketing.campaigns.dashboard.drafts', { count: drafts })}</Alert>}
      {messages && <Headline title={t('marketing.campaigns.dashboard.messages')} tiles={messageTiles(t, numbers, messages, true)} />}
      {published && <Headline title={t('marketing.campaigns.dashboard.posts')} tiles={postTiles(t, numbers, published)} />}
      <CardGrid>
        <CampaignListCard title={t('marketing.campaigns.dashboard.attention')} empty={t('marketing.campaigns.dashboard.attentionNone')} campaigns={attention} line={lines.trouble} testId="dashboard-attention" />
        <CampaignListCard title={t('marketing.campaigns.dashboard.running')} empty={t('marketing.campaigns.dashboard.runningNone')} campaigns={running} line={lines.progress} testId="dashboard-running" />
        <CampaignListCard title={t('marketing.campaigns.dashboard.upcoming')} empty={t('marketing.campaigns.dashboard.upcomingNone')} campaigns={upcoming} line={lines.due} testId="dashboard-upcoming" />
        <CampaignListCard title={t('marketing.campaigns.dashboard.top')} empty={t('marketing.campaigns.dashboard.topNone')} campaigns={top} line={lines.results} testId="dashboard-top" />
      </CardGrid>
      {messages && <ChannelBreakdown rows={messages.by_channel} currency={messages.currency} />}
      {published && <ChannelBreakdown posts rows={published.by_channel} currency={published.currency} />}
      {messages && (
        <CardGrid>
          <TimelineCard points={messages.timeline} unit="DAY" />
          <HeatmapCard cells={messages.heatmap} />
        </CardGrid>
      )}
    </Stack>
  );
}
