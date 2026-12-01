import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLACEHOLDER, hasPlaceholder } from '../regex.mjs';

const found = (text) => [...text.matchAll(new RegExp(PLACEHOLDER, 'g'))].map(([token]) => token);

describe('PLACEHOLDER', () => {
  it('finds what was left to fill in, in any of the ways it is written', () => {
    expect(found('Write to us on [placeholder] before [event date].')).toEqual(['[placeholder]', '[event date]']);
    expect(found('Hi {name}, or {{first_name}}!')).toEqual(['{name}', '{{first_name}}']);
    expect(found('Book here: <link>')).toEqual(['<link>']);
    expect(found('Call ____ or XXXX')).toEqual(['____', 'XXXX']);
    expect(found('आप हमें [फ़ोन नंबर] पर मैसेज करें')).toEqual(['[फ़ोन नंबर]']);
  });

  it('leaves ordinary messages alone', () => {
    for (const text of ['See you at 7 AM!', 'Loved it <3', 'As they say [1], and [2026]', 'Size XXL or XXX', 'a_b __c', '5 < 6 and 7 > 2', 'मिलते हैं 😊', '', '[]', '{}', '[two\nlines]']) {
      expect(hasPlaceholder(text), text).toBe(false);
    }
  });

  it('stops at sixty characters, so a whole bracketed sentence is not one', () => {
    expect(hasPlaceholder(`[${'a'.repeat(60)}]`)).toBe(true);
    expect(hasPlaceholder(`[${'a'.repeat(61)}]`)).toBe(false);
  });

  it('is fast on text made to slow it down', () => {
    const started = performance.now();
    hasPlaceholder('['.repeat(20_000));
    hasPlaceholder(`<a${'b'.repeat(20_000)}`);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('is the server’s copy too', () => {
    const linesOf = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').split(/\r?\n/).filter((line) => /BLANK_[A-Z_]+ = |PLACEHOLDER = /.test(line));
    const here = linesOf('../regex.mjs');
    expect(here).toHaveLength(5);
    expect(linesOf('../../../server/src/utils/regex.ts')).toEqual(here);
  });
});
