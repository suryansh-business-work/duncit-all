import { loadGoogleAnalytics, loadGoogleTag } from '@duncit/brand/google-analytics';
import { whenWebConsentAllows } from '@duncit/utils';

/** The store's tags as the HTML server writes them into every page (server/analytics.ts). */
export interface StoreAnalyticsTags {
  /** GA4 measurement ID; '' for none. */
  ga: string;
  /** Meta Pixel ID; '' for none. */
  pixel: string;
}

export const ANALYTICS_TAGS_GLOBAL = '__DUNCIT_ANALYTICS__';

const PIXEL_SRC = 'https://connect.facebook.net/en_US/fbevents.js';

interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
}

interface PixelWindow {
  fbq?: Fbq;
  _fbq?: Fbq;
}

/**
 * Meta's base code: a queue that stands in for `fbq` until fbevents.js arrives
 * and drains it. The pixel counts the app's own page changes by itself.
 */
function installPixel(pixelId: string): void {
  const scope = globalThis as unknown as PixelWindow;
  if (scope.fbq) return;
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  fbq.queue = [];
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  scope.fbq = fbq;
  scope._fbq = fbq;
  const script = document.createElement('script');
  script.async = true;
  script.src = PIXEL_SRC;
  document.head.append(script);
  fbq('init', pixelId);
  fbq('track', 'PageView');
}

/**
 * Loads the store's tags, each only once the visitor allows its cookies: Google
 * Analytics under "analytics", the Meta Pixel under "marketing". A page the
 * HTML server did not tag (local development, or the API was unreachable) asks
 * the API for the Google tag instead.
 */
export function startStoreAnalytics(tags: StoreAnalyticsTags | undefined, graphqlUrl: string): void {
  if (!tags) {
    loadGoogleAnalytics(graphqlUrl, 'ECOMM');
    return;
  }
  const { ga, pixel } = tags;
  if (ga) loadGoogleTag(ga);
  if (pixel) whenWebConsentAllows('marketing', () => installPixel(pixel));
}
