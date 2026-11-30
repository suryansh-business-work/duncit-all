import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { WhatsappRates } from '../../queries';
import { RATE_LIMITS, RATE_NUMBERS, toRatesInput, toRatesValues, whatsappRatesSchema, type RateNumber, type WhatsappRatesValues } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const rates: WhatsappRates = {
  marketing_per_msg: 1.09,
  utility_per_msg: 0.145,
  authentication_per_msg: 0,
  service_per_msg: 0,
  platform_fee_per_msg: 0.1,
  tax_percent: 18,
  currency_symbol: '₹',
  marketing_weekly_cap: 2,
  source: 'MANUAL',
  updated_at: null,
};
const values = toRatesValues(rates);

const problems = (over: Partial<WhatsappRatesValues>): Record<string, string> => {
  const result = whatsappRatesSchema(t).safeParse({ ...values, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

describe('whatsappRatesSchema', () => {
  it('lets the saved rates through, and any within the limits of the server', () => {
    expect(problems({})).toEqual({});
    for (const name of RATE_NUMBERS) {
      const [min, max] = RATE_LIMITS[name];
      expect(problems({ [name]: String(min) })).toEqual({});
      expect(problems({ [name]: String(max) })).toEqual({});
    }
  });

  it.each<[RateNumber, string, string]>([
    ['marketing_per_msg', '', 'Enter a number from 0 to 10,000'],
    ['marketing_per_msg', '-1', 'Enter a number from 0 to 10,000'],
    ['utility_per_msg', '10000.5', 'Enter a number from 0 to 10,000'],
    ['platform_fee_per_msg', 'free', 'Enter a number from 0 to 10,000'],
    ['tax_percent', '100.1', 'Enter a number from 0 to 100'],
    ['marketing_weekly_cap', '1.5', 'Enter a number from 0 to 50'],
    ['marketing_weekly_cap', '51', 'Enter a number from 0 to 50'],
  ])('%s cannot be %j', (name, value, message) => {
    expect(problems({ [name]: value })).toEqual({ [name]: message });
  });

  it('needs a symbol of one to four characters', () => {
    expect(problems({ currency_symbol: ' ' })).toEqual({ currency_symbol: 'Use 1 to 4 characters' });
    expect(problems({ currency_symbol: 'rupee' })).toEqual({ currency_symbol: 'Use 1 to 4 characters' });
    expect(problems({ currency_symbol: 'Rs.' })).toEqual({});
  });
});

describe('what is sent to the server', () => {
  it('is what was changed, and nothing that was not', () => {
    expect(toRatesInput(values, rates)).toEqual({});
    expect(toRatesInput({ ...values, marketing_per_msg: '1.2', marketing_weekly_cap: '3' }, rates)).toEqual({ marketing_per_msg: 1.2, marketing_weekly_cap: 3 });
    expect(toRatesInput({ ...values, currency_symbol: ' Rs. ' }, rates)).toEqual({ currency_symbol: 'Rs.' });
  });

  it('is not a change when the same number is written another way', () => {
    expect(toRatesInput({ ...values, marketing_per_msg: '1.0900', currency_symbol: ' ₹ ' }, rates)).toEqual({});
  });
});
