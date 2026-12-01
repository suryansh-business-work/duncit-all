import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_SUGGESTION, suggestionSchema } from './suggestion.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (value: unknown) => {
  const result = suggestionSchema(translator()).safeParse(value);
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

describe('suggestion form', () => {
  it('needs what to do, in at least three characters', () => {
    expect(messages(BLANK_SUGGESTION)).toEqual(['Say what to do in at least 3 characters.']);
    expect(messages({ ...BLANK_SUGGESTION, title: 'Post a recap reel' })).toEqual([]);
  });

  it('keeps the title and the detail within the server’s limits', () => {
    expect(messages({ ...BLANK_SUGGESTION, title: 'x'.repeat(161) })).toEqual(['Keep it under 160 characters.']);
    expect(messages({ ...BLANK_SUGGESTION, title: 'Post', detail: 'x'.repeat(2001) })).toEqual(['Keep it under 2000 characters.']);
  });

  it('refuses an area or a level it does not know', () => {
    expect(suggestionSchema(translator()).safeParse({ ...BLANK_SUGGESTION, title: 'Post', area: 'MAGIC' }).success).toBe(false);
    expect(suggestionSchema(translator()).safeParse({ ...BLANK_SUGGESTION, title: 'Post', impact: 'HUGE' }).success).toBe(false);
  });
});
