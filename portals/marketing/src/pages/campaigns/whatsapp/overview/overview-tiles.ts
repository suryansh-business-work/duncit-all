import { EM_DASH } from '@duncit/table';
import type { Kpi } from '../../../analytics-shared/AnalyticsLayout';
import type { T } from '../../labels';
import type { CampaignState, CampaignStats } from '../../queries';
import type { CampaignNumbers } from '../../rates';
import type { Money } from '../cost/useMoney';
import type { WhatsappCampaignContent, WhatsappWallet } from '../queries';
import { categoryLabel } from '../whatsapp-copy';

interface Args {
  t: T;
  numbers: CampaignNumbers;
  money: Money;
  state: CampaignState;
  stats: CampaignStats;
  whatsapp: Pick<WhatsappCampaignContent, 'msg_rate' | 'template_category' | 'wallet_before' | 'billed_cost' | 'billed_messages'>;
  /** The wallet now; null when it was not asked, or could not be read. */
  wallet: WhatsappWallet | null;
}

/** Still going out, or still to: what the wallet holds and the number may do matters to it. */
export const UNFINISHED: ReadonlySet<CampaignState> = new Set<CampaignState>(['SCHEDULED', 'SENDING', 'PAUSED']);

/** What each of so many came to; nothing for nobody. */
const each = (money: Money, cost: number, count: number): string => (count > 0 && cost > 0 ? money.amount(cost / count) : EM_DASH);

const tile = (key: string, label: string, value: string, hint: string): Kpi => ({ key, label, value, hint });

/** What AiSensy took for it and what one message came to, or both as the saved rate has them until AiSensy has said. */
function paid({ t, numbers, money, stats, whatsapp: { msg_rate, billed_cost, billed_messages } }: Args): { spent: string; hint: string; rate: string } {
  if (billed_cost === null) {
    return {
      spent: money.amount(stats.cost),
      hint: t('marketing.campaigns.whatsapp.overview.estimatedHint', { count: stats.sent, vars: { n: numbers.count(stats.sent) } }),
      rate: msg_rate > 0 ? money.price(msg_rate) : EM_DASH,
    };
  }
  return {
    spent: money.amount(billed_cost),
    hint: t('marketing.campaigns.whatsapp.overview.billedHint', { count: billed_messages, vars: { n: numbers.count(billed_messages) } }),
    rate: billed_messages > 0 ? money.price(billed_cost / billed_messages) : EM_DASH,
  };
}

/** What it has cost. */
function spentTiles(args: Args): Kpi[] {
  const { t, money, stats, whatsapp: { template_category, wallet_before } } = args;
  const { spent, hint, rate } = paid(args);
  return [
    tile('spent', t('marketing.campaigns.whatsapp.overview.spent'), spent, hint),
    tile('rate', t('marketing.campaigns.whatsapp.cost.perMessage'), rate, categoryLabel(t, template_category)),
    tile('per-click', t('marketing.campaigns.whatsapp.overview.perClick'), each(money, stats.cost, stats.clicked), t('marketing.campaigns.whatsapp.overview.perClickHint')),
    tile('per-conversion', t('marketing.campaigns.whatsapp.overview.perConversion'), each(money, stats.cost, stats.conversions), t('marketing.campaigns.whatsapp.overview.perConversionHint')),
    wallet_before === null
      ? tile('wallet-before', t('marketing.campaigns.whatsapp.overview.walletBefore'), EM_DASH, t('marketing.campaigns.whatsapp.overview.walletBeforeNone'))
      : tile('wallet-before', t('marketing.campaigns.whatsapp.overview.walletBefore'), money.amount(wallet_before), t('marketing.campaigns.whatsapp.overview.walletBeforeHint')),
  ];
}

/** What it still has to come out of, while it is not over. */
function aheadTiles({ t, numbers, money, stats, whatsapp: { msg_rate }, wallet }: Args): Kpi[] {
  const tiles: Kpi[] = [];
  if (stats.pending > 0 && msg_rate > 0) {
    const left = t('marketing.campaigns.whatsapp.overview.toComeHint', { count: stats.pending, vars: { n: numbers.count(stats.pending) } });
    tiles.push(tile('to-come', t('marketing.campaigns.whatsapp.overview.toCome'), money.amount(stats.pending * msg_rate), left));
  }
  if (wallet) tiles.push(tile('wallet-now', t('marketing.campaigns.whatsapp.overview.walletNow'), money.amount(wallet.balance), t('marketing.campaigns.whatsapp.overview.walletNowHint')));
  if (wallet?.daily_limit) {
    const tier = t('marketing.campaigns.whatsapp.overview.perDayHint', { vars: { tier: wallet.tier } });
    tiles.push(tile('daily-limit', t('marketing.campaigns.whatsapp.wallet.perDay'), numbers.count(wallet.daily_limit), tier));
  }
  return tiles;
}

/** What a WhatsApp campaign has cost, and what it is still held to. Only what is known of it. */
export const costTiles = (args: Args): Kpi[] => [...spentTiles(args), ...(UNFINISHED.has(args.state) ? aheadTiles(args) : [])];
