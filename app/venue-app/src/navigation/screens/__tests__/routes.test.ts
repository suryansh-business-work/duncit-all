import { STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS } from '@duncit/utils';

import { SHARED_ROUTES } from '../sharedRoutes';
import { VENUE_STUDIO_ROUTES } from '../studioRoutes';

type Gate = { gatedBy: { role: string; options: string; flag: string } };
jest.mock('@/navigation/withStudioOptionGate', () => ({
  withStudioOptionGate: (screen: unknown, gatedBy: Gate['gatedBy']) => ({ screen, gatedBy }),
}));

const registered = { ...VENUE_STUDIO_ROUTES, ...SHARED_ROUTES };
const gateOf = (route: string) => (registered[route] as unknown as Partial<Gate>).gatedBy;

describe('Venue Studio routes', () => {
  it('registers a screen for every venue Studio option that has one', () => {
    const routes = STUDIO_OPTION_LIST.VENUE.flatMap((o) => (o.route ? [o.route] : []));
    expect(routes.length).toBeGreaterThan(20);
    for (const route of routes) expect(registered).toHaveProperty(route);
  });

  it('registers the Help, Gig Jobs and Earn pages every studio ends with', () => {
    for (const section of STUDIO_SHARED_SECTIONS) {
      for (const item of section.items) expect(registered).toHaveProperty(item.route as string);
    }
  });

  it('puts each flagged option behind its own Admin app flag and the venue-owner role', () => {
    const flagged = STUDIO_OPTION_LIST.VENUE.filter((o) => o.route && o.appFlag);
    expect(flagged.length).toBeGreaterThan(0);
    for (const option of flagged) {
      expect(gateOf(option.route as string)).toEqual({
        role: 'VENUE_OWNER',
        options: 'VenueOptions',
        flag: option.appFlag,
      });
    }
  });

  it('leaves an unflagged option ungated', () => {
    const plain = STUDIO_OPTION_LIST.VENUE.filter((o) => o.route && !o.appFlag);
    for (const option of plain) expect(gateOf(option.route as string)).toBeUndefined();
  });

  it('opens the retired routes on their replacements', () => {
    expect(VENUE_STUDIO_ROUTES.VenueSlotRequests).toBe(VENUE_STUDIO_ROUTES.VenueEventRequests);
    expect(VENUE_STUDIO_ROUTES.VenueAvailability).toBe(VENUE_STUDIO_ROUTES.VenuePricing);
  });

  it('keeps the two tables apart, so no route is registered twice', () => {
    const overlap = Object.keys(VENUE_STUDIO_ROUTES).filter((r) => r in SHARED_ROUTES);
    expect(overlap).toEqual([]);
  });
});
