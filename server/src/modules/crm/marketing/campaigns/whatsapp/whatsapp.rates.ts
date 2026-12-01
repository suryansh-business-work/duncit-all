import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { getWaPricing, WaPricingModel, type IWaPricing } from '../../waPricing.model';
import type { RateCategory } from '@modules/platform/aisensy/aisensy.insights';
import { WHATSAPP_LIMITS } from '../campaign.limits';
import { observedRates } from './whatsapp.wallet';

/** What WhatsApp messages cost, typed by hand or read from AiSensy's own bills. */

const money = z.number().min(0).max(WHATSAPP_LIMITS.rateMax);

const schema = z
  .object({
    marketing_per_msg: money,
    utility_per_msg: money,
    authentication_per_msg: money,
    service_per_msg: money,
    platform_fee_per_msg: money,
    tax_percent: z.number().min(0).max(WHATSAPP_LIMITS.taxMax),
    currency_symbol: z.string().trim().min(1).max(WHATSAPP_LIMITS.currencyMax),
    marketing_weekly_cap: z.number().int().min(0).max(WHATSAPP_LIMITS.weeklyCapMax),
  })
  .partial()
  .strict();

/** Made anew each time: an upsert writes its timestamps onto the object it is given. */
const key = () => ({ singleton_key: 'whatsapp' });

export const toRates = (doc: IWaPricing) => ({
  marketing_per_msg: doc.marketing_per_msg ?? 0,
  utility_per_msg: doc.utility_per_msg ?? 0,
  authentication_per_msg: doc.authentication_per_msg ?? 0,
  service_per_msg: doc.service_per_msg ?? 0,
  platform_fee_per_msg: doc.platform_fee_per_msg ?? 0,
  tax_percent: doc.tax_percent ?? 0,
  currency_symbol: doc.currency_symbol ?? '₹',
  marketing_weekly_cap: doc.marketing_weekly_cap ?? 0,
  source: doc.rates_source ?? 'MANUAL',
  updated_at: doc.rates_updated_at?.toISOString() ?? null,
});

export const whatsappRates = async () => toRates(await getWaPricing());

const save = async (set: Record<string, unknown>) => {
  await WaPricingModel.updateOne(key(), { $set: set, $setOnInsert: key() }, { upsert: true });
  return whatsappRates();
};

/** What is paid for a message: changing one of these by hand is what makes the rates typed. */
const PER_MESSAGE = ['marketing_per_msg', 'utility_per_msg', 'authentication_per_msg', 'service_per_msg', 'platform_fee_per_msg'] as const;

export async function updateRates(input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    const field = path.join('.');
    throw new GraphQLError(`${field || 'Rates'}: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field } });
  }
  const now = await whatsappRates();
  const typed = PER_MESSAGE.some((field) => parsed.data[field] !== undefined && parsed.data[field] !== now[field]);
  return save({ ...parsed.data, ...(typed ? { rates_source: 'MANUAL', rates_updated_at: new Date() } : {}) });
}

const FIELD: Readonly<Record<RateCategory, keyof z.infer<typeof schema>>> = {
  MARKETING: 'marketing_per_msg',
  UTILITY: 'utility_per_msg',
  AUTHENTICATION: 'authentication_per_msg',
  SERVICE: 'service_per_msg',
};

const { bills } = WHATSAPP_LIMITS;

/** How far back AiSensy's bills are read. */
export const daysOf = (days: number | null | undefined): number => Math.min(bills.max, Math.max(bills.min, Math.trunc(days ?? bills.usual)));

/** Set the rates to what was really billed. What a fee adds is already in the bill, so it is not added twice. */
export async function applyObserved(days: number | null | undefined) {
  const rates = await observedRates(daysOf(days));
  if (rates.length === 0) {
    throw new GraphQLError('AiSensy has no bills for that time to read the rates from', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const set = Object.fromEntries(rates.map((rate) => [FIELD[rate.category], rate.per_message]));
  return save({ ...set, platform_fee_per_msg: 0, rates_source: 'AISENSY', rates_updated_at: new Date() });
}
