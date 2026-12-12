import { getStateFromPath } from '@react-navigation/native';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import { STUDIO_APP_IDS, STUDIO_VARIANTS } from '@studio/variant/studioVariants';

// The store identity table app.config.js builds from (CommonJS, beside app.json).
import { studioAppOf } from '../../../variants';

import { linkOptionsOf, linkingFor, studioLinkScreens } from '../linking';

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
});

describe('linkOptionsOf', () => {
  it("links a studio app to its own studio's catalogue", () => {
    expect(linkOptionsOf(STUDIO_VARIANTS.host)).toBe(STUDIO_OPTION_LIST.HOST);
    expect(linkOptionsOf(STUDIO_VARIANTS.brand)).toBe(STUDIO_OPTION_LIST.ECOMM);
  });

  it("links Gig Jobs to the shared catalogue's Gig Jobs pages", () => {
    expect(linkOptionsOf(STUDIO_VARIANTS.gig).map((o) => o.route)).toEqual([
      'GigJobs',
      'GigJobForm',
      'MyGigJobs',
    ]);
  });
});

describe('linkingFor', () => {
  it.each(STUDIO_APP_IDS)(
    '%s answers to its own scheme only — the one its build registers',
    (id) => {
      const studio = STUDIO_VARIANTS[id];
      expect(linkingFor(studio).prefixes).toEqual([studio.linkPrefix]);
      expect(studio.linkPrefix).toBe(`${studioAppOf(id).scheme}://`);
    },
  );

  it('opens the Studio tab inside Home for /studio', () => {
    const state = getStateFromPath('studio', linkingFor(STUDIO_VARIANTS.club).config);
    expect(state?.routes[0]?.name).toBe('Home');
    expect(state?.routes[0]?.state?.routes[0]?.name).toBe('StudioTab');
  });

  it('opens an option screen from its catalogue path', () => {
    const first = STUDIO_OPTION_LIST.HOST.find((o) => o.route && o.path);
    const config = linkingFor(STUDIO_VARIANTS.host).config;
    const state = getStateFromPath(first?.path?.replace(/^\//, '') ?? '', config);
    expect(state?.routes.at(-1)?.name).toBe(first?.route);
  });

  it('gives Gig Jobs no /studio link, and opens its pages from theirs', () => {
    const config = linkingFor(STUDIO_VARIANTS.gig).config;
    expect(getStateFromPath('studio', config)?.routes[0]?.name).not.toBe('Home');
    expect(getStateFromPath('gigs/mine', config)?.routes.at(-1)?.name).toBe('MyGigJobs');
  });
});
