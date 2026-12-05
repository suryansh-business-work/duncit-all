import { describe, expect, it } from 'vitest';
import { waPairingSchema } from './wa-pairing.types';

const t = (key: string) => key;
const schema = waPairingSchema(t as never);
const issues = (phone: string) => {
  const result = schema.safeParse({ phone });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('the phone to link with a code', () => {
  it('is a number with its country code, given back as digits', () => {
    expect(schema.parse({ phone: '+91 98111-12222' }).phone).toBe('919811112222');
    expect(issues('919811112222')).toEqual([]);
  });

  it('is never empty nor too short to be a number', () => {
    expect(issues('  ')).toEqual(['crmWaGen.accounts.phoneRequired']);
    expect(issues('12')).toEqual(['crmWaGen.accounts.phoneInvalid']);
  });
});
