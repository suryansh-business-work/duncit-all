import { describe, expect, it } from 'vitest';
import {
  STUDIO_OPTION_LIST,
  VENUE_SMART_FLAGS,
  hiddenVenueFlags,
  studioOptionsFor,
  studioSearchEntries,
  venueFeatureSections,
} from '../src';

const OWNER = ['VENUE_OWNER'];
const rowsOf = (sections: ReturnType<typeof venueFeatureSections>) => sections.flatMap((section) => section.rows);

describe('hiddenVenueFlags', () => {
  it('takes a switched-off option out of the menu and the Studio search', () => {
    const flags = hiddenVenueFlags(['food-menu']);
    expect(flags).toEqual([{ key: 'studio_venue_food_menu', enabled: false }]);
    const keys = studioOptionsFor('VENUE', OWNER, { autoPods: true, flags }).map((option) => option.key);
    expect(keys).not.toContain('food-menu');
    expect(keys).toContain('food-orders');
    const found = studioSearchEntries(['VENUE'], OWNER, { autoPods: true, flags, current: 'VENUE' }).map((entry) => entry.item.key);
    expect(found).not.toContain('food-menu');
  });

  it('never hides an option that must always show, nor one it does not know', () => {
    expect(hiddenVenueFlags(['withdrawal', 'dashboard', 'features', 'slot-requests', 'gone'])).toEqual([]);
  });

  it('keeps setup, bookings, requests and money always on', () => {
    const always = STUDIO_OPTION_LIST.VENUE.filter((option) => !option.optional).map((option) => option.key);
    expect(always).toEqual([
      'dashboard', 'venues', 'plans', 'features', 'type-capacity', 'opening-hours', 'amenities', 'leaves', 'fees', 'price-rules', 'settings', 'publish',
      'verification', 'pods', 'calendar', 'chat', 'slot-requests', 'pod-requests', 'change-requests', 'auto-pods', 'earnings', 'withdrawal',
    ]);
  });
});

describe('venueFeatureSections', () => {
  it('lists what the owner has, grouped as the menu is, with each switch as it stands', () => {
    const sections = venueFeatureSections(OWNER, { autoPods: true }, ['food-menu', 'withdrawal']);
    expect(sections.map((section) => section.key)).toEqual(['insights', 'venues', 'pods', 'requests', 'food', 'finance']);
    const rows = rowsOf(sections);
    expect(rows.some((row) => row.item.key === 'features')).toBe(false);
    expect(rows.find((row) => row.item.key === 'food-menu')).toMatchObject({ shown: false, always: false, plan: null });
    expect(rows.find((row) => row.item.key === 'food-orders')).toMatchObject({ shown: true, always: false });
    expect(rows.find((row) => row.item.key === 'withdrawal')).toMatchObject({ shown: true, always: true });
  });

  it('names the plan a Venue Smart feature comes with, once Duncit has switched it on', () => {
    const flags = [{ key: VENUE_SMART_FLAGS.POS, enabled: true }];
    const rows = rowsOf(venueFeatureSections(OWNER, { autoPods: true, flags }, []));
    expect(rows.find((row) => row.item.key === 'smart-pos')).toMatchObject({ plan: 'SMART', shown: true, always: false });
    expect(rows.some((row) => row.item.key === 'smart-tables')).toBe(false);
  });

  it('has nothing for somebody who runs no venue', () => {
    expect(venueFeatureSections(['HOST'], { autoPods: true }, [])).toEqual([]);
  });
});
