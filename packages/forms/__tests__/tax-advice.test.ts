import { describe, expect, it } from 'vitest';
import {
  INVOICE_PREFIX_MAX,
  foodGstAdvice,
  invoiceGstinAdvice,
  invoicePrefixAdvice,
  specifiedPremisesAdvice,
  ticketGstAdvice,
} from '../src/schemas/tax-advice';

describe('ticketGstAdvice', () => {
  it('warns on a registered rate that no admission is rated at', () => {
    for (const pct of [0, 5, 12, '28']) expect(ticketGstAdvice(true, pct)).toBe('finance.taxRules.ticket.unusualRate');
  });

  it('is quiet on 18, 40, an empty box, and while unregistered', () => {
    for (const pct of [18, '40', '', 'abc']) expect(ticketGstAdvice(true, pct)).toBeNull();
    expect(ticketGstAdvice(false, 12)).toBeNull();
  });
});

describe('foodGstAdvice', () => {
  it('accepts the two restaurant rates and warns on any other', () => {
    expect(foodGstAdvice(5)).toBeNull();
    expect(foodGstAdvice('18')).toBeNull();
    expect(foodGstAdvice('')).toBeNull();
    expect(foodGstAdvice(12)).toBe('finance.taxRules.food.unusualRate');
  });
});

describe('specifiedPremisesAdvice', () => {
  it('is quiet on the notified figures and on empty boxes', () => {
    expect(specifiedPremisesAdvice('7500', '18')).toEqual([]);
    expect(specifiedPremisesAdvice('', '')).toEqual([]);
  });

  it('names each figure that differs from the notification', () => {
    expect(specifiedPremisesAdvice(5000, 5)).toEqual([
      'finance.taxRules.premises.unusualThreshold',
      'finance.taxRules.premises.unusualRate',
    ]);
  });
});

describe('invoice identity advice', () => {
  it('asks for a GSTIN, refuses a malformed one and takes a lower-cased valid one', () => {
    expect(invoiceGstinAdvice('  ')).toBe('finance.taxRules.invoice.gstinMissing');
    expect(invoiceGstinAdvice('27AAAAA')).toBe('finance.taxRules.invoice.gstinInvalid');
    expect(invoiceGstinAdvice('27aaaaa0000a1z5')).toBeNull();
  });

  it('keeps the invoice number within the 16 characters of rule 46(b)', () => {
    expect(INVOICE_PREFIX_MAX).toBe(4);
    expect(invoicePrefixAdvice('DUN')).toEqual([]);
    expect(invoicePrefixAdvice('DUNC')).toEqual([]);
    expect(invoicePrefixAdvice('DUNCIT')).toEqual(['finance.taxRules.invoice.prefixLong']);
    expect(invoicePrefixAdvice('D N')).toEqual(['finance.taxRules.invoice.prefixChars']);
  });
});
