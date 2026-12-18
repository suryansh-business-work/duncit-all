import { z } from 'zod';
import type { PlanT } from '../../../copy';

/** Money a person took in; Razorpay payments arrive on their own. */
export const OFFLINE_METHODS = ['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE'] as const;
export const REFERENCE_MAX = 60;
export const NOTE_MAX = 500;

/** The server's own rules for a recorded payment: the whole bill (`totalPaise`, to the paisa) and a reference number. */
export const makePlanPaymentSchema = (t: PlanT, totalPaise: number, rupees: (paise: number) => string) =>
  z.object({
    method: z.enum(OFFLINE_METHODS),
    amount: z
      .string()
      .refine((value) => Math.round(Number(value) * 100) === totalPaise, t('venuePlans.console.amountMismatch', { vars: { amount: rupees(totalPaise) } })),
    reference: z.string().trim().min(3, t('venuePlans.console.referenceInvalid')).max(REFERENCE_MAX, t('venuePlans.console.referenceInvalid')),
    note: z.string().trim().max(NOTE_MAX, t('venuePlans.console.noteInvalid')),
  });

export type PlanPaymentValues = z.infer<ReturnType<typeof makePlanPaymentSchema>>;

export const PLAN_PAYMENT_DEFAULTS: PlanPaymentValues = { method: 'BANK_TRANSFER', amount: '', reference: '', note: '' };
