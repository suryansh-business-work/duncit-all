import { STUDIO_OPTION_LIST, STUDIO_OPTIONS_ENTRY, STUDIO_SHARED_SECTIONS } from '@duncit/utils';

import { linking } from '@/navigation/linking';
import { studioRoute } from '../studioOptionTarget';

jest.mock('expo-linking', () => ({ createURL: (path: string) => `duncit://${path}` }));

/** Every screen name the deep-link config knows, at any depth. */
function linkedScreens(node: unknown): string[] {
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([name, value]) => [
    name,
    ...(value && typeof value === 'object' && 'screens' in value
      ? linkedScreens(value.screens)
      : []),
  ]);
}

const EVERY_OPTION = [
  ...Object.values(STUDIO_OPTION_LIST).flat(),
  // Help, Gig Jobs and Earn end every studio, so their screens must be linked too.
  ...STUDIO_SHARED_SECTIONS.flatMap((section) => section.items),
];

describe('studio option routes', () => {
  it('keeps the catalogue’s route name when it opens a screen', () => {
    expect(studioRoute('VenueManage')).toBe('VenueManage');
  });

  it('only points at screens the app registers a deep link for', () => {
    const known = new Set(linkedScreens(linking.config?.screens));
    const routes = [
      ...Object.values(STUDIO_OPTIONS_ENTRY).map((entry) => entry.route),
      ...EVERY_OPTION.map((item) => item.route),
    ];
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.filter((route) => !known.has(route))).toEqual([]);
  });

  it('deep-links the Options pages and the venue pages on mWeb’s paths', () => {
    const screens = linking.config?.screens ?? {};
    expect(screens).toMatchObject({
      VenueOptions: 'venues/options',
      HostOptions: 'host/options',
      ClubOptions: 'clubs/options',
      BrandOptions: 'products/options',
      VenueList: 'venues/list',
      VenuePublish: 'venues/publish',
      HostPublish: 'host/publish',
      VenuePods: 'venues/pods',
      HostRequestedPods: 'host/requested-pods',
      HostDraftPods: 'host/draft-pods',
      VenueChangeRequests: 'venues/change-requests',
      HostChangeRequests: 'host/change-requests',
      ClubChangeRequests: 'clubs/change-requests',
    });
  });

  it('opens Your Pods and the Venue Dashboard on the new paths, and still on the old ones', () => {
    const screens = linking.config?.screens ?? {};
    expect(screens).toMatchObject({
      HostManage: { path: 'host/pods', alias: ['host/manage'] },
      VenueManage: { path: 'venues/dashboard', alias: ['venues/manage'] },
    });
  });
});
