import type { Kpi } from '../../analytics-shared/AnalyticsLayout';
import type { T } from '../labels';
import { changeOf, rateOf, type CampaignNumbers } from '../rates';
import type { CampaignFigures, CampaignHeadline } from './queries';

/** How a figure moved against the same length of time just before. */
function changeText(t: T, numbers: CampaignNumbers, now: number | null, before: number | null): string {
  const change = changeOf(now ?? 0, before ?? 0);
  if (change === null) return t('marketing.campaigns.kpi.noBefore');
  if (change === 0) return t('marketing.campaigns.kpi.same');
  const vars = { change: numbers.percent(Math.abs(change)) };
  return change > 0 ? t('marketing.campaigns.kpi.up', { vars }) : t('marketing.campaigns.kpi.down', { vars });
}

/** One tile of a headline: a figure as it is now, and how it moved. */
const tileOf =
  (t: T, numbers: CampaignNumbers, { totals, previous }: CampaignHeadline) =>
  (key: keyof CampaignFigures, label: string, show: (value: number) => string): Kpi => ({
    key,
    label,
    value: show(totals[key]),
    hint: changeText(t, numbers, totals[key], previous[key]),
  });

const moneyIn = (numbers: CampaignNumbers, currency: string) => (value: number) => numbers.money(value, currency);

/** The headline of messages: what went out, what people did with it, and what it brought in. */
export function messageTiles(t: T, numbers: CampaignNumbers, headline: CampaignHeadline, withCost: boolean): Kpi[] {
  const tile = tileOf(t, numbers, headline);
  const money = moneyIn(numbers, headline.currency);
  return [
    tile('campaigns', t('shell.nav.campaigns'), numbers.count),
    tile('sent', t('marketing.common.sent'), numbers.count),
    tile('delivery_rate', t('marketing.campaigns.column.delivered'), numbers.percent),
    tile('open_rate', t('marketing.campaigns.column.opened'), numbers.percent),
    tile('click_rate', t('marketing.common.clicked'), numbers.percent),
    tile('unsubscribed', t('marketing.campaigns.column.unsubscribed'), numbers.count),
    tile('failed', t('marketing.campaigns.column.failed'), numbers.count),
    tile('conversions', t('marketing.campaigns.column.conversions'), numbers.count),
    tile('revenue', t('marketing.campaigns.column.revenue'), money),
    ...(withCost ? [tile('cost', t('marketing.campaigns.column.cost'), money)] : []),
  ];
}

/** Whoever a post reached and who followed one of its links, as a share. */
const postClickRate = ({ clicked, opened }: CampaignFigures): number | null => rateOf(clicked, opened);

/** The headline of posts. Nobody is sent one, so its rates are of whoever it reached. */
export function postTiles(t: T, numbers: CampaignNumbers, headline: CampaignHeadline): Kpi[] {
  const { totals, previous, currency } = headline;
  const tile = tileOf(t, numbers, headline);
  const rate = postClickRate(totals);
  return [
    tile('campaigns', t('shell.nav.campaigns'), numbers.count),
    tile('sent', t('marketing.campaigns.post.out'), numbers.count),
    tile('opened', t('marketing.campaigns.post.reached'), numbers.count),
    tile('clicked', t('marketing.campaigns.post.linkClicks'), numbers.count),
    { key: 'click_rate', label: t('marketing.common.clicked'), value: numbers.percent(rate), hint: changeText(t, numbers, rate, postClickRate(previous)) },
    tile('replied', t('marketing.campaigns.post.comments'), numbers.count),
    tile('failed', t('marketing.campaigns.column.failed'), numbers.count),
    tile('conversions', t('marketing.campaigns.column.conversions'), numbers.count),
    tile('revenue', t('marketing.campaigns.column.revenue'), moneyIn(numbers, currency)),
  ];
}
