import { DIGITS } from '@duncit/regex';
import { POS_MAX_PAISE } from '@duncit/venue-food/pos';
import { formatFoodMoney } from '@duncit/utils';

/**
 * Rupees as typed ("250", "250.5", "250.50") in whole paise, without ever
 * going through a float; null for anything else (letters, a minus, three
 * decimals, more than the POS allows).
 */
export function rupeesToPaise(raw: string): number | null {
  const [whole = '', fraction = '', ...rest] = raw.trim().split('.');
  const hasPoint = raw.includes('.');
  if (rest.length > 0 || !DIGITS.test(whole)) return null;
  if (hasPoint && (!DIGITS.test(fraction) || fraction.length > 2)) return null;
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(paise) && paise <= POS_MAX_PAISE ? paise : null;
}

/** Paise as the counter shows money: whole rupees stay whole, anything else shows its paise. */
export const showPaise = (paise: number, symbol: string): string => formatFoodMoney(paise / 100, symbol);

/** Paise as the text a rupee box starts with ("250.5" for 25050). */
export const paiseToRupeesText = (paise: number): string => String(paise / 100);
