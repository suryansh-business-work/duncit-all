import { z } from 'zod';
import { COUPON_CODE } from '@duncit/regex';
import { posDiscountPaise } from '@duncit/venue-food/pos';
import type { VenuePosDiscountKind } from '@duncit/gql-types';
import type { VenueSmartT } from '../../shared/copy';
import { rupeesToPaise, showPaise } from '../../shared/money';
import { reasonRule } from '../../shared/pin';

export const DISCOUNT_KINDS: readonly VenuePosDiscountKind[] = ['AMOUNT', 'PERCENT', 'COUPON'];

/** A percent typed as text ("10", "12.5"), in hundredths of a percent; null when it is not one. */
const percentHundredths = (raw: string): number | null => {
  const hundredths = rupeesToPaise(raw);
  return hundredths !== null && hundredths >= 1 && hundredths <= 10_000 ? hundredths : null;
};

/** A discount: an amount up to the subtotal, a percent up to 100, or a venue coupon — always with a reason. */
export function makeDiscountSchema(t: VenueSmartT, subtotalPaise: number, symbol: string) {
  return z
    .object({
      kind: z.enum(['AMOUNT', 'PERCENT', 'COUPON']),
      value: z.string(),
      coupon_code: z.string().trim().toUpperCase(),
      reason: reasonRule(t),
    })
    .superRefine((values, ctx) => {
      if (values.kind === 'AMOUNT') {
        const paise = rupeesToPaise(values.value);
        if (paise === null || paise === 0) ctx.addIssue({ code: 'custom', path: ['value'], message: t('venueSmartWebPos.money.amountInvalid') });
        else if (paise > subtotalPaise) ctx.addIssue({ code: 'custom', path: ['value'], message: t('venueSmartWebPos.money.amountTooHigh', { vars: { max: showPaise(subtotalPaise, symbol) } }) });
      }
      if (values.kind === 'PERCENT' && percentHundredths(values.value) === null) {
        ctx.addIssue({ code: 'custom', path: ['value'], message: t('venueSmartWebPos.discount.percentInvalid') });
      }
      if (values.kind === 'COUPON' && !COUPON_CODE.test(values.coupon_code)) {
        ctx.addIssue({ code: 'custom', path: ['coupon_code'], message: t('venueSmartWebPos.discount.couponInvalid') });
      }
    });
}

export type DiscountValues = z.input<ReturnType<typeof makeDiscountSchema>>;

export const DISCOUNT_DEFAULTS: DiscountValues = { kind: 'AMOUNT', value: '', coupon_code: '', reason: '' };

/** The input the server takes: paise for an amount, a percent for a percent, the code for a coupon. */
export function toDiscountInput(values: DiscountValues) {
  const reason = values.reason.trim();
  if (values.kind === 'COUPON') return { kind: values.kind, coupon_code: values.coupon_code.trim().toUpperCase(), reason };
  if (values.kind === 'PERCENT') return { kind: values.kind, value: (percentHundredths(values.value) ?? 0) / 100, reason };
  return { kind: values.kind, value: rupeesToPaise(values.value) ?? 0, reason };
}

/** What the discount would take off, previewed with the shared POS math; null for a coupon (the server prices it) or a value not yet valid. */
export function discountPreview(values: Pick<DiscountValues, 'kind' | 'value'>, subtotalPaise: number): number | null {
  if (values.kind === 'AMOUNT') {
    const paise = rupeesToPaise(values.value);
    return paise === null ? null : posDiscountPaise(subtotalPaise, { kind: 'AMOUNT', amount_paise: paise });
  }
  if (values.kind === 'PERCENT') {
    const hundredths = percentHundredths(values.value);
    return hundredths === null ? null : posDiscountPaise(subtotalPaise, { kind: 'PERCENT', percent: hundredths / 100 });
  }
  return null;
}
