import { GSTIN, INVOICE_SERIAL_CHARS } from '@duncit/regex';

/**
 * Warnings for a tax setting that is accepted but risky under the rule it
 * relates to. They never block a save: the server's bounds do that. Each one is
 * a translation key, so the screen words it in the reader's language.
 */

/** CGST Rules rule 46(b): a tax invoice number is at most this long. */
export const INVOICE_NUMBER_MAX = 16;
/** What Duncit adds to the prefix: `/2627/000001` (finance `nextInvoiceNumber`). */
const INVOICE_NUMBER_TAIL = 12;
export const INVOICE_PREFIX_MAX = INVOICE_NUMBER_MAX - INVOICE_NUMBER_TAIL;

/** Notification 11/2017-CT(R) rates on tickets: 18%, and 40% for IPL-type sporting events. */
const TICKET_RATES: ReadonlySet<number> = new Set([18, 40]);
/** Restaurant service: 5% without input tax credit, 18% at specified premises. */
const RESTAURANT_RATES: ReadonlySet<number> = new Set([5, 18]);
const SPECIFIED_PREMISES_RATE = 18;
/** Notification 05/2025-CT(R): accommodation above this a unit a day makes specified premises. */
export const SPECIFIED_PREMISES_TARIFF = 7500;

/** A number box that is empty or half typed has nothing to warn about yet. */
const typed = (value: number | string): number | null => {
  const text = String(value).trim();
  const number = Number(text);
  return text === '' || Number.isNaN(number) ? null : number;
};

export function ticketGstAdvice(registered: boolean, pct: number | string): string | null {
  const rate = typed(pct);
  return registered && rate !== null && !TICKET_RATES.has(rate) ? 'finance.taxRules.ticket.unusualRate' : null;
}

export function foodGstAdvice(pct: number | string): string | null {
  const rate = typed(pct);
  return rate !== null && !RESTAURANT_RATES.has(rate) ? 'finance.taxRules.food.unusualRate' : null;
}

export function specifiedPremisesAdvice(threshold: number | string, rate: number | string): string[] {
  const advice: string[] = [];
  const tariff = typed(threshold);
  const pct = typed(rate);
  if (tariff !== null && tariff !== SPECIFIED_PREMISES_TARIFF) advice.push('finance.taxRules.premises.unusualThreshold');
  if (pct !== null && pct !== SPECIFIED_PREMISES_RATE) advice.push('finance.taxRules.premises.unusualRate');
  return advice;
}

/** The GSTIN printed on every tax invoice (CGST Act s.31, CGST Rules rule 46). */
export function invoiceGstinAdvice(gstin: string): string | null {
  const value = gstin.trim().toUpperCase();
  if (value === '') return 'finance.taxRules.invoice.gstinMissing';
  return GSTIN.test(value) ? null : 'finance.taxRules.invoice.gstinInvalid';
}

export function invoicePrefixAdvice(prefix: string): string[] {
  const advice: string[] = [];
  if (prefix.length > INVOICE_PREFIX_MAX) advice.push('finance.taxRules.invoice.prefixLong');
  if (!INVOICE_SERIAL_CHARS.test(prefix)) advice.push('finance.taxRules.invoice.prefixChars');
  return advice;
}
