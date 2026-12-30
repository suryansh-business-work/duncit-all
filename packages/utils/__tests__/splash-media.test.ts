import { describe, expect, it } from 'vitest';
import { splashMediaFor } from '../src';

const phone = { url: 'https://cdn.test/phone.jpg', type: 'IMAGE' };
const fold = { url: 'https://cdn.test/fold.mp4', type: 'VIDEO' };

describe('splashMediaFor', () => {
  it.each([
    ['a phone', 360, 800],
    ['a 16:9 phone', 360, 640],
    ['a closed fold', 344, 882],
  ])('shows the ordinary splash on %s', (_name, width, height) => {
    expect(splashMediaFor({ width, height }, phone, fold)).toEqual({ url: phone.url, isVideo: false });
  });

  it.each([
    ['an open fold', 673, 841],
    ['an upright tablet', 800, 1280],
    ['a screen exactly at the limit', 600, 1000],
    ['a phone on its side', 800, 360],
  ])('shows the fold splash, with its own type, on %s', (_name, width, height) => {
    expect(splashMediaFor({ width, height }, phone, fold)).toEqual({ url: fold.url, isVideo: true });
  });

  it.each([undefined, null, ''])('keeps the ordinary splash on an open fold while the fold one is %s', (url) => {
    expect(splashMediaFor({ width: 673, height: 841 }, phone, { url, type: 'VIDEO' })).toEqual({
      url: phone.url,
      isVideo: false,
    });
  });

  it('answers no url, and no video, when neither is set', () => {
    expect(splashMediaFor({ width: 360, height: 800 }, { type: 'VIDEO' }, {})).toEqual({ url: '', isVideo: false });
  });

  it('reads a splash with no type as an image', () => {
    expect(splashMediaFor({ width: 360, height: 800 }, { url: phone.url }, {}).isVideo).toBe(false);
  });
});
