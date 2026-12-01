import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_SEARCH, searchSchema } from './search.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;

describe('internet search form', () => {
  it('may be left empty: that is a general search', () => {
    expect(searchSchema(translator()).parse(BLANK_SEARCH)).toEqual({ brief: '' });
  });

  it('trims what to look for and refuses more than 500 characters', () => {
    const schema = searchSchema(translator());
    expect(schema.parse({ brief: '  pet cafes in Lucknow ' })).toEqual({ brief: 'pet cafes in Lucknow' });
    expect(schema.safeParse({ brief: 'x'.repeat(500) }).success).toBe(true);
    const long = schema.safeParse({ brief: 'x'.repeat(501) });
    expect(long.success ? [] : long.error.issues.map(({ message }) => message)).toEqual(['Keep it under 500 characters.']);
  });
});
