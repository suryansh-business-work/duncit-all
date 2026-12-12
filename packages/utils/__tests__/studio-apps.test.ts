import { describe, expect, it } from 'vitest';
import {
  GIG_STUDIO_APP,
  STUDIO_APPS_QUERY,
  hasStudioAppStoreLink,
  studioAppPromo,
  studioAppStoreLinks,
  type StudioAppListing,
} from '../src/studio-apps';

const PLAY = 'https://play.google.com/store/apps/details?id=com.duncit.venue';
const APPLE = 'https://apps.apple.com/app/id6740000001';

const venue: StudioAppListing = { studio: 'venue', name: 'Venue Studio', mode: 'VENUE', play_store_url: PLAY, app_store_url: APPLE };
const host: StudioAppListing = { studio: 'host', name: 'Host Studio', mode: 'HOST', play_store_url: null, app_store_url: null };
const brand: StudioAppListing = { studio: 'brand', name: 'Brand Studio', mode: 'ECOMM', play_store_url: null, app_store_url: APPLE };
const gig: StudioAppListing = { studio: 'gig', name: 'Gig Jobs', mode: null, play_store_url: PLAY };

const playLink = { store: 'PLAY', url: PLAY, labelKey: 'studioMenu.getApp.googlePlay' };
const appleLink = { store: 'APP_STORE', url: APPLE, labelKey: 'studioMenu.getApp.appStore' };

describe('STUDIO_APPS_QUERY', () => {
  it('asks only for the fields the card reads', () => {
    expect(STUDIO_APPS_QUERY).toBe('query StudioApps { studioApps { studio name mode play_store_url app_store_url } }');
  });
});

describe('studioAppStoreLinks', () => {
  it('lists Google Play first, then the App Store', () => {
    expect(studioAppStoreLinks(venue)).toEqual([playLink, appleLink]);
  });

  it('leaves out a store the app is not live on yet', () => {
    expect(studioAppStoreLinks(brand)).toEqual([appleLink]);
    expect(studioAppStoreLinks(gig)).toEqual([playLink]);
  });

  it('trims a link and drops one that is blank or not https', () => {
    expect(studioAppStoreLinks({ ...venue, play_store_url: `  ${PLAY}  `, app_store_url: '   ' })).toEqual([playLink]);
    expect(studioAppStoreLinks({ ...venue, play_store_url: 'http://play.google.com/x', app_store_url: 'javascript:alert(1)' })).toEqual([]);
  });

  it('accepts an https link written in capitals', () => {
    expect(studioAppStoreLinks({ ...brand, app_store_url: 'HTTPS://apps.apple.com/app/id1' })).toEqual([
      { ...appleLink, url: 'HTTPS://apps.apple.com/app/id1' },
    ]);
  });
});

describe('hasStudioAppStoreLink', () => {
  it('is true with at least one store link and false with none', () => {
    expect(hasStudioAppStoreLink(venue)).toBe(true);
    expect(hasStudioAppStoreLink(brand)).toBe(true);
    expect(hasStudioAppStoreLink(host)).toBe(false);
    expect(hasStudioAppStoreLink({ studio: 'club', name: 'Club Admin Studio' })).toBe(false);
  });
});

describe('studioAppPromo', () => {
  const apps = [venue, host, brand, gig];

  it("picks the studio app whose mode is the Options screen's studio", () => {
    expect(studioAppPromo(apps, { mode: 'VENUE' })).toEqual({
      studio: 'venue',
      name: 'Venue Studio',
      aboutKey: 'studioMenu.getApp.venue',
      links: [playLink, appleLink],
    });
    expect(studioAppPromo(apps, { mode: 'ECOMM' })).toEqual({
      studio: 'brand',
      name: 'Brand Studio',
      aboutKey: 'studioMenu.getApp.brand',
      links: [appleLink],
    });
  });

  it('picks the Gig Jobs app for the Gig Jobs screen, which has no mode', () => {
    expect(studioAppPromo(apps, { studio: GIG_STUDIO_APP })).toEqual({
      studio: 'gig',
      name: 'Gig Jobs',
      aboutKey: 'studioMenu.getApp.gig',
      links: [playLink],
    });
  });

  it('has nothing to show for an app on neither store', () => {
    expect(studioAppPromo(apps, { mode: 'HOST' })).toBeNull();
  });

  it('has nothing to show when the server lists no such app', () => {
    expect(studioAppPromo(apps, { mode: 'CLUB' })).toBeNull();
    expect(studioAppPromo([], { studio: GIG_STUDIO_APP })).toBeNull();
    expect(studioAppPromo(null, { mode: 'VENUE' })).toBeNull();
    expect(studioAppPromo(undefined, { studio: GIG_STUDIO_APP })).toBeNull();
  });

  it('has nothing to show for a studio this client has no copy for', () => {
    const newer = { studio: 'shop', name: 'Shop Studio', mode: 'CLUB', play_store_url: PLAY };
    expect(studioAppPromo([newer], { mode: 'CLUB' })).toBeNull();
    // A name off the object prototype is not a studio either.
    expect(studioAppPromo([{ ...newer, studio: 'constructor' }], { mode: 'CLUB' })).toBeNull();
  });

  it('uses the club line for the Club Admin Studio and the host line for the Host Studio', () => {
    const live = { play_store_url: PLAY };
    expect(studioAppPromo([{ studio: 'club', name: 'Club Admin Studio', mode: 'CLUB', ...live }], { mode: 'CLUB' })?.aboutKey).toBe(
      'studioMenu.getApp.club',
    );
    expect(studioAppPromo([{ ...host, ...live }], { mode: 'HOST' })?.aboutKey).toBe('studioMenu.getApp.host');
  });
});
