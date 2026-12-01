import { describe, expect, it } from 'vitest';
import { makeWaPairingSchema } from '../src/schemas/wa-pairing';

/** Linking with a phone number: the key is echoed, so each assertion names the message shown. */
const schema = makeWaPairingSchema((key) => key);
const messages = (phone: string) => {
  const result = schema.safeParse({ phone });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('makeWaPairingSchema', () => {
  it.each(['+91 98111 12222', '919811112222', ' +91-98111-12222 ', '(91) 98111.12222'])('reads %s as the digits WhatsApp takes', (phone) => {
    const result = schema.safeParse({ phone });
    expect(result.success && result.data).toEqual({ phone: '919811112222' });
  });

  it('asks for a number when it is blank', () => {
    expect(messages('   ')).toContain('crmWaGen.accounts.phoneRequired');
  });

  it.each(['123', '0981111222', '+91 98111 abc', '9'.repeat(16)])('refuses %s', (phone) => {
    expect(messages(phone)).toEqual(['crmWaGen.accounts.phoneInvalid']);
  });
});
