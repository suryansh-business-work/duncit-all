import { afterEach, describe, expect, it, vi } from 'vitest';
import { WEBSITE_STUDIO_APPS_QUERY, siteStudioApps, type SiteStudioApp } from '../src/studio-apps';

const VENUE: SiteStudioApp = {
  studio: 'venue',
  name: 'Venue Studio',
  play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.venuestudio',
  app_store_url: null,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('siteStudioApps', () => {
  it('keeps each app with the https store pages it is live on, without warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(siteStudioApps([VENUE], 'duncit.com')).toEqual([VENUE]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('puts no link behind a store page that is not https', () => {
    const [app] = siteStudioApps(
      [{ ...VENUE, play_store_url: 'javascript:alert(1)', app_store_url: 'http://apps.apple.com/app/id1' }],
      'duncit.com',
    );
    expect(app).toEqual({ ...VENUE, play_store_url: null, app_store_url: null });
  });

  it('respects an empty list from a reachable API without warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(siteStudioApps([], 'duncit.com')).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([null, undefined])('leaves the apps out and names the site in the build log when the read failed (%s)', (apps) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(siteStudioApps(apps, 'partners.duncit.com')).toEqual([]);
    expect(warn).toHaveBeenCalledWith('[partners.duncit.com] the studio apps could not be read; this build leaves their section out');
  });
});

describe('WEBSITE_STUDIO_APPS_QUERY', () => {
  it('asks only for the fields the sites show', () => {
    expect(WEBSITE_STUDIO_APPS_QUERY).toBe('query WebsiteStudioApps { studioApps { studio name play_store_url app_store_url } }');
  });
});
