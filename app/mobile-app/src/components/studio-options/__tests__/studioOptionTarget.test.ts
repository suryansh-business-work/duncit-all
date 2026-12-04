import { STUDIO_OPTION_LIST, STUDIO_OPTIONS_ENTRY, STUDIO_SHARED_SECTIONS } from '@duncit/utils';
import { partnerPortalUrl } from '@duncit/onboarding';

import { linking } from '@/navigation/linking';
import { studioOptionTarget } from '../studioOptionTarget';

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

describe('studioOptionTarget', () => {
  it('opens an option with a native route on that screen', () => {
    const dashboard = STUDIO_OPTION_LIST.VENUE.find((item) => item.key === 'dashboard');
    expect(dashboard && studioOptionTarget(dashboard)).toEqual({
      kind: 'route',
      route: 'VenueManage',
    });
  });

  it('opens an option the app has no screen for in the Partner console', () => {
    // Every catalogue option has an app screen now; an option without a route
    // (e.g. a newer Partner page an older app build does not know) still opens
    // the Partner console.
    expect(studioOptionTarget({ portal: '/ecomm-brand/new-page' })).toEqual({
      kind: 'portal',
      url: partnerPortalUrl('/ecomm-brand/new-page'),
    });
  });

  it('only points at screens the app registers a deep link for', () => {
    const known = new Set(linkedScreens(linking.config?.screens));
    const routes = [
      ...Object.values(STUDIO_OPTIONS_ENTRY).map((entry) => entry.route),
      ...EVERY_OPTION.flatMap((item) => (item.route ? [item.route] : [])),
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

  it('sends every option, the shared ones included, somewhere: a screen or the Partner app', () => {
    for (const item of EVERY_OPTION) {
      const target = studioOptionTarget(item);
      expect(target.kind === 'route' ? target.route : target.url).toBeTruthy();
    }
  });
});
