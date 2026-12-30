import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { addressLookupSchema, cleanAddress, toAskedAddress } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const problem = (channel: 'EMAIL' | 'WHATSAPP', address: string) => addressLookupSchema(t).safeParse({ channel, address }).error?.issues[0]?.message ?? '';

describe('looking somebody up', () => {
  it('files an email in lower case and a number as its digits', () => {
    expect(toAskedAddress({ channel: 'EMAIL', address: ' Asha@X.com ' })).toEqual({ channel: 'EMAIL', address: 'asha@x.com' });
    expect(cleanAddress('WHATSAPP', '+91 (98765) 000-01')).toBe('919876500001');
  });

  it('takes an address of the chosen channel', () => {
    expect(problem('EMAIL', 'asha@x.com')).toBe('');
    expect(problem('WHATSAPP', '+91 98765 00001')).toBe('');
  });

  it.each(['', 'asha', '919876500001'])('refuses %j as an email', (address) => {
    expect(problem('EMAIL', address)).toBe('Enter an email address');
  });

  it.each(['', '123', 'asha@x.com', '0123456789'])('refuses %j as a WhatsApp number', (address) => {
    expect(problem('WHATSAPP', address)).toBe('Enter the number with its country code');
  });
});
