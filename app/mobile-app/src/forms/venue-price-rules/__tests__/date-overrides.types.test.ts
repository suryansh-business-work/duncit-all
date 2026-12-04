import { PriceRuleMode, PriceRuleType, VenuePricingModel } from '@/generated/graphql/graphql';
import type { SavedPricing, SavedRule } from '@/forms/venue-pricing';
import {
  RULE_LABEL_MAX,
  blankOverride,
  makeDateOverridesSchema,
  overrideInput,
  toDateOverridesValues,
  type DateOverrideRuleValues,
} from '@/forms/venue-price-rules/date-overrides.types';
import { fallbackT } from '@/i18n/fallback';

const schema = makeDateOverridesSchema(fallbackT);
const row = (over: Partial<DateOverrideRuleValues> = {}): DateOverrideRuleValues => ({
  ...blankOverride(),
  dates: ['2031-02-14'],
  value: '20',
  ...over,
});
const issuesOf = (rows: DateOverrideRuleValues[]) => {
  const parsed = schema.safeParse({ overrides: rows });
  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
};

const savedRule = (over: Partial<SavedRule>): SavedRule => ({
  type: PriceRuleType.DateOverride,
  label: 'Valentine',
  days: [],
  dates: ['2031-02-14'],
  from: null,
  to: null,
  mode: PriceRuleMode.Percent,
  value: 25,
  ...over,
});
const pricingWith = (price_rules: SavedRule[]): SavedPricing => ({
  model: VenuePricingModel.PerPax,
  configured: true,
  base_rate: 300,
  min_pax: 1,
  max_pax: 0,
  min_hours: 1,
  max_hours: 0,
  booking_increment_minutes: 60,
  slots: [],
  operating_hours: [],
  price_rules,
  deposit: 0,
  cleaning_fee: 0,
  pet_fee: 0,
  gst_enabled: false,
  blocked_dates: [],
});

describe('blankOverride', () => {
  it('starts a new override as an unnamed percent change with no dates', () => {
    expect(blankOverride()).toEqual({ label: '', dates: [], mode: 'PERCENT', value: '' });
  });
});

describe('makeDateOverridesSchema', () => {
  it('accepts a named override with a date and a percent in range, and no overrides at all', () => {
    expect(issuesOf([row({ label: 'Valentine' })])).toEqual([]);
    expect(issuesOf([])).toEqual([]);
  });

  it('asks for at least one date', () => {
    expect(issuesOf([row({ dates: [] })])).toEqual([
      { path: 'overrides.0.dates', message: 'Pick at least one date' },
    ]);
  });

  it('caps the name at the rule label limit', () => {
    expect(issuesOf([row({ label: 'x'.repeat(RULE_LABEL_MAX) })])).toEqual([]);
    expect(issuesOf([row({ label: 'x'.repeat(RULE_LABEL_MAX + 1) })])).toEqual([
      { path: 'overrides.0.label', message: 'At most 80 characters' },
    ]);
  });

  it("re-uses the date-price rule's check on the change, on the right row", () => {
    expect(issuesOf([row(), row({ value: '1001' })])).toEqual([
      { path: 'overrides.1.value', message: 'Percent must be between -100 and 1000' },
    ]);
    expect(issuesOf([row({ value: 'abc' })])).toEqual([
      { path: 'overrides.0.value', message: 'Enter a value' },
    ]);
    // An amount is not held to the percent range; a negative one is a discount.
    expect(issuesOf([row({ mode: 'FLAT', value: '-5000' })])).toEqual([]);
  });

  it('reports every problem of a row together', () => {
    expect(issuesOf([row({ dates: [], value: '' })]).map((issue) => issue.path)).toEqual([
      'overrides.0.dates',
      'overrides.0.value',
    ]);
  });
});

describe('toDateOverridesValues', () => {
  it('keeps only the date overrides, as form rows', () => {
    const values = toDateOverridesValues(
      pricingWith([
        savedRule({ type: PriceRuleType.WeekdaySurcharge, days: [6], dates: [] }),
        savedRule({}),
        savedRule({ label: null, dates: null, mode: PriceRuleMode.Flat, value: -500 }),
      ]),
    );
    expect(values).toEqual({
      overrides: [
        { label: 'Valentine', dates: ['2031-02-14'], mode: 'PERCENT', value: '25' },
        { label: '', dates: [], mode: 'FLAT', value: '-500' },
      ],
    });
  });

  it('copies the dates, so editing the form never edits the saved pricing', () => {
    const saved = pricingWith([savedRule({})]);
    const values = toDateOverridesValues(saved);
    expect(values.overrides).toHaveLength(1);
    values.overrides.forEach((override) => override.dates.push('2031-02-15'));
    expect(saved.price_rules.map((rule) => rule.dates)).toEqual([['2031-02-14']]);
  });
});

describe('overrideInput', () => {
  it('sends a trimmed name, the dates in order, the mode and the change as a number', () => {
    expect(
      overrideInput({
        label: '  Diwali ',
        dates: ['2031-11-03', '2031-11-01'],
        mode: 'FLAT',
        value: '750',
      }),
    ).toEqual({
      type: PriceRuleType.DateOverride,
      label: 'Diwali',
      days: [],
      dates: ['2031-11-01', '2031-11-03'],
      from: null,
      to: null,
      mode: PriceRuleMode.Flat,
      value: 750,
    });
  });

  it('leaves the form row untouched', () => {
    const form = row({ dates: ['2031-11-03', '2031-11-01'] });
    overrideInput(form);
    expect(form.dates).toEqual(['2031-11-03', '2031-11-01']);
  });
});
