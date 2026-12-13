import { describe, expect, it } from 'vitest';
import {
  APP_PAGE_ABOUT_MAX,
  APP_PAGE_HIGHLIGHT_MAX,
  APP_PAGE_HIGHLIGHTS_MAX,
  APP_PAGE_PROMO_MAX_SEC,
  APP_PAGE_SCREENSHOTS_MAX,
  APP_PAGE_TAGLINE_MAX,
  appPageDefaults,
  appPageMessages,
  makeAppPageSchema,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const schema = makeAppPageSchema(appPageMessages(t));
const issuesOf = (patch: Record<string, unknown>) => {
  const result = schema.safeParse({ ...appPageDefaults, ...patch });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};
const key = (name: string, max?: number) => `websiteApp.apps.page.${name}${max === undefined ? '' : `:{"max":${max}}`}`;

describe('appPageMessages', () => {
  it('reads every sentence from websiteApp.apps.page, naming the limits', () => {
    expect(appPageMessages(t)).toEqual({
      taglineTooLong: key('taglineTooLong', APP_PAGE_TAGLINE_MAX),
      aboutTooLong: key('aboutTooLong', APP_PAGE_ABOUT_MAX),
      highlightRequired: key('highlightRequired'),
      highlightTooLong: key('highlightTooLong', APP_PAGE_HIGHLIGHT_MAX),
      highlightsTooMany: key('highlightsTooMany', APP_PAGE_HIGHLIGHTS_MAX),
      screenshotHttps: key('screenshotHttps'),
      screenshotsTooMany: key('screenshotsTooMany', APP_PAGE_SCREENSHOTS_MAX),
      promoVideoHttps: key('promoVideoHttps'),
      promoThumbnailHttps: key('promoThumbnailHttps'),
      promoDuration: key('promoDuration', APP_PAGE_PROMO_MAX_SEC),
      promoLanguage: key('promoLanguage'),
    });
  });
});

describe('makeAppPageSchema', () => {
  it('accepts the empty page an app starts with', () => {
    expect(schema.safeParse(appPageDefaults).success).toBe(true);
    expect(appPageDefaults).toMatchObject({ is_published: false, promo_language: 'en', promo_duration_sec: 0 });
  });

  it('accepts a full page and trims every text', () => {
    const result = schema.safeParse({
      tagline: '  Run your venue  ',
      about: ' Bookings, menus and payouts. ',
      highlights: [' Bookings ', 'Payouts'],
      screenshots: [' https://cdn.duncit.com/a.png '],
      promo_video_url: ' https://cdn.duncit.com/promo.mp4 ',
      promo_thumbnail_url: 'https://cdn.duncit.com/promo.jpg',
      promo_duration_sec: APP_PAGE_PROMO_MAX_SEC,
      promo_language: 'hi',
      is_published: true,
    });
    expect(result.success && result.data).toEqual({
      tagline: 'Run your venue',
      about: 'Bookings, menus and payouts.',
      highlights: ['Bookings', 'Payouts'],
      screenshots: ['https://cdn.duncit.com/a.png'],
      promo_video_url: 'https://cdn.duncit.com/promo.mp4',
      promo_thumbnail_url: 'https://cdn.duncit.com/promo.jpg',
      promo_duration_sec: APP_PAGE_PROMO_MAX_SEC,
      promo_language: 'hi',
      is_published: true,
    });
  });

  it('caps the tagline and the about text', () => {
    expect(issuesOf({ tagline: 'a'.repeat(APP_PAGE_TAGLINE_MAX) })).toEqual([]);
    expect(issuesOf({ tagline: 'a'.repeat(APP_PAGE_TAGLINE_MAX + 1) })).toEqual([`tagline:${key('taglineTooLong', APP_PAGE_TAGLINE_MAX)}`]);
    expect(issuesOf({ about: 'a'.repeat(APP_PAGE_ABOUT_MAX + 1) })).toEqual([`about:${key('aboutTooLong', APP_PAGE_ABOUT_MAX)}`]);
  });

  it('needs each highlight filled in and short, and no more than the limit of them', () => {
    expect(issuesOf({ highlights: ['  '] })).toEqual([`highlights.0:${key('highlightRequired')}`]);
    expect(issuesOf({ highlights: ['a'.repeat(APP_PAGE_HIGHLIGHT_MAX + 1)] })).toEqual([`highlights.0:${key('highlightTooLong', APP_PAGE_HIGHLIGHT_MAX)}`]);
    expect(issuesOf({ highlights: Array(APP_PAGE_HIGHLIGHTS_MAX).fill('x') })).toEqual([]);
    expect(issuesOf({ highlights: Array(APP_PAGE_HIGHLIGHTS_MAX + 1).fill('x') })).toEqual([`highlights:${key('highlightsTooMany', APP_PAGE_HIGHLIGHTS_MAX)}`]);
  });

  it('takes only https screenshots, up to the limit', () => {
    expect(issuesOf({ screenshots: ['http://cdn.duncit.com/a.png'] })).toEqual([`screenshots.0:${key('screenshotHttps')}`]);
    expect(issuesOf({ screenshots: [''] })).toEqual([`screenshots.0:${key('screenshotHttps')}`]);
    const shots = (count: number) => Array(count).fill('https://cdn.duncit.com/s.png');
    expect(issuesOf({ screenshots: shots(APP_PAGE_SCREENSHOTS_MAX) })).toEqual([]);
    expect(issuesOf({ screenshots: shots(APP_PAGE_SCREENSHOTS_MAX + 1) })).toEqual([`screenshots:${key('screenshotsTooMany', APP_PAGE_SCREENSHOTS_MAX)}`]);
  });

  it('takes an empty or https promo video and thumbnail, nothing else', () => {
    expect(issuesOf({ promo_video_url: '   ', promo_thumbnail_url: '' })).toEqual([]);
    expect(issuesOf({ promo_video_url: 'ftp://x/promo.mp4' })).toEqual([`promo_video_url:${key('promoVideoHttps')}`]);
    expect(issuesOf({ promo_thumbnail_url: 'cdn.duncit.com/p.jpg' })).toEqual([`promo_thumbnail_url:${key('promoThumbnailHttps')}`]);
    expect(issuesOf({ promo_video_url: null })).toEqual([`promo_video_url:${key('promoVideoHttps')}`]);
  });

  it('keeps the promo length a whole number of seconds within the limit', () => {
    const message = `promo_duration_sec:${key('promoDuration', APP_PAGE_PROMO_MAX_SEC)}`;
    expect(issuesOf({ promo_duration_sec: -1 })).toEqual([message]);
    expect(issuesOf({ promo_duration_sec: APP_PAGE_PROMO_MAX_SEC + 1 })).toEqual([message]);
    expect(issuesOf({ promo_duration_sec: 12.5 })).toEqual([message]);
    expect(issuesOf({ promo_duration_sec: '30' })).toEqual([message]);
  });

  it('records the promo in English or Hindi only', () => {
    expect(issuesOf({ promo_language: 'fr' })).toEqual([`promo_language:${key('promoLanguage')}`]);
  });

  it('needs a yes/no for published', () => {
    expect(issuesOf({ is_published: 'yes' })).toHaveLength(1);
  });
});
