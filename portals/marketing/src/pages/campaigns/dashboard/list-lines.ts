import { isSocialChannel } from '../channels';
import type { T } from '../labels';
import { audienceText } from '../list/campaign-columns';
import type { CampaignRow } from '../queries';
import { clickRate, openRate, type CampaignNumbers } from '../rates';

/** The line under a campaign's name in each of the dashboard's lists. */
export function campaignLines(t: T, numbers: CampaignNumbers, formatDateTime: (value: string) => string) {
  const results = (campaign: CampaignRow): string => {
    const { channel, stats } = campaign;
    const conversions = numbers.count(stats.conversions);
    return isSocialChannel(channel)
      ? t('marketing.campaigns.post.results', { vars: { reached: numbers.count(stats.opened), clicked: numbers.count(stats.clicked), conversions } })
      : t('marketing.campaigns.dashboard.results', { vars: { opened: numbers.percent(openRate(campaign)), clicked: numbers.percent(clickRate(campaign)), conversions } });
  };
  const progress = ({ channel, stats }: CampaignRow): string =>
    isSocialChannel(channel)
      ? t('marketing.campaigns.post.progress', { count: stats.sent, vars: { n: numbers.count(stats.sent) } })
      : t('marketing.campaigns.dashboard.progress', { vars: { sent: numbers.count(stats.sent), reachable: numbers.count(stats.reachable) } });
  return {
    results,
    progress,
    due: ({ audience, scheduled_at }: CampaignRow): string => `${scheduled_at ? formatDateTime(scheduled_at) : ''} · ${audienceText(t, audience).main}`,
    trouble: (campaign: CampaignRow): string => campaign.error ?? progress(campaign),
  };
}
