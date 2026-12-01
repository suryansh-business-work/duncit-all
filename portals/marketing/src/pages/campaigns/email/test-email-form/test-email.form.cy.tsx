import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { addressesIn, addressesProblem, MAX_TEST_ADDRESSES, testEmailSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const problem = (to: string) => testEmailSchema(t).safeParse({ to }).error?.issues[0]?.message ?? null;

const many = (count: number) => Array.from({ length: count }, (_, index) => `qa${index}@duncit.com`);

describe('the addresses of a test', () => {
  it('are one to a line, or with commas and spaces between them', () => {
    expect(addressesIn('a@x.com\nb@x.com, c@x.com   d@x.com\n\n')).toEqual(['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com']);
    expect(addressesIn('  ')).toEqual([]);
  });

  it('may be as many as the server sends to, and no more', () => {
    expect(addressesProblem(t, many(MAX_TEST_ADDRESSES))).toBeNull();
    expect(addressesProblem(t, many(MAX_TEST_ADDRESSES + 1))).toBe('Use at most 10 addresses');
  });

  it('may be none where nobody has to be named', () => {
    expect(addressesProblem(t, [])).toBeNull();
  });
});

describe('testEmailSchema', () => {
  it('needs at least one address', () => {
    expect(problem('')).toBe('Type an address to send the test to');
    expect(problem(' , ')).toBe('Type an address to send the test to');
  });

  it('names the one that is not an address', () => {
    expect(problem('qa@duncit.com, nobody')).toBe('nobody is not a valid email address');
  });

  it('lets real ones through', () => {
    expect(problem('qa@duncit.com')).toBeNull();
    expect(problem(many(MAX_TEST_ADDRESSES).join('\n'))).toBeNull();
    expect(problem(many(MAX_TEST_ADDRESSES + 1).join('\n'))).toBe('Use at most 10 addresses');
  });
});
