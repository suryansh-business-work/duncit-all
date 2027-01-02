import { describe, expect, it } from 'vitest';
import {
  allFallbackEntries,
  flattenCatalogue,
  MWEB_BUNDLE,
  SHELL_BUNDLE,
  SURFACE_BUNDLES,
  WEBSITE_BUNDLE,
} from '../src';
import * as bundles from '../src/bundles';

describe('shipped fallback bundles', () => {
  it('namespaces every key by surface, so admin filters work', () => {
    const badlyNamespaced = Object.keys(allFallbackEntries()).filter(
      (key) => !key.includes('.'),
    );
    expect(badlyNamespaced).toEqual([]);
  });

  it('ships non-empty copy for every key — a blank renders as nothing', () => {
    const blank = Object.entries(allFallbackEntries())
      .filter(([, value]) => value.trim() === '')
      .map(([key]) => key);
    expect(blank).toEqual([]);
  });

  it('covers every surface bundle in the merged registry', () => {
    const merged = allFallbackEntries();
    for (const bundle of Object.values(SURFACE_BUNDLES)) {
      for (const key of Object.keys(flattenCatalogue(bundle))) {
        expect(merged).toHaveProperty(key);
      }
    }
  });

  // The registry is what the admin seeder reads, so a bundle written but never
  // registered ships keys no translator is ever offered.
  it('registers every bundle the package exports', () => {
    const registered = new Set(Object.values(SURFACE_BUNDLES));
    const unregistered = Object.entries(bundles)
      .filter(([name, value]) => name.endsWith('_BUNDLE') && !registered.has(value as never))
      .map(([name]) => name);

    expect(unregistered).toEqual([]);
    expect(Object.keys(SURFACE_BUNDLES)).toHaveLength(registered.size);
  });

  it('registers the three bundles the shared surfaces render from', () => {
    expect(SURFACE_BUNDLES.mweb).toBe(MWEB_BUNDLE);
    expect(SURFACE_BUNDLES.shell).toBe(SHELL_BUNDLE);
    expect(SURFACE_BUNDLES.website).toBe(WEBSITE_BUNDLE);
  });

  it('never ships one key with two different values', () => {
    // The server stores ONE row per key, so a key defined twice with different
    // copy is unrepresentable: whichever bundle merges last silently overwrites
    // the other surface's text once an admin imports the keys. Surface-specific
    // wording must therefore live under a surface-specific key.
    const seen = new Map<string, string>();
    const conflicts: string[] = [];
    for (const [surface, bundle] of Object.entries(SURFACE_BUNDLES)) {
      for (const [key, value] of Object.entries(flattenCatalogue(bundle))) {
        const prior = seen.get(key);
        if (prior !== undefined && prior !== value) conflicts.push(`${key} (${surface})`);
        else seen.set(key, value);
      }
    }
    expect(conflicts).toEqual([]);
  });

  it('shares a key across surfaces only when the copy is identical', () => {
    const app = flattenCatalogue(MWEB_BUNDLE);
    const shell = flattenCatalogue(SHELL_BUNDLE);
    // Deliberately shared — same word, same meaning on both surfaces.
    expect(app['mweb.common.language']).toBe(shell['mweb.common.language']);
    // The portal's hint reads differently, so it gets its OWN key.
    expect(shell['shell.profile.languageHint']).toBeDefined();
    expect(shell['mweb.common.languageHint']).toBeUndefined();
  });

  it('keeps website copy under its own namespace', () => {
    const website = Object.keys(flattenCatalogue(WEBSITE_BUNDLE));
    expect(website.every((key) => key.startsWith('website.'))).toBe(true);
  });
});

describe('SHELL_FOOD_TAX_SLICE', () => {
  it('is exactly the shell bundle’s food and venue GST words, under their own keys, and nothing else of the shell', () => {
    const slice = flattenCatalogue(bundles.SHELL_FOOD_TAX_SLICE);
    const shell = flattenCatalogue(SHELL_BUNDLE);
    const taxKeys = Object.keys(shell).filter(
      (key) => key.startsWith('shell.foodTax.') || key.startsWith('shell.venueTax.'),
    );
    expect(Object.keys(slice).sort()).toEqual(taxKeys.sort());
    expect(taxKeys).toContain('shell.foodTax.taxMode');
    expect(taxKeys).toContain('shell.venueTax.category');
    for (const key of taxKeys) expect(slice[key]).toBe(shell[key]);
  });
});

describe('NATIVE_BRAND_STUDIO_SLICE', () => {
  const PARTNER_PAGES = [
    'a11y', 'common', 'ecommBrandPage', 'brandDetails', 'brandWizard', 'brandPicker', 'integrations', 'deletionRequest',
    'deletionRefunds', 'returns', 'orders', 'warehouses', 'listProductsPage', 'productSettings',
  ].map((page) => `partners.${page}.`);
  const PREFIXES = [...PARTNER_PAGES, 'adRequest.', 'packaging.', 'shell.common.', 'shell.brandConsole.'];
  const SINGLE_KEYS = new Set([
    'partners.becomeHostPage.upload',
    'partners.venueAvailabilityPage.back',
    'partners.venueAvailabilityPage.next',
    'shell.nav.documents',
    'shell.nav.orders',
    'shell.nav.settings',
    'shell.a11y.loading',
  ]);

  it('is exactly the Partner app words of the brand pages the apps draw, unchanged', () => {
    const slice = flattenCatalogue(bundles.NATIVE_BRAND_STUDIO_SLICE);
    const all = {
      ...flattenCatalogue(bundles.AD_REQUEST_BUNDLE),
      ...flattenCatalogue(bundles.PACKAGING_BUNDLE),
      ...flattenCatalogue(SHELL_BUNDLE),
      ...flattenCatalogue(bundles.PARTNERS_BUNDLE),
    };
    const expected = Object.keys(all).filter((key) => SINGLE_KEYS.has(key) || PREFIXES.some((prefix) => key.startsWith(prefix)));
    expect(Object.keys(slice).sort()).toEqual(expected.sort());
    for (const key of [...expected, ...SINGLE_KEYS]) expect(slice[key], key).toBe(all[key]);
  });
});

describe('NATIVE_STUDIO_SETUP_SLICE', () => {
  const PREFIXES = [
    'venuePricing.',
    'shell.foodTax.',
    'shell.venueTax.',
    'shell.bannerKit.',
    'shell.podBanners.',
    'shell.richText.',
    'shell.common.',
    'shell.a11y.',
    'partners.a11y.',
    'partners.page.',
    'partners.venueListingsPage.',
    'partners.mcp.',
    'partners.venueSetup.',
    'partners.venueSpaces.',
    'partners.registerVenuePage.',
    'partners.common.',
  ];

  it('is exactly the Partner app words of the Studio pages the app draws, unchanged', () => {
    const slice = flattenCatalogue(bundles.NATIVE_STUDIO_SETUP_SLICE);
    const all = {
      ...flattenCatalogue(bundles.VENUE_PRICING_BUNDLE),
      ...flattenCatalogue(SHELL_BUNDLE),
      ...flattenCatalogue(bundles.PARTNERS_BUNDLE),
    };
    const expected = Object.keys(all).filter((key) => PREFIXES.some((prefix) => key.startsWith(prefix)));
    expect(Object.keys(slice).sort()).toEqual(expected.sort());
    for (const key of expected) expect(slice[key]).toBe(all[key]);
  });

  it('keeps the food-tax branch, so it can be spread after SHELL_FOOD_TAX_SLICE', () => {
    const slice = flattenCatalogue(bundles.NATIVE_STUDIO_SETUP_SLICE);
    for (const key of Object.keys(flattenCatalogue(bundles.SHELL_FOOD_TAX_SLICE))) expect(slice[key]).toBeDefined();
    expect(Object.keys(slice).some((key) => key.startsWith('shell.bannerKit.'))).toBe(true);
  });
});

describe('VENUE_SPACES_SLICE', () => {
  it('is exactly the spaces editor’s words from the Partner app, unchanged', () => {
    const all = Object.entries(flattenCatalogue(bundles.PARTNERS_BUNDLE));
    const expected = all.filter(([key]) => key.startsWith('partners.venueSpaces.') || key.startsWith('partners.venueSetup.'));
    expect(expected.length).toBeGreaterThan(0);
    expect(flattenCatalogue(bundles.VENUE_SPACES_SLICE)).toEqual(Object.fromEntries(expected));
  });
});

describe('VENUE_LIVE_DESK_SLICE', () => {
  it('is exactly Live Desk’s words from the web floor bundle, unchanged', () => {
    const all = Object.entries(flattenCatalogue(bundles.VENUE_SMART_WEB_FLOOR_BUNDLE));
    const expected = all.filter(([key]) => key.startsWith('venueSmartWebFloor.liveDesk.'));
    expect(expected.length).toBeGreaterThan(0);
    expect(flattenCatalogue(bundles.VENUE_LIVE_DESK_SLICE)).toEqual(Object.fromEntries(expected));
  });
});

describe('ANALYTICS_CONSOLE_CATALOGUE', () => {
  it('is the console’s own words, the Clickstream and App Downloads pages’ words and the website tags’ words from Tech, under their own keys', () => {
    const shipped = flattenCatalogue(bundles.ANALYTICS_CONSOLE_CATALOGUE);
    const analytics = flattenCatalogue(bundles.ANALYTICS_BUNDLE);
    const clickstream = flattenCatalogue(bundles.ANALYTICS_CLICKSTREAM_BUNDLE);
    const downloads = flattenCatalogue(bundles.ANALYTICS_APP_DOWNLOADS_BUNDLE);
    const tech = flattenCatalogue(bundles.TECH_BUNDLE);
    const moved = Object.keys(tech).filter((key) => key.startsWith('tech.googleAnalytics.'));

    expect(moved.length).toBeGreaterThan(0);
    expect(Object.keys(clickstream).every((key) => key.startsWith('analytics.clickstream.'))).toBe(true);
    expect(Object.keys(downloads).every((key) => key.startsWith('analytics.appDownloads.'))).toBe(true);
    expect(Object.keys(shipped).sort()).toEqual([...Object.keys(analytics), ...Object.keys(clickstream), ...Object.keys(downloads), ...moved].sort());
    for (const [key, text] of Object.entries(downloads)) expect(shipped[key]).toBe(text);
    for (const key of moved) expect(shipped[key]).toBe(tech[key]);
    for (const [key, text] of Object.entries(clickstream)) expect(shipped[key]).toBe(text);
  });
});

describe('UPLOADS_CONSOLE_CATALOGUE', () => {
  it('carries the moved screens’ words under their own keys, and only the crop labels of Admin’s categories', () => {
    const uploads = flattenCatalogue(bundles.UPLOADS_CONSOLE_CATALOGUE);
    const admin = flattenCatalogue(bundles.ADMIN_BUNDLE);
    const tech = flattenCatalogue(bundles.TECH_BUNDLE);
    const keysUnder = (source: Record<string, string>, prefix: string) =>
      Object.keys(source)
        .filter((key) => key.startsWith(prefix))
        .sort();

    expect(keysUnder(uploads, 'admin.categories.')).toEqual([
      'admin.categories.iconHeight',
      'admin.categories.iconWidth',
    ]);
    expect(keysUnder(uploads, 'admin.uploads.')).toEqual(keysUnder(admin, 'admin.uploads.'));
    expect(keysUnder(uploads, 'tech.mediaOrganizer.')).toEqual(keysUnder(tech, 'tech.mediaOrganizer.'));
    for (const key of keysUnder(uploads, 'admin.')) expect(uploads[key]).toBe(admin[key]);
    for (const key of keysUnder(uploads, 'tech.')) expect(uploads[key]).toBe(tech[key]);
  });
});
