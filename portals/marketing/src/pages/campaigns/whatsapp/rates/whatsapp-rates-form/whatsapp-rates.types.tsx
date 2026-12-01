import { z } from 'zod';
import type { T } from '../../../labels';
import type { WhatsappRates, WhatsappRatesInput } from '../../queries';

/** The numbers of a price list, in the order it is quoted, with the limits the server holds them to. */
export const RATE_LIMITS = {
  marketing_per_msg: [0, 10_000],
  utility_per_msg: [0, 10_000],
  authentication_per_msg: [0, 10_000],
  service_per_msg: [0, 10_000],
  platform_fee_per_msg: [0, 10_000],
  tax_percent: [0, 100],
  marketing_weekly_cap: [0, 50],
} as const satisfies Partial<Record<keyof WhatsappRates, readonly [number, number]>>;

export type RateNumber = keyof typeof RATE_LIMITS;
export const RATE_NUMBERS = Object.keys(RATE_LIMITS) as RateNumber[];

/** Money may have decimals; messages are counted whole. */
const WHOLE: ReadonlySet<RateNumber> = new Set<RateNumber>(['marketing_weekly_cap']);

export const SYMBOL_MAX = 4;

/** Numbers as they are typed, so a half-typed "0." is not read as nothing. */
export type WhatsappRatesValues = Record<RateNumber, string> & { currency_symbol: string };

function numberField(t: T, name: RateNumber) {
  const [min, max] = RATE_LIMITS[name];
  const fits = (value: string): boolean => {
    const number = Number(value);
    return value !== '' && (WHOLE.has(name) ? Number.isInteger(number) : Number.isFinite(number)) && number >= min && number <= max;
  };
  return z
    .string()
    .trim()
    .refine(fits, t('marketing.campaigns.settings.numberBetween', { vars: { min: min.toLocaleString(), max: max.toLocaleString() } }));
}

export const whatsappRatesSchema = (t: T) =>
  z.object({
    marketing_per_msg: numberField(t, 'marketing_per_msg'),
    utility_per_msg: numberField(t, 'utility_per_msg'),
    authentication_per_msg: numberField(t, 'authentication_per_msg'),
    service_per_msg: numberField(t, 'service_per_msg'),
    platform_fee_per_msg: numberField(t, 'platform_fee_per_msg'),
    tax_percent: numberField(t, 'tax_percent'),
    marketing_weekly_cap: numberField(t, 'marketing_weekly_cap'),
    currency_symbol: z
      .string()
      .trim()
      .min(1, t('marketing.campaigns.whatsapp.rates.symbolProblem', { vars: { max: SYMBOL_MAX } }))
      .max(SYMBOL_MAX, t('marketing.campaigns.whatsapp.rates.symbolProblem', { vars: { max: SYMBOL_MAX } })),
  });

export function toRatesValues(rates: WhatsappRates): WhatsappRatesValues {
  const numbers = Object.fromEntries(RATE_NUMBERS.map((name) => [name, String(rates[name])])) as Record<RateNumber, string>;
  return { ...numbers, currency_symbol: rates.currency_symbol };
}

/** What was changed of the saved rates, as the API takes it; a rate left as it was is not typed by anybody. */
export function toRatesInput(values: WhatsappRatesValues, saved: WhatsappRates): WhatsappRatesInput {
  const numbers = RATE_NUMBERS.filter((name) => Number(values[name]) !== saved[name]).map((name) => [name, Number(values[name])]);
  const symbol = values.currency_symbol.trim();
  return { ...(Object.fromEntries(numbers) as WhatsappRatesInput), ...(symbol === saved.currency_symbol ? {} : { currency_symbol: symbol }) };
}
