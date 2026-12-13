import { describe, expect, it } from 'vitest';
import { siteT } from '@duncit/brand/site-i18n';
import { appPageCopy } from './apps-copy';

describe('appPageCopy', () => {
  it('reads every line from the shipped bundle (no key shows up as itself)', () => {
    const copy = appPageCopy(siteT);
    const values: string[] = [];
    const walk = (value: unknown) => {
      if (typeof value === 'string') values.push(value);
      else for (const inner of Object.values(value as Record<string, unknown>)) walk(inner);
    };
    walk(copy);
    expect(values.filter((value) => value.startsWith('website.'))).toEqual([]);
    expect(copy.player.captionsHi).toBe('हिन्दी');
    expect(copy.learning.languages).toEqual({ en: 'English', hi: 'हिन्दी' });
  });

  it('keeps the holes the scripts fill', () => {
    const copy = appPageCopy(siteT);
    expect(copy.learning.videoOf).toBe('Video {index} of {total}');
    expect(copy.comments.chars).toBe('{length}/{max}');
    expect(copy.player.label).toContain('{title}');
  });
});
