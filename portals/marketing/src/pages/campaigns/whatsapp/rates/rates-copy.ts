import type { T } from '../../labels';
import type { WhatsappRates } from '../queries';
import type { RateNumber } from './whatsapp-rates-form/whatsapp-rates.types';

// Every key is written out: the translation gate greps for the literal.

interface FieldCopy {
  label: string;
  hint: string;
}

/** What each number of the price list is, and what it does. */
export const rateCopy = (t: T, name: RateNumber): FieldCopy =>
  ({
    marketing_per_msg: { label: t('marketing.campaigns.whatsapp.rates.marketing'), hint: t('marketing.campaigns.whatsapp.rates.marketingHint') },
    utility_per_msg: { label: t('marketing.campaigns.whatsapp.rates.utility'), hint: t('marketing.campaigns.whatsapp.rates.utilityHint') },
    authentication_per_msg: { label: t('marketing.campaigns.whatsapp.rates.authentication'), hint: t('marketing.campaigns.whatsapp.rates.authenticationHint') },
    service_per_msg: { label: t('marketing.campaigns.whatsapp.rates.service'), hint: t('marketing.campaigns.whatsapp.rates.serviceHint') },
    platform_fee_per_msg: { label: t('marketing.campaigns.whatsapp.rates.fee'), hint: t('marketing.campaigns.whatsapp.rates.feeHint') },
    tax_percent: { label: t('marketing.campaigns.whatsapp.rates.tax'), hint: t('marketing.campaigns.whatsapp.rates.taxHint') },
    marketing_weekly_cap: { label: t('marketing.whatsappCampaigns.weeklyCap'), hint: t('marketing.whatsappCampaigns.weeklyCapHint') },
  })[name];

/** How far back AiSensy's bills can be read from here. */
export const WINDOWS = [7, 30, 90] as const;
export type Days = (typeof WINDOWS)[number];

export const windowLabel = (t: T, days: Days): string =>
  ({
    7: t('marketing.whatsappCampaigns.last7Days'),
    30: t('marketing.whatsappCampaigns.last30Days'),
    90: t('marketing.whatsappCampaigns.last90Days'),
  })[days];

/** A price with what is charged on top of it. What is free stays free. */
export const withFee = (price: number, fee: number): number => (price > 0 ? price + fee : 0);

const SAVED: Readonly<Record<string, 'marketing_per_msg' | 'utility_per_msg' | 'authentication_per_msg' | 'service_per_msg'>> = {
  MARKETING: 'marketing_per_msg',
  UTILITY: 'utility_per_msg',
  AUTHENTICATION: 'authentication_per_msg',
  SERVICE: 'service_per_msg',
};

/** What one kind of message costs by the saved rates, fee and all; null for a kind they do not have. */
export function savedPrice(category: string, rates: WhatsappRates): number | null {
  const field = SAVED[category];
  return field ? withFee(rates[field], rates.platform_fee_per_msg) : null;
}
