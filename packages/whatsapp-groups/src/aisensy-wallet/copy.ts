import type { StatusChipColor } from '@duncit/ui';
import type { T } from './i18n';
import type { AisensyWallet, SavedRates } from './queries';

// Every key is written out: the translation gate greps for the literal.

/** What WhatsApp bills a message as. One AiSensy could not name says so: an empty cell would read as free. */
export const categoryLabel = (t: T, category: string): string =>
  new Map([
    ['MARKETING', t('marketing.campaigns.whatsapp.category.marketing')],
    ['UTILITY', t('marketing.campaigns.whatsapp.category.utility')],
    ['AUTHENTICATION', t('marketing.campaigns.whatsapp.category.authentication')],
    ['SERVICE', t('marketing.campaigns.whatsapp.category.service')],
    ['', t('marketing.campaigns.whatsapp.category.unknown')],
  ]).get(category.toUpperCase()) ?? category;

/** How WhatsApp rates the number, in words. */
export const qualityLabel = (t: T, quality: string): string =>
  new Map([
    ['GREEN', t('marketing.campaigns.whatsapp.quality.green')],
    ['YELLOW', t('marketing.campaigns.whatsapp.quality.yellow')],
    ['RED', t('marketing.campaigns.whatsapp.quality.red')],
    ['UNKNOWN', t('marketing.campaigns.whatsapp.quality.unknown')],
  ]).get(quality.toUpperCase()) ?? quality;

const QUALITY_COLORS: ReadonlyMap<string, StatusChipColor> = new Map([
  ['GREEN', 'success'],
  ['YELLOW', 'warning'],
  ['RED', 'error'],
]);

export const qualityColor = (quality: string): StatusChipColor => QUALITY_COLORS.get(quality.toUpperCase()) ?? 'default';

/** How many people may be written to in 24 hours: a count only when the limit is known to be one. */
export function dailyLimitLabel(t: T, count: (value: number) => string, { daily_limit, daily_limit_state }: Pick<AisensyWallet, 'daily_limit' | 'daily_limit_state'>): string {
  if (typeof daily_limit === 'number') return count(daily_limit);
  return (
    new Map([
      ['UNLIMITED', t('marketing.campaigns.whatsapp.wallet.unlimited')],
      ['NOT_SET', t('marketing.campaigns.whatsapp.wallet.limitNotSet')],
    ]).get(daily_limit_state) ?? t('marketing.campaigns.whatsapp.wallet.limitUnknown')
  );
}

/** Whether there is a balance to show: the keys are in the Tech portal and AiSensy answered. */
export const isReadable = ({ configured, error }: Pick<AisensyWallet, 'configured' | 'error'>): boolean => configured && error === '';

/** How far back AiSensy's bills can be read from here. */
export const WINDOWS = [7, 30, 90] as const;
export type Days = (typeof WINDOWS)[number];

export const windowLabel = (t: T, days: Days): string =>
  ({
    7: t('marketing.whatsappCampaigns.last7Days'),
    30: t('marketing.whatsappCampaigns.last30Days'),
    90: t('marketing.whatsappCampaigns.last90Days'),
  })[days];

const SAVED: Readonly<Record<string, 'marketing_per_msg' | 'utility_per_msg' | 'authentication_per_msg' | 'service_per_msg'>> = {
  MARKETING: 'marketing_per_msg',
  UTILITY: 'utility_per_msg',
  AUTHENTICATION: 'authentication_per_msg',
  SERVICE: 'service_per_msg',
};

/** What one kind of message costs by the saved rates, fee and all (what is free stays free); null for a kind they do not have. */
export function savedPrice(category: string, rates: SavedRates): number | null {
  const field = SAVED[category];
  if (!field) return null;
  const price = rates[field];
  return price > 0 ? price + rates.platform_fee_per_msg : 0;
}

/** How much the bill moved against what is saved, 0 to 1 and signed; null when nothing is saved to hold it against. */
export const changeOf = (now: number, before: number): number | null => (before > 0 ? (now - before) / before : null);
