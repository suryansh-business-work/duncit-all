import { describe, expect, it } from 'vitest';
import { appPageSchema, listMessage, toAppPageInput, toAppPageValues } from './app-page.types';
import { makeAppPage } from '../../../../../../__tests__/mocks/apps.mock';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${Object.values(options.vars).join(' ')}` : key);
const schema = appPageSchema(t);
const valid = toAppPageValues(makeAppPage({ app_id: 'venue', tagline: 'Run your venue', highlights: ['Bookings'], screenshots: ['https://ik.imagekit.io/a.jpg'] }));

const refused = (over: Partial<typeof valid>) => {
  const result = schema.safeParse({ ...valid, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('appPageSchema (the shared Details rules, worded by the console)', () => {
  it('accepts a saved page and sends every field back', () => {
    expect(refused({})).toEqual([]);
    expect(toAppPageInput(schema.parse(valid))).toEqual(valid);
  });

  it('caps the words and the lists', () => {
    expect(refused({ tagline: 'a'.repeat(121) })).toEqual(['tagline: websiteApp.apps.page.taglineTooLong 120']);
    expect(refused({ highlights: [' '] })).toEqual(['highlights.0: websiteApp.apps.page.highlightRequired']);
    expect(refused({ highlights: Array.from({ length: 7 }, (_, i) => `Point ${i}`) })).toEqual(['highlights: websiteApp.apps.page.highlightsTooMany 6']);
    expect(refused({ screenshots: ['http://ik.imagekit.io/a.jpg'] })).toEqual(['screenshots.0: websiteApp.apps.page.screenshotHttps']);
  });

  it('takes an https promo or none, up to 15 minutes', () => {
    expect(refused({ promo_video_url: '', promo_thumbnail_url: '' })).toEqual([]);
    expect(refused({ promo_video_url: 'ftp://x', promo_duration_sec: 901 })).toEqual([
      'promo_video_url: websiteApp.apps.page.promoVideoHttps',
      'promo_duration_sec: websiteApp.apps.page.promoDuration 900',
    ]);
  });
});

describe('listMessage', () => {
  it('reads the list-wide message first, else the first item that is wrong', () => {
    expect(listMessage(undefined)).toBeUndefined();
    expect(listMessage({ message: 'Too many' })).toBe('Too many');
    expect(listMessage({ 0: undefined, 1: { message: 'Not https' } })).toBe('Not https');
    expect(listMessage({ 0: {} })).toBeUndefined();
  });
});
