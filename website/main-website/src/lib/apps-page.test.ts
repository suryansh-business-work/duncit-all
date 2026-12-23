import { describe, expect, it } from 'vitest';
import { APP_COPY, APPS_IMAGES, MEMBER_APP, PLATFORM_KEYS, appDetailPath, appFeatureLines, appSlug, appSlugFromPath, appsManifest, appsPageEntries, namedApps } from './apps-page';
import type { SiteStudioApp } from './site-data';

const studio = (overrides: Partial<SiteStudioApp> & { studio: string }): SiteStudioApp => ({
  name: `${overrides.studio} app`,
  play_store_url: null,
  app_store_url: null,
  ...overrides,
});

const member = {
  android: 'https://play.google.com/store/apps/details?id=com.duncit',
  ios: 'https://apps.apple.com/app/id1',
  web: 'https://mweb.duncit.com',
};

describe('appsPageEntries', () => {
  it('puts the Duncit app first with its store pages and mWeb', () => {
    const [first] = appsPageEntries(member, []);
    expect(first).toMatchObject({
      id: MEMBER_APP,
      member: true,
      serverName: null,
      live: true,
      icon: '/apps/duncit/icon.webp',
      feature: '/apps/duncit/feature.webp',
      copy: APP_COPY.duncit,
    });
    expect(first.links).toEqual([
      { platform: 'android', url: member.android },
      { platform: 'ios', url: member.ios },
      { platform: 'web', url: member.web },
    ]);
  });

  it('never links a store page that is not https, and keeps a local mWeb address', () => {
    const [first] = appsPageEntries({ android: 'http://play.example', ios: '  ', web: ' http://localhost:2003 ' }, []);
    expect(first.links.map((link) => link.url)).toEqual([null, null, 'http://localhost:2003']);
    expect(first.live).toBe(true);
  });

  it('marks the Duncit app not live when it has no address at all', () => {
    for (const web of ['', undefined]) {
      const [first] = appsPageEntries({ android: undefined, ios: null, web }, []);
      expect(first.links.every((link) => link.url === null)).toBe(true);
      expect(first.live).toBe(false);
    }
  });

  it('lists the studio apps in the server order, with their names and live store pages, never a web app', () => {
    const entries = appsPageEntries(member, [
      studio({ studio: 'host', name: 'Host Studio', play_store_url: 'https://play.google.com/host' }),
      studio({ studio: 'venue', name: 'Venue Studio' }),
    ]);
    expect(entries.map((item) => item.id)).toEqual(['duncit', 'host', 'venue']);
    const [, host, venue] = entries;
    expect(host).toMatchObject({ serverName: 'Host Studio', member: false, live: true, copy: APP_COPY.host });
    expect(host.links).toEqual([
      { platform: 'android', url: 'https://play.google.com/host' },
      { platform: 'ios', url: null },
      { platform: 'web', url: null },
    ]);
    expect(venue.live).toBe(false);
    expect(venue.links.every((link) => link.url === null)).toBe(true);
  });

  it('leaves out a studio it has no copy for, and the member app if the server ever lists it', () => {
    const entries = appsPageEntries(member, [studio({ studio: 'karaoke' }), studio({ studio: 'duncit' }), studio({ studio: 'gig', name: '  ' })]);
    expect(entries.map((item) => item.id)).toEqual(['duncit', 'gig']);
    expect(entries[1].serverName).toBeNull();
  });

  it('shows every studio app it has copy for as coming soon when the server list could not be read', () => {
    const entries = appsPageEntries(member, []);
    expect(entries.map((item) => item.id)).toEqual(['duncit', 'venue', 'host', 'club', 'brand', 'gig']);
    for (const item of entries.slice(1)) {
      expect(item.live).toBe(false);
      expect(item.copy.screen).not.toBeNull();
    }
  });
});

describe('copy keys', () => {
  it('gives each studio app a drawn screen and the Duncit app none', () => {
    expect(APP_COPY.duncit.screen).toBeNull();
    expect(APP_COPY.gig.screen?.tiles).toHaveLength(4);
    expect(APP_COPY.brand.screen?.rows).toHaveLength(2);
  });

  it('names every platform in page order', () => {
    expect(Object.keys(PLATFORM_KEYS)).toEqual(['android', 'ios', 'web']);
    expect(PLATFORM_KEYS.ios.open).toBe('website.main.apps.open.ios');
  });
});

describe('app page addresses', () => {
  it('slugs a display name, falling back to the id when it has no Latin letter or digit', () => {
    expect(appSlug('venue', 'Venue Studio')).toBe('venue-studio');
    expect(appSlug('club', '  Club Admin — Studio! ')).toBe('club-admin-studio');
    expect(appSlug('host', 'होस्ट')).toBe('host');
  });

  it('builds /apps/<slug> and reads the slug back from an address', () => {
    expect(appDetailPath('gig-jobs')).toBe('/apps/gig-jobs');
    expect(appSlugFromPath('/apps/gig-jobs')).toBe('gig-jobs');
    expect(appSlugFromPath('/apps/gig-jobs/')).toBe('gig-jobs');
    expect(appSlugFromPath('/apps')).toBe('');
    expect(appSlugFromPath('/apps/duncit/icon.webp')).toBe('');
    expect(appSlugFromPath('/apps/Bad_Slug')).toBe('');
    expect(appSlugFromPath('/apps/a--b')).toBe('');
  });

  it('names each app by its server name or its copy, and keeps every slug unique', () => {
    const entries = appsPageEntries(member, [studio({ studio: 'venue', name: 'Venue Studio' }), studio({ studio: 'host', name: 'Venue Studio' }), studio({ studio: 'gig', name: ' ' })]);
    const t = (key: string) => (key === APP_COPY.duncit.name ? 'Duncit' : key === APP_COPY.gig.name ? 'Gig Jobs' : key);
    const apps = namedApps(entries, t);
    expect(apps.map((app) => [app.entry.id, app.name, app.slug])).toEqual([
      ['duncit', 'Duncit', 'duncit'],
      ['venue', 'Venue Studio', 'venue-studio'],
      ['host', 'Venue Studio', 'venue-studio-host'],
      ['gig', 'Gig Jobs', 'gig-jobs'],
    ]);
    expect(appsManifest(apps)).toEqual([
      { id: 'duncit', slug: 'duncit' },
      { id: 'venue', slug: 'venue-studio' },
      { id: 'host', slug: 'venue-studio-host' },
      { id: 'gig', slug: 'gig-jobs' },
    ]);
  });

  it('dresses the pages in compressed Pexels photos only', () => {
    for (const url of Object.values(APPS_IMAGES)) expect(url).toMatch(/^https:\/\/images\.pexels\.com\/photos\/\d+\/pexels-photo-\d+\.jpeg\?auto=compress&cs=tinysrgb&w=\d+$/);
    expect(APPS_IMAGES.hero).toContain('w=1600');
  });
});

describe('appFeatureLines', () => {
  const ownLines = (features: readonly string[]) => features.map((key) => ({ key }));

  it('lists Venue Studio own features, then every Venue Smart line with its flag for the server to filter', () => {
    expect(appFeatureLines({ id: 'venue', copy: APP_COPY.venue })).toEqual([
      ...ownLines(APP_COPY.venue.features),
      { key: 'website.brand.venueSmart.pos', flag: 'venue_smart_pos' },
      { key: 'website.brand.venueSmart.tableQr', flag: 'venue_smart_table_qr' },
      { key: 'website.brand.venueSmart.footfall', flag: 'venue_smart_footfall' },
      { key: 'website.brand.venueSmart.tableMonitoring', flag: 'venue_smart_table_monitoring' },
      { key: 'website.brand.venueSmart.reputation', flag: 'venue_smart_reputation' },
    ]);
  });

  it('never adds a Venue Smart line to another app', () => {
    expect(appFeatureLines({ id: 'host', copy: APP_COPY.host })).toEqual(ownLines(APP_COPY.host.features));
    expect(appFeatureLines({ id: MEMBER_APP, copy: APP_COPY.duncit })).toEqual(ownLines(APP_COPY.duncit.features));
  });
});
