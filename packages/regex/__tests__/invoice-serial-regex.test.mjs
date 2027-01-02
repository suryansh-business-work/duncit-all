import { describe, expect, it } from 'vitest';
import { INVOICE_SERIAL_CHARS } from '../regex.mjs';

describe('INVOICE_SERIAL_CHARS', () => {
  it('takes letters, numerals, hyphens, slashes and an empty prefix', () => {
    for (const value of ['DUN', 'dn-1', 'A/B', '2026', '']) expect(INVOICE_SERIAL_CHARS.test(value)).toBe(true);
  });

  it('refuses spaces and other symbols', () => {
    for (const value of ['DU N', 'DUN#', 'DUN_1', 'DUN.']) expect(INVOICE_SERIAL_CHARS.test(value)).toBe(false);
  });
});
