import { clampLimit, plainText, searchWords, snippetOf, wordRegex } from '../../websiteSearch.text';

describe('website search text', () => {
  it('splits a slug-style search into distinct lower-case words', () => {
    expect(searchWords('  Board-Games  board LUCKNOW ')).toEqual({
      query: 'Board-Games board LUCKNOW',
      words: ['board', 'games', 'lucknow'],
    });
  });

  it('drops a lone letter only when longer words are there', () => {
    expect(searchWords('a chess').words).toEqual(['chess']);
    expect(searchWords('c d').words).toEqual(['c', 'd']);
  });

  it('matches at most eight words', () => {
    expect(searchWords('aa bb cc dd ee ff gg hh ii jj').words).toHaveLength(8);
  });

  it('refuses a search too short to mean anything', () => {
    expect(() => searchWords(' a ')).toThrow('at least 2 characters');
  });

  it('keeps the result count inside 1 to 48, defaulting to 6', () => {
    expect([clampLimit(undefined), clampLimit(null), clampLimit(Number.NaN)]).toEqual([6, 6, 6]);
    expect([clampLimit(0), clampLimit(12.9), clampLimit(500)]).toEqual([1, 12, 48]);
  });

  it('treats a typed word as text, never as a pattern', () => {
    expect(wordRegex('c++').test('I love C++ nights')).toBe(true);
    expect(wordRegex('.*').test('anything')).toBe(false);
  });

  it('turns rich text into one plain line', () => {
    expect(plainText('<p>Tea &amp; <b>talk</b></p>\n## Rules&nbsp;apply &lt;here&gt;')).toBe('Tea & talk Rules apply <here');
    expect(plainText(null)).toBe('');
  });

  it('shows the part of a long text where the word was found', () => {
    const text = `${'intro '.repeat(80)}badminton courts open late ${'outro '.repeat(80)}`;
    const snippet = snippetOf(text, ['badminton']);
    expect(snippet).toContain('badminton courts');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippet.length).toBeLessThanOrEqual(182);
  });

  it('ends without an ellipsis when the found part runs to the end of the text', () => {
    const snippet = snippetOf(`${'intro '.repeat(80)}finale`, ['finale']);
    expect(snippet.endsWith('finale')).toBe(true);
    expect(snippet.startsWith('…')).toBe(true);
  });

  it('starts from the top when the word is not in the text, and leaves a short text whole', () => {
    const long = 'alpha '.repeat(60);
    expect(snippetOf(long, ['zeta']).startsWith('alpha')).toBe(true);
    expect(snippetOf('Short and sweet', ['sweet'])).toBe('Short and sweet');
    expect(snippetOf(undefined, ['x'])).toBe('');
  });
});
