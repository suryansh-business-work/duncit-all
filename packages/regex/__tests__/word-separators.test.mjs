import { describe, expect, it } from 'vitest';
import { WORD_SEPARATORS } from '../regex.mjs';

const words = (text) => text.split(WORD_SEPARATORS).filter(Boolean);

describe('WORD_SEPARATORS', () => {
  it('splits on spaces, punctuation and symbols', () => {
    expect(words('board games, Lucknow!  (today)')).toEqual(['board', 'games', 'Lucknow', 'today']);
    expect(words('a%20b/c_d')).toEqual(['a', '20b', 'c', 'd']);
  });

  it('keeps words of other scripts whole, vowel signs included', () => {
    expect(words('क्रिकेट क्लब — café 2026')).toEqual(['क्रिकेट', 'क्लब', 'café', '2026']);
  });

  it('finds no words in symbols alone', () => {
    expect(words(' -- ?? ')).toEqual([]);
  });
});
