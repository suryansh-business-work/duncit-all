import { describe, expect, it } from 'vitest';
import { appStoreHref } from '../src/app-store-links';
import { DUNCIT_ANDROID_APP_URL, DUNCIT_IOS_APP_URL } from '../src/site-branding';

describe('appStoreHref', () => {
  it('sends Android and iOS buttons to the main website short links', () => {
    expect(appStoreHref('fa-google-play', 'https://play.example/app', 'https://duncit.com')).toBe('https://duncit.com/android');
    expect(appStoreHref('fa-apple', 'https://apps.example/app', 'https://duncit.com')).toBe('https://duncit.com/ios');
  });

  it('joins the address without a double slash', () => {
    expect(appStoreHref('fa-apple', null, 'https://staging.duncit.com//')).toBe('https://staging.duncit.com/ios');
  });

  it('keeps the branding URL when the main website address is unknown', () => {
    expect(appStoreHref('fa-google-play', 'https://play.example/app', null)).toBe('https://play.example/app');
    expect(appStoreHref('fa-apple', 'https://apps.example/app', '')).toBe('https://apps.example/app');
  });

  it('falls back to the public listing when neither is known', () => {
    expect(appStoreHref('fa-google-play', '', undefined)).toBe(DUNCIT_ANDROID_APP_URL);
    expect(appStoreHref('fa-apple', null, null)).toBe(DUNCIT_IOS_APP_URL);
  });

  it('leaves a store it does not know as given, even with the main website address', () => {
    expect(appStoreHref('fa-windows', 'https://store.example/app', 'https://duncit.com')).toBe('https://store.example/app');
    expect(appStoreHref('fa-windows', null, 'https://duncit.com')).toBeNull();
  });
});
