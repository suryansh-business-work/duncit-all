// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeConsent, writeWebConsent } from '@duncit/utils';

import { startStoreAnalytics } from '../lib/analyticsTags';

const brand = vi.hoisted(() => ({ loadGoogleAnalytics: vi.fn(), loadGoogleTag: vi.fn() }));
vi.mock('@duncit/brand/google-analytics', () => brand);

interface PixelScope {
  fbq?: ((...args: unknown[]) => void) & { queue: unknown[][]; callMethod?: (...args: unknown[]) => void; push: unknown };
  _fbq?: unknown;
}
const scope = globalThis as unknown as PixelScope;
const allow = (marketing: boolean) => writeWebConsent(makeConsent({ analytics: false, marketing }));
const pixelScripts = () => document.head.querySelectorAll('script[src*="fbevents.js"]');

let listeners: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  document.head.innerHTML = '';
  document.cookie = 'duncit_consent=; path=/; max-age=0';
  delete scope.fbq;
  delete scope._fbq;
  brand.loadGoogleAnalytics.mockReset();
  brand.loadGoogleTag.mockReset();
  listeners = vi.spyOn(globalThis, 'addEventListener');
});
afterEach(() => {
  for (const [type, listener] of listeners.mock.calls) globalThis.removeEventListener(type as string, listener as EventListener);
  vi.restoreAllMocks();
});

describe('startStoreAnalytics', () => {
  it('asks the API for the Google tag on a page the server did not tag', () => {
    startStoreAnalytics(undefined, 'https://api.test/graphql');
    expect(brand.loadGoogleAnalytics).toHaveBeenCalledWith('https://api.test/graphql', 'ECOMM');
    expect(brand.loadGoogleTag).not.toHaveBeenCalled();
  });

  it('loads nothing for a store with no tags, and asks the API nothing', () => {
    allow(true);
    startStoreAnalytics({ ga: '', pixel: '' }, 'u');
    expect(brand.loadGoogleAnalytics).not.toHaveBeenCalled();
    expect(brand.loadGoogleTag).not.toHaveBeenCalled();
    expect(scope.fbq).toBeUndefined();
  });

  it('hands the server’s Google tag to the shared loader', () => {
    startStoreAnalytics({ ga: 'G-ABC1234567', pixel: '' }, 'u');
    expect(brand.loadGoogleTag).toHaveBeenCalledWith('G-ABC1234567');
  });

  it('holds the pixel until marketing cookies are allowed, then counts the page once', () => {
    startStoreAnalytics({ ga: '', pixel: '123456789012345' }, 'u');
    expect(scope.fbq).toBeUndefined();
    allow(false);
    expect(pixelScripts()).toHaveLength(0);
    allow(true);
    expect(pixelScripts()).toHaveLength(1);
    expect(scope.fbq?.queue).toEqual([['init', '123456789012345'], ['track', 'PageView']]);
  });

  it('forwards to Meta’s method once its script has arrived, and never installs twice', () => {
    allow(true);
    startStoreAnalytics({ ga: '', pixel: '123456789012345' }, 'u');
    const callMethod = vi.fn();
    const { fbq } = scope;
    if (fbq) fbq.callMethod = callMethod;
    fbq?.('track', 'AddToCart');
    expect(callMethod).toHaveBeenCalledWith('track', 'AddToCart');
    startStoreAnalytics({ ga: '', pixel: '123456789012345' }, 'u');
    expect(pixelScripts()).toHaveLength(1);
  });
});
