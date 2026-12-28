import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { aisensyWallet, campaignUsage, type AisensyWallet, type RateCategory } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured, listCampaigns } from '@modules/platform/aisensy/aisensy.project';
import { dailyLimitView, isOverDailyLimit, type DailyLimitView } from '@modules/platform/whatsapp/messagingLimit';
import { WaCampaignModel } from '../../waCampaign.model';
import { getWaPricing, ratePerMessage, toTemplateCategory } from '../../waPricing.model';
import { campaignSettings } from '../campaignSettings.service';
import { DAY_MS } from '../campaign.types';
import { reportedLimit, type LimitSource } from './whatsapp.limit';

/**
 * What WhatsApp costs: what is left in the AiSensy wallet, what a campaign is
 * about to cost, and what each kind of message was really billed at. AiSensy has
 * no price list to read, so the latest rates are its own bills: what it took,
 * over what it sent.
 */

/** The wallet and number as AiSensy has them, with the limit of whoever knows it best. */
interface WalletReading extends Omit<AisensyWallet, 'template_limit'>, DailyLimitView {
  /** Who named the tier. */
  tier_source: LimitSource;
}

export interface WalletView extends WalletReading {
  configured: boolean;
  /** At or below the amount Campaign Settings warns at. */
  low: boolean;
  low_at: number;
  checked_at: string;
  /** Why it could not be read; '' when it could. */
  error: string;
}

const EMPTY: WalletReading = {
  balance: 0,
  currency: 'INR',
  tier: '',
  ...dailyLimitView(''),
  tier_source: '',
  quality: '',
  status: '',
  plan: '',
  plan_renews_on: '',
  active_users: 0,
  active_users_quota: 0,
  number: '',
  name: '',
};

/** Asked on every keystroke of a campaign's form, so read at most once a minute. */
const KEEP_MS = 60_000;
let kept: { at: number; wallet: WalletReading } | null = null;

export const forgetWallet = (): void => {
  kept = null;
};

async function readWallet(fresh: boolean): Promise<WalletReading> {
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.wallet;
  const { template_limit, ...read } = await aisensyWallet();
  // Its count of people says more than its name for the tier, which is not always one Meta uses.
  const { raw, source } = await reportedLimit(template_limit || read.tier);
  const wallet = { ...read, tier: raw, tier_source: source, ...dailyLimitView(raw) };
  kept = { at: Date.now(), wallet };
  return wallet;
}

/** The wallet as it is now. Unreadable is an answer too: the send does not need it, only the check does. */
export async function walletView(fresh = false): Promise<WalletView> {
  const { whatsapp_low_wallet } = await campaignSettings();
  const base = { low_at: whatsapp_low_wallet, checked_at: new Date().toISOString() };
  if (!(await isProjectApiConfigured())) return { ...EMPTY, ...base, configured: false, low: false, error: 'NOT_CONFIGURED' };
  try {
    const wallet = await readWallet(fresh);
    return { ...wallet, ...base, configured: true, low: whatsapp_low_wallet > 0 && wallet.balance <= whatsapp_low_wallet, error: '' };
  } catch (error) {
    logs.server.warn('campaigns', 'wallet', { error });
    return { ...EMPTY, ...base, configured: true, low: false, error: error instanceof Error ? error.message : 'Could not read the wallet' };
  }
}

const money = (value: number): number => Math.round(value * 100) / 100;

export interface Estimate {
  category: string;
  messages: number;
  rate: number;
  subtotal: number;
  tax_percent: number;
  tax: number;
  total: number;
  currency: string;
  wallet: WalletView;
  /** Null when the wallet could not be read. */
  enough: boolean | null;
  balance_after: number | null;
  over_daily_limit: boolean;
}

/** What sending this many messages of one kind comes to, against the wallet. */
export async function estimateCost(messages: number, category: string, fresh = false): Promise<Estimate> {
  const [pricing, wallet] = await Promise.all([getWaPricing(), walletView(fresh)]);
  const rate = ratePerMessage(pricing, category);
  const subtotal = money(rate * messages);
  const tax_percent = pricing.tax_percent ?? 0;
  const tax = money((subtotal * tax_percent) / 100);
  const total = money(subtotal + tax);
  const readable = wallet.configured && !wallet.error;
  return {
    category,
    messages,
    rate,
    subtotal,
    tax_percent,
    tax,
    total,
    currency: pricing.currency_symbol ?? '₹',
    wallet,
    enough: readable ? wallet.balance >= total : null,
    balance_after: readable ? money(wallet.balance - total) : null,
    over_daily_limit: isOverDailyLimit(wallet.tier, messages),
  };
}

export interface ObservedRate {
  category: RateCategory;
  messages: number;
  spent: number;
  per_message: number;
}

/** How many of the campaigns sent lately the rates are read from. */
const SAMPLE = 25;

interface SentCampaign {
  wa_campaign_name: string;
}

interface BilledCampaign {
  id: string;
  category: RateCategory | '';
}

/** AiSensy campaigns used in the window: the id its bills are kept under, and the kind of message it sends. */
async function billedCampaigns(since: Date): Promise<BilledCampaign[]> {
  const [used, known] = await Promise.all([
    WaCampaignModel.find({ sent_at: { $gte: since } }).sort({ sent_at: -1 }).limit(SAMPLE * 2).select('wa_campaign_name').lean<SentCampaign[]>(),
    listCampaigns(),
  ]);
  const names = new Set(used.map((doc) => doc.wa_campaign_name));
  const billed = known.flatMap(({ id, name, template }) => (id ? [{ id, name, category: toTemplateCategory(template?.category) ?? ('' as const) }] : []));
  const ours = billed.filter(({ name }) => names.has(name));
  // Nothing sent from here yet: any of the project's own campaigns says what a message costs.
  return (ours.length > 0 ? ours : billed).slice(0, SAMPLE);
}

/** What each kind of message was really billed at lately, read from AiSensy. A kind nothing was sent of is not in it. */
export async function observedRates(days: number, now = new Date()): Promise<ObservedRate[]> {
  const since = new Date(now.getTime() - days * DAY_MS);
  const totals = new Map<RateCategory, { messages: number; credit: number }>();
  await inSequence(await billedCampaigns(since), async ({ id, category }) => {
    try {
      for (const usage of await campaignUsage(id, since, now, category)) {
        // Billed, but for what kind of message nobody can say: it is no rate of any.
        if (!usage.category) continue;
        const known = totals.get(usage.category) ?? { messages: 0, credit: 0 };
        totals.set(usage.category, { messages: known.messages + usage.messages, credit: known.credit + usage.credit });
      }
    } catch (error) {
      logs.server.warn('campaigns', 'observedRates', { error, aisensy_campaign_id: id });
    }
  });
  return [...totals]
    .filter(([, total]) => total.credit > 0)
    .map(([category, total]) => ({
      category,
      messages: total.messages,
      spent: money(total.credit),
      per_message: Math.round((total.credit / total.messages) * 10_000) / 10_000,
    }));
}
