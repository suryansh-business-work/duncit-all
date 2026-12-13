import { describe, expect, it } from 'vitest';
import {
  STUDIO_LOGIN_SLIDES_MAX,
  fromStudioLoginSlideUrls,
  makeStudioLoginSlidesSchema,
  studioLoginSlidesDefaults,
  toStudioLoginSlideUrls,
} from '../src/schemas/studio-login-slides';

/** The key is echoed (with its max), so each assertion names the message shown. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${options.vars.max}` : key);
const messages = (urls: string[]) => {
  const result = makeStudioLoginSlidesSchema(t).safeParse({ slides: urls.map((url) => ({ url })) });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('makeStudioLoginSlidesSchema', () => {
  it('takes no pictures: the app then shows its own', () => {
    expect(messages([])).toEqual([]);
    expect(studioLoginSlidesDefaults).toEqual({ slides: [] });
  });

  it(`takes up to ${STUDIO_LOGIN_SLIDES_MAX} https pictures, trimmed`, () => {
    const urls = Array.from({ length: STUDIO_LOGIN_SLIDES_MAX }, (_, i) => ` https://cdn.duncit.com/${i}.jpg `);
    expect(messages(urls)).toEqual([]);
  });

  it('refuses one picture more than the server keeps', () => {
    const urls = Array.from({ length: STUDIO_LOGIN_SLIDES_MAX + 1 }, (_, i) => `https://cdn.duncit.com/${i}.jpg`);
    expect(messages(urls)).toEqual([`admin.loginPages.slidesMax:${STUDIO_LOGIN_SLIDES_MAX}`]);
  });

  it('refuses an empty row and an address that is not https', () => {
    expect(messages(['  '])).toEqual(['admin.loginPages.slideRequired', 'admin.loginPages.slideHttps']);
    expect(messages(['http://cdn.duncit.com/a.jpg'])).toEqual(['admin.loginPages.slideHttps']);
    expect(messages(['javascript:alert(1)'])).toEqual(['admin.loginPages.slideHttps']);
  });
});

describe('studio login slide rows', () => {
  it('turns the server list into rows and the rows back, in order and trimmed', () => {
    const urls = ['https://cdn.duncit.com/b.jpg', 'https://cdn.duncit.com/a.jpg'];
    expect(fromStudioLoginSlideUrls(urls)).toEqual({ slides: [{ url: urls[0] }, { url: urls[1] }] });
    expect(toStudioLoginSlideUrls({ slides: [{ url: ` ${urls[0]} ` }, { url: urls[1] }] })).toEqual(urls);
  });
});
