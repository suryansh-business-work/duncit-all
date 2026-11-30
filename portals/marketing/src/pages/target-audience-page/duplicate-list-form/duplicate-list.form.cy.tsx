import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { duplicateListSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const schema = duplicateListSchema(t);

const messages = (name: unknown) => {
  const result = schema.safeParse({ name });
  return result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');
};

describe('duplicateListSchema', () => {
  it('keeps the name, without the spaces around it', () => {
    expect(schema.parse({ name: '  Pune, 30 Nov ' })).toEqual({ name: 'Pune, 30 Nov' });
  });

  it('needs a name', () => {
    expect(messages('')).toBe('Give the copy a name');
    expect(messages('   ')).toBe('Give the copy a name');
  });

  it('takes exactly 120 characters and no more', () => {
    expect(messages('x'.repeat(120))).toBe('');
    expect(messages('x'.repeat(121))).toBe('Keep the name under 120 characters');
  });
});
