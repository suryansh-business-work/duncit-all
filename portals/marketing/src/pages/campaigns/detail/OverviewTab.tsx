import { Suspense } from 'react';
import { Box, Stack } from '@mui/material';
import { DistributionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid, type Kpi } from '../../analytics-shared/AnalyticsLayout';
import HeatmapCard from '../charts/HeatmapCard';
import TimelineCard from '../charts/TimelineCard';
import { isAppChannel, isSocialChannel, type CampaignChannel } from '../channels';
import type { T } from '../labels';
import type { CampaignDetail, CampaignLabelCount, CampaignStats } from '../queries';
import { useCampaignNumbers, type CampaignNumbers } from '../rates';
import { screensOf } from '../registry';
import CampaignFunnel from './CampaignFunnel';

const buckets = (rows: readonly CampaignLabelCount[]) => rows.map(({ label, count }) => ({ key: label, count }));

/** The links named on the overview; the Links tab has them all. */
const TOP_LINKS = 5;

const WHERE_GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', xl: 'repeat(3, 1fr)' } } as const;

const tile = (key: string, label: string, value: string, hint: string): Kpi => ({ key, label, value, hint });

const revenueTile = (t: T, numbers: CampaignNumbers, stats: CampaignStats): Kpi =>
  tile('revenue', t('marketing.campaigns.column.revenue'), numbers.money(stats.revenue, stats.currency), t('marketing.campaigns.detail.revenueHint'));

/** The figures of posts the funnel does not hold. What the network says of them is the network's panel above, which also says what it does not give. */
const postTiles = (t: T, numbers: CampaignNumbers, stats: CampaignStats): Kpi[] => [
  tile('sent', t('marketing.campaigns.post.out'), numbers.count(stats.sent), t('marketing.campaigns.post.outHint')),
  tile('clicks', t('marketing.campaigns.post.linkClicks'), numbers.count(stats.clicks), t('marketing.campaigns.post.linkClicksHint')),
  tile('failed', t('marketing.campaigns.column.failed'), numbers.count(stats.failed), t('marketing.campaigns.post.failedHint')),
  revenueTile(t, numbers, stats),
];

/** The figures of a message the funnel does not hold. */
function messageTiles(t: T, numbers: CampaignNumbers, stats: CampaignStats): Kpi[] {
  return [
    tile('opens', t('marketing.campaigns.detail.opens'), numbers.count(stats.opens), t('marketing.campaigns.detail.opensHint')),
    tile('clicks', t('marketing.campaigns.detail.clicks'), numbers.count(stats.clicks), t('marketing.campaigns.detail.clicksHint')),
    tile('replied', t('marketing.campaigns.which.replied'), numbers.count(stats.replied), t('marketing.campaigns.detail.repliedHint')),
    tile('unsubscribed', t('marketing.campaigns.column.unsubscribed'), numbers.count(stats.unsubscribed), t('marketing.campaigns.detail.unsubscribedHint')),
    tile('skipped', t('marketing.campaigns.column.skipped'), numbers.count(stats.skipped), t('marketing.campaigns.detail.skippedHint')),
    tile('failed', t('marketing.campaigns.column.failed'), numbers.count(stats.failed), t('marketing.campaigns.detail.failedHint')),
    tile('machine', t('marketing.campaigns.detail.machine'), numbers.count(stats.machine_opens), t('marketing.campaigns.detail.machineHint')),
    revenueTile(t, numbers, stats),
    tile('cost', t('marketing.campaigns.column.cost'), numbers.money(stats.cost, stats.currency), t('marketing.campaigns.detail.costHint')),
  ];
}

/** The figures of an app campaign the funnel does not hold. Nobody writes back to one or asks for no more of them, and it costs nothing. */
const appTiles = (t: T, numbers: CampaignNumbers, stats: CampaignStats): Kpi[] => [
  tile('opens', t('marketing.campaigns.detail.opens'), numbers.count(stats.opens), t('marketing.campaigns.detail.opensHint')),
  tile('clicks', t('marketing.campaigns.detail.clicks'), numbers.count(stats.clicks), t('marketing.campaigns.detail.clicksHint')),
  tile('skipped', t('marketing.campaigns.column.skipped'), numbers.count(stats.skipped), t('marketing.campaigns.detail.skippedHint')),
  tile('failed', t('marketing.campaigns.column.failed'), numbers.count(stats.failed), t('marketing.campaigns.detail.failedHint')),
  revenueTile(t, numbers, stats),
];

function tilesOf(channel: CampaignChannel) {
  if (isSocialChannel(channel)) return postTiles;
  return isAppChannel(channel) ? appTiles : messageTiles;
}

/** What a campaign came to: how far it got, when, where and on what. */
export default function OverviewTab({ detail }: Readonly<{ detail: CampaignDetail }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { campaign, timeline, timeline_unit, where, heatmap, links } = detail;
  const { Overview } = screensOf(campaign.channel);
  const posts = isSocialChannel(campaign.channel);
  const tiles = tilesOf(campaign.channel);
  const empty = t('marketing.campaigns.chart.nothingYet');
  const topLinks = [...links].sort((a, b) => b.clicks - a.clicks).slice(0, TOP_LINKS);

  return (
    <Stack spacing={2}>
      {Overview && (
        <Suspense fallback={null}>
          <Overview campaignId={campaign.id} detail={detail} />
        </Suspense>
      )}
      <CardGrid>
        <CampaignFunnel campaign={campaign} />
        <TimelineCard points={timeline} unit={timeline_unit} posts={posts} />
      </CardGrid>
      <KpiGrid tiles={tiles(t, numbers, campaign.stats)} />
      <HeatmapCard cells={heatmap} />
      <Box sx={WHERE_GRID}>
        <DistributionCard title={t('marketing.campaigns.detail.devices')} buckets={buckets(where.devices)} emptyText={empty} />
        <DistributionCard title={t('marketing.campaigns.detail.systems')} buckets={buckets(where.systems)} emptyText={empty} />
        <DistributionCard title={t('marketing.campaigns.detail.browsers')} buckets={buckets(where.browsers)} emptyText={empty} />
        <DistributionCard title={t('marketing.campaigns.detail.cities')} buckets={buckets(where.cities)} emptyText={empty} />
        <DistributionCard title={t('marketing.campaigns.detail.countries')} buckets={buckets(where.countries)} emptyText={empty} />
        <DistributionCard title={t('marketing.campaigns.detail.platforms')} buckets={buckets(where.platforms)} emptyText={empty} />
        <DistributionCard title={t('marketing.campaigns.detail.topLinks')} buckets={topLinks.map(({ url, clicks }) => ({ key: url, count: clicks }))} emptyText={t('marketing.campaigns.links.empty')} />
      </Box>
    </Stack>
  );
}
