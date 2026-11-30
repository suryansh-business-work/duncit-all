import { campaignSummaryTiles, type CampaignTile } from '@duncit/utils';

import type { LeadCampaignSummary } from '@/features/campaigns/useLeadCampaigns';
import { useCampaignWords } from '@/features/campaigns/useCampaignWords';
import { StatTiles, type StatTileItem } from '@/screens/lead/tabs/parts/StatTiles';

const LOOKS: Readonly<Record<CampaignTile['id'], Pick<StatTileItem, 'icon' | 'tone'>>> = {
  campaigns: { icon: 'campaign', tone: 'accentText' },
  opened: { icon: 'drafts', tone: 'info' },
  clicked: { icon: 'ads-click', tone: 'info' },
  unsubscribed: { icon: 'unsubscribe', tone: 'warning' },
  conversions: { icon: 'task-alt', tone: 'success' },
  revenue: { icon: 'payments', tone: 'success' },
  last: { icon: 'schedule', tone: 'accentText' },
};

/** The person's campaigns in a few figures — the portal's strip over the list, two to a row. */
export function CampaignSummary({
  summary,
  currency,
}: Readonly<{ summary: LeadCampaignSummary; currency?: string }>) {
  const words = useCampaignWords(currency);
  const items = campaignSummaryTiles(summary, words).map(({ id, ...tile }) => ({
    ...LOOKS[id],
    ...tile,
    key: `campaign-${id}`,
  }));
  return <StatTiles items={items} />;
}
