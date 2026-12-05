import { describe, expect, it } from 'vitest';
import { ANALYTICS_CONSOLE_CATALOGUE, flattenCatalogue } from '@duncit/app-settings';
import { ANALYTICS_PAGES, APP_DOWNLOADS_PAGE, PRODUCT_PAGE } from '../../../src/pages/entity-analytics/pages';
import { PLATFORM_COPY } from '../../../src/pages/entity-analytics/platform-copy';
import { APP_DOWNLOADS_COPY } from '../../../src/pages/entity-analytics/platform-copy/app-downloads';

/** What the Analytics console ships (main.tsx mounts this catalogue). */
const SHIPPED = flattenCatalogue(ANALYTICS_CONSOLE_CATALOGUE);

/** Every translation key a value tree names, however deeply nested. */
const keysIn = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(keysIn);
  return [];
};

describe('App Downloads dashboard spec', () => {
  it('describes Analytics > App Downloads in words the console ships', () => {
    expect(APP_DOWNLOADS_PAGE).toEqual({
      path: '/app-downloads',
      entity: 'APP_DOWNLOADS',
      title: 'analytics.page.appDownloads.title',
      subtitle: 'analytics.page.appDownloads.subtitle',
      note: 'analytics.page.appDownloads.note',
      dashboardId: 'analytics.appDownloads',
    });
    expect([APP_DOWNLOADS_PAGE.title, APP_DOWNLOADS_PAGE.subtitle, APP_DOWNLOADS_PAGE.note].filter((key) => key && !SHIPPED[key])).toEqual([]);
  });

  it('is listed once among the dashboards, right after Product, so mails and alerts can offer it', () => {
    const at = ANALYTICS_PAGES.indexOf(APP_DOWNLOADS_PAGE);
    expect(at).toBeGreaterThan(0);
    expect(ANALYTICS_PAGES[at - 1]).toBe(PRODUCT_PAGE);
    expect(ANALYTICS_PAGES.filter((page) => page.entity === 'APP_DOWNLOADS')).toHaveLength(1);
  });
});

describe('APP_DOWNLOADS_COPY', () => {
  it('names every tile, trend, series, breakdown and slice in words the console ships', () => {
    const keys = keysIn(APP_DOWNLOADS_COPY);
    expect(keys.length).toBeGreaterThan(20);
    expect(keys.filter((key) => !SHIPPED[key])).toEqual([]);
  });

  it('uses only the server’s ad_ keys, and is folded into the console’s lookup', () => {
    const parts = [APP_DOWNLOADS_COPY.kpis, APP_DOWNLOADS_COPY.trends, APP_DOWNLOADS_COPY.series, APP_DOWNLOADS_COPY.breakdowns, APP_DOWNLOADS_COPY.slices];
    expect(parts.flatMap((part) => Object.keys(part)).filter((key) => !key.startsWith('ad_'))).toEqual([]);
    for (const [key, copy] of Object.entries(APP_DOWNLOADS_COPY.kpis)) expect(PLATFORM_COPY.kpis[key]).toEqual(copy);
    expect(PLATFORM_COPY.slices.ad_store_downloads_by_platform).toEqual({ ANDROID: 'analytics.slice.appAndroid', IOS: 'analytics.slice.appIos' });
  });
});
