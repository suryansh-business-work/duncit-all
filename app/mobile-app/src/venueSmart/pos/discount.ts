import { isCouponCode } from '@duncit/regex';
import { posBill } from '@duncit/venue-food/pos';
import { z } from 'zod';

import {
  FoodTaxMode,
  VenuePosDiscountKind,
  type VsPosBillFragment,
} from '@/generated/graphql/graphql';

import { reasonText, requiredRupees } from './amountRules';
import { rupeesToPaise } from './money';

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** Taken off as rupees, as a percent, or by one of the venue's coupons (its own percent). */
export type DiscountKind =
  VenuePosDiscountKind.Amount | VenuePosDiscountKind.Percent | VenuePosDiscountKind.Coupon;

export interface DiscountValues {
  kind: DiscountKind;
  value: string;
  /** The coupon's code, for COUPON only. */
  code: string;
  reason: string;
}

/** A coupon code as the venue stores it: upper case (the server looks it up that way). */
export const couponCode = (text: string) => text.trim().toUpperCase();

const percentIn = (value: string) => {
  const percent = Number(value);
  return Number.isInteger(percent) && percent >= 1 && percent <= 100;
};

/** Whole rupees, a whole percent from 1 to 100, or a coupon code (COUPON_CODE in @duncit/regex), and why. */
export function discountSchema(t: Translate) {
  const rupees = requiredRupees(t);
  return z
    .object({
      kind: z.enum([
        VenuePosDiscountKind.Amount,
        VenuePosDiscountKind.Percent,
        VenuePosDiscountKind.Coupon,
      ]),
      value: z.string(),
      code: z.string(),
      reason: reasonText(t),
    })
    .superRefine((values, ctx) => {
      const fail = (path: 'value' | 'code', message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });
      if (values.kind === VenuePosDiscountKind.Coupon) {
        const code = couponCode(values.code);
        if (code === '') fail('code', t('venueSmartPos.discount.codeRequired'));
        else if (!isCouponCode(code)) fail('code', t('venueSmartPos.discount.codeRule'));
        return;
      }
      const amount = rupees.safeParse(values.value);
      // requiredRupees answers one issue: typed nothing, or not whole rupees.
      if (!amount.success)
        fail('value', amount.error.issues.map((issue) => issue.message).join(' '));
      else if (values.kind === VenuePosDiscountKind.Percent && !percentIn(values.value))
        fail('value', t('venueSmartPos.discount.percentRule'));
    });
}

/** What the server takes as the discount's value: paise for an amount, the percent itself for a percent, none for a coupon. */
export function discountValue(values: Pick<DiscountValues, 'kind' | 'value'>): number | null {
  if (values.kind === VenuePosDiscountKind.Coupon) return null;
  if (values.kind === VenuePosDiscountKind.Percent)
    return percentIn(values.value) ? Number(values.value) : null;
  return rupeesToPaise(values.value);
}

/** The bill's total with this discount, by the shared POS math; null while the value is not valid, and for a coupon (only the server knows its percent). */
export function discountPreview(
  bill: Pick<VsPosBillFragment, 'subtotal_paise' | 'tax_mode' | 'gst_pct'>,
  values: Pick<DiscountValues, 'kind' | 'value'>,
): number | null {
  const value = discountValue(values);
  if (value === null) return null;
  const discount =
    values.kind === VenuePosDiscountKind.Percent
      ? { kind: 'PERCENT' as const, percent: value }
      : { kind: 'AMOUNT' as const, amount_paise: value };
  const tax = {
    tax_mode:
      bill.tax_mode === FoodTaxMode.Exclusive ? ('EXCLUSIVE' as const) : ('INCLUSIVE' as const),
    gst_pct: bill.gst_pct,
  };
  return posBill({ lines: [{ unit_paise: bill.subtotal_paise, qty: 1 }], discount, tax })
    .total_paise;
}
