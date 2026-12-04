import { z } from 'zod';

import { PriceRuleMode, PriceRuleType, type PriceRuleInput } from '@/generated/graphql/graphql';
import { MODE_ENUM, RULE_MODES, type RuleModeName, type SavedPricing } from '@/forms/venue-pricing';
import { makeDateOverrideSchema } from '@/forms/venue-pricing/venue-pricing.types';
import type { Translate } from '@/i18n/fallback';

/**
 * Price Rules' date overrides — the Partner app's DATE_OVERRIDE rules: one or
 * more dates whose price changes by a percent or an amount, replacing every
 * other rule on those dates. The rest of the page (weekday surcharges, date
 * ranges) is the Venue Pricing form's own rules list.
 */
export interface DateOverrideRuleValues {
  label: string;
  dates: string[];
  mode: RuleModeName;
  value: string;
}

export interface DateOverridesValues {
  overrides: DateOverrideRuleValues[];
}

/** A rule's name is at most this long — the same cap as every other rule's. */
export const RULE_LABEL_MAX = 80;

export const blankOverride = (): DateOverrideRuleValues => ({
  label: '',
  dates: [],
  mode: 'PERCENT',
  value: '',
});

/** Each override names a date, and its change is a number in range (the date-price rule). */
export function makeDateOverridesSchema(t: Translate) {
  const change = makeDateOverrideSchema(t);
  return z
    .object({
      overrides: z.array(
        z.object({
          label: z.string().max(RULE_LABEL_MAX, t('venuePricing.validation.labelTooLong')),
          dates: z.array(z.string()),
          mode: z.enum(RULE_MODES),
          value: z.string(),
        }),
      ),
    })
    .superRefine((values, ctx) => {
      values.overrides.forEach((row, index) => {
        if (row.dates.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['overrides', index, 'dates'],
            message: t('venuePricing.validation.pickDate'),
          });
        }
        const parsed = change.safeParse({ mode: row.mode, value: row.value });
        if (parsed.success) return;
        for (const issue of parsed.error.issues) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['overrides', index, ...issue.path],
            message: issue.message,
          });
        }
      });
    });
}

/** The saved DATE_OVERRIDE rules as form rows. */
export function toDateOverridesValues(saved: SavedPricing): DateOverridesValues {
  return {
    overrides: saved.price_rules
      .filter((rule) => rule.type === PriceRuleType.DateOverride)
      .map((rule) => ({
        label: rule.label ?? '',
        dates: [...(rule.dates ?? [])],
        mode: rule.mode === PriceRuleMode.Flat ? 'FLAT' : 'PERCENT',
        value: String(rule.value),
      })),
  };
}

/** One validated row as the input the server stores. */
export const overrideInput = (row: DateOverrideRuleValues): PriceRuleInput => ({
  type: PriceRuleType.DateOverride,
  label: row.label.trim(),
  days: [],
  dates: [...row.dates].sort((a, b) => a.localeCompare(b)),
  from: null,
  to: null,
  mode: MODE_ENUM[row.mode],
  value: Number(row.value),
});
