import { z } from 'zod';
import { posCashChange } from '@duncit/venue-food/pos';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import type { VenueSmartT } from '../../shared/copy';
import { paiseToRupeesText, rupeesToPaise } from '../../shared/money';
import { rupeesRule } from '../../shared/moneyRules';

export type PayMethod = 'CASH' | 'UPI' | 'CARD';

/** Each method's name, on the payment step and on the receipt. */
export const PAY_METHOD_KEY: Readonly<Record<PayMethod, string>> = {
  CASH: 'venueSmartWebPos.pay.cash',
  UPI: 'venueSmartWebPos.pay.upi',
  CARD: 'venueSmartWebPos.pay.card',
};

/** The ways to take money that are switched on: cash always, UPI and card by their flags. */
export const payMethods = (isOn: (flag: VenueSmartFlagKey) => boolean): PayMethod[] => [
  'CASH',
  ...(isOn(VENUE_SMART_FLAGS.POS_UPI) ? (['UPI'] as const) : []),
  ...(isOn(VENUE_SMART_FLAGS.POS_CARD) ? (['CARD'] as const) : []),
];

/** POS_LIMITS.cardReference: the slip reference's bound. */
export const CARD_REFERENCE_MAX = 40;

/**
 * Taking money: an amount up to what the bill still needs; for cash, the cash
 * handed over (never less than the amount); for card, the slip's reference —
 * the card is charged on the venue's own machine, this only records it.
 */
export function makePaySchema(t: VenueSmartT, method: PayMethod, duePaise: number, symbol: string) {
  return z
    .object({
      amount: rupeesRule(t, { maxPaise: duePaise, symbol }),
      tendered: z.string(),
      card_reference: z.string().trim(),
    })
    .superRefine((values, ctx) => {
      if (method === 'CASH') {
        const amount = rupeesToPaise(values.amount);
        const tendered = rupeesToPaise(values.tendered);
        if (tendered === null) ctx.addIssue({ code: 'custom', path: ['tendered'], message: t('venueSmartWebPos.money.amountInvalid') });
        else if (amount !== null && tendered < amount) ctx.addIssue({ code: 'custom', path: ['tendered'], message: t('venueSmartWebPos.pay.tenderedShort') });
      }
      if (method === 'CARD') {
        if (values.card_reference === '') ctx.addIssue({ code: 'custom', path: ['card_reference'], message: t('venueSmartWebPos.pay.cardRefRequired') });
        else if (values.card_reference.length > CARD_REFERENCE_MAX) {
          ctx.addIssue({ code: 'custom', path: ['card_reference'], message: t('venueSmartWebPos.pay.cardRefTooLong', { vars: { max: CARD_REFERENCE_MAX } }) });
        }
      }
    });
}

export type PayValues = z.infer<ReturnType<typeof makePaySchema>>;

/** The form opens on this payment's amount: all that is due, or this guest's share. */
export const payDefaults = (amountPaise: number): PayValues => ({ amount: paiseToRupeesText(amountPaise), tendered: '', card_reference: '' });

/** The change to hand back, previewed with the shared POS math; null until the cash covers the amount. */
export function changePreview(amount: string, tendered: string): number | null {
  const due = rupeesToPaise(amount);
  const given = rupeesToPaise(tendered);
  if (due === null || given === null || given < due) return null;
  return posCashChange(due, given);
}
