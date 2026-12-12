import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { storePresence, type StorePresence } from '../../installs/storePresence';
import { studioApps } from '../../studioApps';

jest.mock('../../installs/storePresence', () => ({ storePresence: jest.fn() }));

const presence = jest.mocked(storePresence);

/** What the store said about one app on one platform. */
const answer = (over: Partial<StorePresence>): StorePresence =>
  ({ configured: true, error: '', live: [], testing: [], live_version: null, store_url: '', ...over }) as StorePresence;
const liveBuild = { version: '1.0.0', build_number: '10', rollout_pct: null } as StorePresence['live'][number];

/** Answers per `${app}:${platform}`; anything not listed is an app that is not set up on that store. */
const stores = (answers: Record<string, Partial<StorePresence>>) =>
  presence.mockImplementation(async (app: AppBuildApp, platform: AppBuildPlatform) =>
    answer(answers[`${app}:${platform}`] ?? { configured: false })
  );

beforeEach(() => presence.mockReset());

describe('the studio apps a visitor is offered', () => {
  it('lists the five studio apps in the registry order with the screen each opens on, and no store page while none is set up', async () => {
    stores({});
    await expect(studioApps()).resolves.toEqual([
      { app: 'VENUE', studio: 'venue', name: 'Venue Studio', mode: 'VENUE', play_store_url: null, app_store_url: null },
      { app: 'HOST', studio: 'host', name: 'Host Studio', mode: 'HOST', play_store_url: null, app_store_url: null },
      { app: 'CLUB', studio: 'club', name: 'Club Admin Studio', mode: 'CLUB', play_store_url: null, app_store_url: null },
      { app: 'BRAND', studio: 'brand', name: 'Brand Studio', mode: 'ECOMM', play_store_url: null, app_store_url: null },
      { app: 'GIG', studio: 'gig', name: 'Gig Jobs', mode: null, play_store_url: null, app_store_url: null },
    ]);
    // Never the member app or Duncit CRM, and each studio app asked of both stores.
    const asked = presence.mock.calls.map(([app, platform]) => `${app}:${platform}`);
    expect(asked).toHaveLength(10);
    expect(asked).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(DUNCIT|CRM):/)]));
  });

  it('gives a store page only where a version is live on that store', async () => {
    stores({
      'HOST:ANDROID': { live: [liveBuild], store_url: 'https://play.google.com/store/apps/details?id=com.duncit.host' },
      'HOST:IOS': { live: [], testing: [liveBuild], store_url: 'https://apps.apple.com/app/id123' },
      'GIG:IOS': { live: [liveBuild], store_url: 'https://apps.apple.com/app/id456' },
    });
    const rows = await studioApps();
    expect(rows.find((row) => row.app === 'HOST')).toMatchObject({
      play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.host',
      app_store_url: null,
    });
    expect(rows.find((row) => row.app === 'GIG')).toMatchObject({ play_store_url: null, app_store_url: 'https://apps.apple.com/app/id456' });
  });

  it('gives no store page when the store could not be read, or answered live with no page', async () => {
    stores({
      'CLUB:ANDROID': { live: [], error: 'Google Play said no', store_url: '' },
      'CLUB:IOS': { live: [liveBuild], store_url: '' },
    });
    expect((await studioApps()).find((row) => row.app === 'CLUB')).toMatchObject({ play_store_url: null, app_store_url: null });
  });

  it('passes a store failure on rather than answering with a list that looks empty', async () => {
    presence.mockRejectedValue(new Error('store down'));
    await expect(studioApps()).rejects.toThrow('store down');
  });

  it('says nothing beyond the six public fields, so no env value or identifier can leak', async () => {
    stores({ 'VENUE:ANDROID': { live: [liveBuild], store_url: 'https://play.google.com/store/apps/details?id=com.duncit.venue', live_version: '1.0.0' } });
    const [venue] = await studioApps();
    expect(Object.keys(venue).sort()).toEqual(['app', 'app_store_url', 'mode', 'name', 'play_store_url', 'studio']);
  });
});
