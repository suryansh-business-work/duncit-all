import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { addressOf, NAME_MAX, testValuesFor, testWhatsappSchema, toContact, type TestWhatsappValues } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const valid: TestWhatsappValues = { name: 'Ravi', extension: '+91', number: '98765 00001' };

/** What the form says, by the field it says it under. */
const problems = (over: Partial<TestWhatsappValues>): Record<string, string> => {
  const result = testWhatsappSchema(t).safeParse({ ...valid, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

const INVALID = { number: 'WhatsApp cannot write to this number. Check it and its country code.' };

describe('testWhatsappSchema', () => {
  it.each([
    ['+91', '98765 00001'],
    ['91', '9876500001'],
    // Dialled as at home, and pasted whole.
    ['+91', '09876500001'],
    ['+91', '+91 98765 00001'],
    ['1', '4155552671'],
    ['+971', '50 123 4567'],
  ])('lets %s %s through', (extension, number) => {
    expect(problems({ extension, number })).toEqual({});
  });

  it.each([
    ['+91', '1234567890'],
    ['+91', '98765'],
    ['+91', '98765000012'],
    ['+91', '0000'],
    ['+91', 'call me'],
    ['1', '123'],
    ['1234', '556789012345'],
  ])('refuses %s %s, which WhatsApp cannot write to', (extension, number) => {
    expect(problems({ extension, number })).toEqual(INVALID);
  });

  it.each(['', 'IN', '+12345'])('refuses %j as a country code, and says nothing of the number for it', (extension) => {
    expect(problems({ extension, number: '123' })).toEqual({ extension: 'Type a country code, such as 91' });
  });

  it('needs a name and a number, and says both at once', () => {
    expect(problems({ name: ' ', number: ' ' })).toEqual({ name: 'Type a name', number: 'Type a WhatsApp number' });
    expect(problems({ name: 'x'.repeat(NAME_MAX) })).toEqual({});
    expect(problems({ name: 'x'.repeat(NAME_MAX + 1) })).toEqual({ name: 'Use at most 120 characters' });
  });
});

describe('a number as WhatsApp is given it', () => {
  it('is digits alone with the country code first, however it was typed', () => {
    expect(addressOf({ extension: '+91', number: '98765 00001' })).toBe('919876500001');
    expect(addressOf({ extension: '91', number: '098765-00001' })).toBe('919876500001');
    expect(addressOf({ extension: '+91', number: '+919876500001' })).toBe('919876500001');
    // Ten digits that happen to start like the code are the number itself.
    expect(addressOf({ extension: '+91', number: '9123456789' })).toBe('919123456789');
  });

  it('is sent in its two parts, cleaned of everything else', () => {
    expect(toContact({ name: ' Ravi Kumar ', extension: '+91', number: ' 98765 00001 ' })).toEqual({ name: 'Ravi Kumar', extension: '91', number: '9876500001' });
  });
});

describe('who a test opens on', () => {
  it('is whoever is asking, as far as their account says', () => {
    expect(testValuesFor({ full_name: 'Asha Rao', phone_extension: '+971', phone_number: '501234567' })).toEqual({ name: 'Asha Rao', extension: '+971', number: '501234567' });
    expect(testValuesFor({ full_name: 'Asha Rao', phone_extension: '', phone_number: null })).toEqual({ name: 'Asha Rao', extension: '+91', number: '' });
    expect(testValuesFor(null)).toEqual({ name: '', extension: '+91', number: '' });
  });
});
