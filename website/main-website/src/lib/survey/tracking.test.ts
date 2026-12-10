import { describe, expect, it } from 'vitest';
import { deviceClass, trackingFrom } from './tracking';

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

describe('the kind of device', () => {
  it('reads the browser first, then the width', () => {
    expect(deviceClass(1400, 'Mozilla/5.0 (iPad; CPU OS 17_0)')).toBe('TABLET');
    expect(deviceClass(1400, 'Mozilla/5.0 (Linux; Android 14) Mobile')).toBe('MOBILE');
    expect(deviceClass(390, DESKTOP_UA)).toBe('MOBILE');
    expect(deviceClass(800, DESKTOP_UA)).toBe('TABLET');
    expect(deviceClass(1280, DESKTOP_UA)).toBe('DESKTOP');
  });
});

describe('where a response came from', () => {
  const base = { search: '', referrer: '', origin: 'https://duncit.com', width: 1280, userAgent: DESKTOP_UA, locale: '' };

  it('keeps the campaign tags, the outside page that linked here, the device and the language', () => {
    expect(
      trackingFrom({
        ...base,
        search: '?utm_source=instagram&utm_medium=story&utm_campaign=%20winter%20&utm_content=reel-1&other=x',
        referrer: 'https://www.instagram.com/',
        locale: 'en-IN',
      })
    ).toEqual({
      utm_source: 'instagram',
      utm_medium: 'story',
      utm_campaign: 'winter',
      utm_content: 'reel-1',
      referrer: 'https://www.instagram.com/',
      device: 'DESKTOP',
      locale: 'en-IN',
    });
  });

  it('leaves out what is empty, this site itself, and a referrer that is not an address', () => {
    expect(trackingFrom({ ...base, referrer: 'https://duncit.com/survey/for-venue/Ab12Cd34Ef' })).toEqual({ device: 'DESKTOP' });
    expect(trackingFrom({ ...base, referrer: 'not a url' })).toEqual({ device: 'DESKTOP' });
  });

  it('clips every value to what the API keeps', () => {
    const tracking = trackingFrom({ ...base, search: `?utm_source=${'a'.repeat(300)}` });
    expect(tracking.utm_source).toHaveLength(200);
  });
});
