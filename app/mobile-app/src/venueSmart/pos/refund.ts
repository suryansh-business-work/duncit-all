import { z } from 'zod';

import {
  VenuePosPaymentMethod,
  VenuePosPaymentStatus,
  VenuePosRefundMethod,
  type VsPosBillFragment,
} from '@/generated/graphql/graphql';

import { reasonText, requiredRupees } from './amountRules';
import { money, rupeesToPaise } from './money';

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;
type Bill = Pick<
  VsPosBillFragment,
  'paid_paise' | 'refunded_paise' | 'refund_requested_paise' | 'payments'
>;

export interface RefundValues {
  amount: string;
  reason: string;
  method: VenuePosRefundMethod;
}

/** What can still go back: paid, less refunded and less refunds already asked for. */
export const refundable = (bill: Bill) =>
  Math.max(0, bill.paid_paise - bill.refunded_paise - bill.refund_requested_paise);

/** Back to UPI only when a UPI payment came in; cash from the drawer always. */
export function refundMethods(bill: Bill): VenuePosRefundMethod[] {
  const upi = bill.payments.some(
    (payment) =>
      payment.method === VenuePosPaymentMethod.Upi &&
      payment.status === VenuePosPaymentStatus.Confirmed,
  );
  return upi
    ? [VenuePosRefundMethod.OriginalUpi, VenuePosRefundMethod.CashDrawer]
    : [VenuePosRefundMethod.CashDrawer];
}

/** Whole rupees up to what can go back, why, and how. */
export function refundSchema(t: Translate, maxPaise: number) {
  return z.object({
    amount: requiredRupees(t).refine(
      (value) => value === '' || (rupeesToPaise(value) ?? 0) <= maxPaise,
      {
        error: t('venueSmartPos.refund.tooMuch', { vars: { amount: money(maxPaise) } }),
      },
    ),
    reason: reasonText(t),
    method: z.enum([VenuePosRefundMethod.OriginalUpi, VenuePosRefundMethod.CashDrawer]),
  });
}
