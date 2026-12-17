import { z } from 'zod';
import type { VenueSmartT } from './copy';
import { rupeesToPaise, showPaise } from './money';

interface MoneyRuleOptions {
  /** The most it may be, in paise (what the bill still needs, what may be refunded). */
  maxPaise?: number;
  /** A drawer count may be ₹0; a payment may not. */
  allowZero?: boolean;
  /** Left empty means "not given" (the opening cash). */
  optional?: boolean;
  /** How the most is written in the message. */
  symbol?: string;
}

/**
 * Rupees typed into a box, checked the way the counter needs them: a real
 * amount with at most two decimals (whole paise, never a float), above zero
 * unless zero is allowed, and not more than `maxPaise`.
 */
export function rupeesRule(t: VenueSmartT, { maxPaise, allowZero = false, optional = false, symbol = '₹' }: MoneyRuleOptions = {}) {
  return z.string().superRefine((raw, ctx) => {
    if (optional && raw.trim() === '') return;
    const paise = rupeesToPaise(raw);
    if (paise === null) {
      ctx.addIssue({ code: 'custom', message: t('venueSmartWebPos.money.amountInvalid') });
    } else if (!allowZero && paise === 0) {
      ctx.addIssue({ code: 'custom', message: t('venueSmartWebPos.money.amountZero') });
    } else if (maxPaise !== undefined && paise > maxPaise) {
      ctx.addIssue({ code: 'custom', message: t('venueSmartWebPos.money.amountTooHigh', { vars: { max: showPaise(maxPaise, symbol) } }) });
    }
  });
}

/** A value the rule above accepted, in paise. */
export const paiseOf = (raw: string): number => rupeesToPaise(raw) ?? 0;
