import { DIGITS } from '@duncit/regex';
import { formatMoney } from '@duncit/utils';
import { POS_MAX_PAISE } from '@duncit/venue-food/pos';

/** Whole paise as rupees: "₹560", or "₹105.50" when there are paise. */
export function money(paise: number, symbol?: string): string {
  return formatMoney(paise / 100, { symbol, decimals: paise % 100 === 0 ? 0 : 2 });
}

/** Whole rupees already checked by a form, as paise. */
export const toPaise = (text: string) => Number(text.trim()) * 100;

/** Whole rupees typed at the counter, as paise; null when it is not a whole amount in range. */
export function rupeesToPaise(text: string): number | null {
  const value = text.trim();
  if (!DIGITS.test(value)) return null;
  const paise = toPaise(value);
  return paise <= POS_MAX_PAISE ? paise : null;
}

/** Paise as the whole rupees a field starts with (paise rounded up, never short). */
export const paiseToRupeesText = (paise: number) => String(Math.ceil(paise / 100));
