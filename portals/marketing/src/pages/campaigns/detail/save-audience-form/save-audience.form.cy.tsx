import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { saveAudienceSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const check = (name: string) => saveAudienceSchema(t).safeParse({ name });

describe('saveAudienceSchema', () => {
  it.each([
    ['', 'Use at least 3 characters'],
    ['  ab  ', 'Use at least 3 characters'],
    ['x'.repeat(121), 'Use at most 120 characters'],
  ])('refuses %j', (name, message) => {
    expect(check(name).error?.issues[0]?.message).toBe(message);
  });

  it('keeps a name without the spaces around it', () => {
    expect(check('  Diwali clickers  ').data).toEqual({ name: 'Diwali clickers' });
    expect(check('x'.repeat(120)).success).toBe(true);
  });
});
