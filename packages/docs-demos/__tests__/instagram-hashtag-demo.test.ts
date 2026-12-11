import { describe, expect, it } from 'vitest';
import { instagramHashtagDemo as demo } from '../src/demos/regex/instagram-hashtag-demo';
import regexDemos from '../src/demos/regex';

/** The hashtag demo the Tech portal's Package Documentation runs: what it shows for its mock and for edited ones. */

type Mock = typeof demo.mock;
const run = (mock: Mock) => (demo.compute as (m: Mock) => Record<string, boolean>)(mock);

describe('instagram-hashtag demo', () => {
  it('is listed with the other @duncit/regex demos', () => {
    expect(regexDemos.slug).toBe('regex');
    expect(regexDemos.demos.map((entry) => entry.id)).toContain('instagram-hashtag');
  });

  it('passes a plain and a Hindi hashtag and fails one made only of digits', () => {
    expect(run(demo.mock)).toEqual({
      'isInstagramHashtag(hashtag)': true,
      'isInstagramHashtag(hindi_hashtag)': true,
      'isInstagramHashtag(only_digits)': false,
    });
  });

  it('turns false for a space, a dash or a leading #', () => {
    const edited = run({ hashtag: 'run club', hindi_hashtag: 'run-club', only_digits: '#runclub' });
    expect(Object.values(edited)).toEqual([false, false, false]);
  });
});
