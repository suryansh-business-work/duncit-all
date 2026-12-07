import { getStateFromPath } from '@react-navigation/native';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import { VENUE_LINK_PREFIX, linking, studioLinkScreens } from '../linking';

const option = (over: Partial<StudioOptionItem>): StudioOptionItem =>
  ({ key: 'k', labelKey: 'l', icon: 'i', ...over }) as StudioOptionItem;

describe('studioLinkScreens', () => {
  it('maps each route to its catalogue path without the leading slash', () => {
    const screens = studioLinkScreens([
      option({ route: 'VenueFoodOrders', path: '/venues/food-orders' }),
      option({ route: 'VenueCalendar', path: 'venues/calendar' }),
    ]);
    expect(screens).toEqual({
      VenueFoodOrders: 'venues/food-orders',
      VenueCalendar: 'venues/calendar',
    });
  });

  it('skips an option that has no app route or no path', () => {
    const screens = studioLinkScreens([
      option({ route: undefined, path: '/partner/only' }),
      option({ route: 'VenueLeaves', path: undefined }),
    ]);
    expect(screens).toEqual({});
  });

  it('defaults to the shared venue catalogue', () => {
    const expected = STUDIO_OPTION_LIST.VENUE.filter((o) => o.route && o.path);
    const screens = studioLinkScreens() as Record<string, string>;
    expect(Object.keys(screens)).toHaveLength(expected.length);
    for (const o of expected) expect(screens[o.route as string]).toBe(o.path?.replace(/^\//, ''));
  });
});

describe('linking', () => {
  it('answers to the Venue Studio scheme only', () => {
    expect(VENUE_LINK_PREFIX).toBe('duncitvenue://');
    expect(linking.prefixes).toEqual(['duncitvenue://']);
  });

  it('opens the Studio tab inside Home for /studio', () => {
    const state = getStateFromPath('studio', linking.config);
    expect(state?.routes[0]?.name).toBe('Home');
    expect(state?.routes[0]?.state?.routes[0]?.name).toBe('StudioTab');
  });

  it('opens a venue option screen from its catalogue path', () => {
    const first = STUDIO_OPTION_LIST.VENUE.find((o) => o.route && o.path);
    const state = getStateFromPath(first?.path?.replace(/^\//, '') ?? '', linking.config);
    expect(state?.routes.at(-1)?.name).toBe(first?.route);
  });
});
