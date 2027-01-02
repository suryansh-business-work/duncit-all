import { describe, expect, it } from 'vitest';
import { SPLASH_CAPTION_KEYS, SPLASH_FOCUS, SPLASH_STEPS, SPLASH_TIMING, splashMediaFor } from '../src';

const phone = { url: 'https://cdn.test/phone.jpg', type: 'IMAGE' };
const fold = { url: 'https://cdn.test/fold.mp4', type: 'VIDEO' };

describe('splashMediaFor', () => {
  it.each([
    ['a phone', 360, 800],
    ['a 16:9 phone', 360, 640],
    ['a closed fold', 344, 882],
  ])('shows the ordinary splash on %s', (_name, width, height) => {
    expect(splashMediaFor({ width, height }, phone, fold)).toEqual({
      url: phone.url,
      isVideo: false,
      focusY: SPLASH_FOCUS.centre,
    });
  });

  it.each([
    ['an open fold', 673, 841],
    ['an upright tablet', 800, 1280],
    ['a screen exactly at the limit', 600, 1000],
    ['a phone on its side', 800, 360],
  ])('shows the fold splash, with its own type, on %s', (_name, width, height) => {
    expect(splashMediaFor({ width, height }, phone, fold)).toEqual({
      url: fold.url,
      isVideo: true,
      focusY: SPLASH_FOCUS.centre,
    });
  });

  it.each([undefined, null, ''])('keeps the ordinary splash, anchored near its top, on an open fold while the fold one is %s', (url) => {
    expect(splashMediaFor({ width: 673, height: 841 }, phone, { url, type: 'VIDEO' })).toEqual({
      url: phone.url,
      isVideo: false,
      focusY: SPLASH_FOCUS.wideBorrowed,
    });
  });

  it('answers no url, and no video, when neither is set', () => {
    expect(splashMediaFor({ width: 360, height: 800 }, { type: 'VIDEO' }, {})).toEqual({
      url: '',
      isVideo: false,
      focusY: SPLASH_FOCUS.centre,
    });
  });

  it('reads a splash with no type as an image', () => {
    expect(splashMediaFor({ width: 360, height: 800 }, { url: phone.url }, {}).isVideo).toBe(false);
  });
});

describe('the splash loader both apps share', () => {
  it('names a line and four steps, and never holds the app less than a video needs', () => {
    expect(SPLASH_STEPS).toEqual(['people', 'plans', 'places', 'party']);
    expect(SPLASH_CAPTION_KEYS.every((key) => key.startsWith('mweb.splash.'))).toBe(true);
    expect(SPLASH_TIMING.max).toBeGreaterThan(SPLASH_TIMING.videoHold);
    expect(SPLASH_TIMING.videoHold).toBeGreaterThan(SPLASH_TIMING.imageHold);
  });
});
