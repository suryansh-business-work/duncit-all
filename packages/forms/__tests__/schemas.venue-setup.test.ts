/**
 * The Venue Options setup rules — Type, Capacity & Hours and Amenities &
 * Security — one set for the Partner app and the native app. Every assertion
 * is on a KEY, so the wording can move without the rules moving.
 */
import { describe, expect, it } from 'vitest';

import {
  CAPACITY_LABEL_MAX,
  CAPACITY_MAX,
  NO_OWN_OPTION_CAP,
  addOwnEntry,
  capacityTotal,
  makeOpeningHoursSchema,
  makeOwnEntrySchema,
  makeVenueTypeCapacitySchema,
  matchesSearch,
  openingHoursValues,
  optionKey,
  ownEntriesOf,
  ownOptionLimitsOf,
  ownOptionListView,
  toOpeningHoursInput,
  toVenueTypeCapacityInput,
  toggleOption,
  venueTypeCapacityValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => issue.message);

describe('opening hours', () => {
  const schema = makeOpeningHoursSchema(t);

  it('falls back to the server default window and sorts the off days', () => {
    expect(openingHoursValues(null)).toEqual({ open: '09:00', close: '23:00', weekly_off_days: [] });
    expect(openingHoursValues({ operating_hours: { open: '10:00', close: '20:00' }, weekly_off_days: [6, 0] })).toEqual({
      open: '10:00',
      close: '20:00',
      weekly_off_days: [0, 6],
    });
  });

  it('sends only its own two fields, days sorted', () => {
    expect(toOpeningHoursInput({ open: '08:00', close: '18:00', weekly_off_days: [5, 1] })).toEqual({
      operating_hours: { open: '08:00', close: '18:00' },
      weekly_off_days: [1, 5],
    });
  });

  it('accepts a window that closes after it opens', () => {
    expect(schema.safeParse({ open: '09:00', close: '21:30', weekly_off_days: [0] }).success).toBe(true);
  });

  it('refuses a missing or malformed time', () => {
    expect(messages(schema.safeParse({ open: '', close: '25:00', weekly_off_days: [] }))).toEqual([
      'partners.venueSetup.timeRequired',
      'partners.venueSetup.timeRequired',
    ]);
  });

  it('refuses a closing time at or before the opening time, on the close field', () => {
    const result = schema.safeParse({ open: '18:00', close: '18:00', weekly_off_days: [] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ['close'], message: 'partners.venueSetup.closeAfterOpen' });
  });

  it('refuses a weekday outside 0–6', () => {
    expect(schema.safeParse({ open: '09:00', close: '10:00', weekly_off_days: [7] }).success).toBe(false);
  });
});

describe('amenity helpers', () => {
  it('compares entries without case or surrounding space', () => {
    expect(optionKey('  Wi-Fi ')).toBe('wi-fi');
    expect(matchesSearch('Free Wi-Fi', ' wi ')).toBe(true);
    expect(matchesSearch('Parking', 'wifi')).toBe(false);
  });

  it('finds the entries a venue chose that the catalogue does not offer', () => {
    expect(ownEntriesOf(['WiFi', 'Rooftop bar', 'parking'], ['wifi', 'Parking'])).toEqual(['Rooftop bar']);
  });

  it('reads the config limits, uncapped until it answers', () => {
    expect(ownOptionLimitsOf({ own_option_limit: 3, own_option_max_length: 40 })).toEqual({ limit: 3, maxLength: 40 });
    expect(ownOptionLimitsOf({})).toEqual({ limit: NO_OWN_OPTION_CAP, maxLength: NO_OWN_OPTION_CAP });
  });

  it('refuses an empty, too-long or already-chosen own entry', () => {
    const schema = makeOwnEntrySchema(t, 10, new Set(['parking']));
    expect(schema.safeParse({ entry: ' Rooftop ' })).toEqual({ success: true, data: { entry: 'Rooftop' } });
    expect(messages(schema.safeParse({ entry: '   ' }))).toEqual(['partners.registerVenuePage.ownEntryRequired']);
    expect(messages(schema.safeParse({ entry: 'A very long name' }))).toEqual([
      'partners.registerVenuePage.ownEntryTooLong:{"max":10}',
    ]);
    expect(messages(schema.safeParse({ entry: 'PARKING' }))).toEqual(['partners.registerVenuePage.ownEntryDuplicate']);
  });

  describe('one chip list under the search', () => {
    const catalogue = ['Wi-Fi', 'Parking', 'Projector'];
    const chosen = ['wi-fi', 'Rooftop bar', 'Pet bowls'];

    it('shows every option and own entry with no search, and may add more under the limit', () => {
      const view = ownOptionListView(chosen, catalogue, '', 3);
      expect(view).toMatchObject({
        own: ['Rooftop bar', 'Pet bowls'],
        options: catalogue,
        ownShown: ['Rooftop bar', 'Pet bowls'],
        term: '',
        nothingMatches: false,
        canAdd: true,
      });
      expect([...view.taken]).toEqual(['wi-fi', 'rooftop bar', 'pet bowls']);
    });

    it('narrows options and own entries alike, and starts a new entry from the trimmed search', () => {
      expect(ownOptionListView(chosen, catalogue, ' p ', 3)).toMatchObject({
        options: ['Parking', 'Projector'],
        ownShown: ['Rooftop bar', 'Pet bowls'],
        term: 'p',
        nothingMatches: false,
      });
    });

    it('says nothing matches only for a search that keeps no chip at all', () => {
      expect(ownOptionListView(chosen, catalogue, 'sauna', 3).nothingMatches).toBe(true);
      expect(ownOptionListView(chosen, catalogue, 'roof', 3).nothingMatches).toBe(false);
      expect(ownOptionListView(chosen, catalogue, 'wi', 3).nothingMatches).toBe(false);
      expect(ownOptionListView([], [], '   ', 3).nothingMatches).toBe(false);
    });

    it('stops new own entries at the limit', () => {
      expect(ownOptionListView(chosen, catalogue, '', 2).canAdd).toBe(false);
    });
  });

  it('picks an option, and unpicks it in whatever spelling it was chosen', () => {
    expect(toggleOption(['Parking'], 'Wi-Fi')).toEqual(['Parking', 'Wi-Fi']);
    expect(toggleOption(['wi-fi ', 'Parking'], 'Wi-Fi')).toEqual(['Parking']);
  });

  it('adds an own entry in the catalogue spelling when the catalogue already offers it', () => {
    expect(addOwnEntry(['Parking'], ['Wi-Fi', 'Parking'], ' WI-FI')).toEqual(['Parking', 'Wi-Fi']);
    expect(addOwnEntry(['Parking'], ['Wi-Fi'], 'Rooftop bar')).toEqual(['Parking', 'Rooftop bar']);
  });
});

describe('venue type and capacity', () => {
  const schema = makeVenueTypeCapacitySchema(t);
  const valid = { venue_type: 'Cafe', capacity_items: [{ label: 'Rooftop', capacity: '40' }] };

  it('reads a stored venue into the form, numbers as text', () => {
    expect(venueTypeCapacityValues({ venue_type: 'Cafe', capacity_items: [{ label: 'Hall', capacity: 120 }] })).toEqual({
      venue_type: 'Cafe',
      capacity_items: [{ label: 'Hall', capacity: '120' }],
    });
    expect(venueTypeCapacityValues({})).toEqual({ venue_type: '', capacity_items: [] });
  });

  it('sends the type and the filled rows, trimmed and numeric', () => {
    expect(
      toVenueTypeCapacityInput({
        venue_type: 'Cafe',
        capacity_items: [
          { label: ' Hall ', capacity: '120' },
          { label: '', capacity: ' ' },
          { label: 'Deck', capacity: 'x' },
        ],
      }),
    ).toEqual({
      venue_type: 'Cafe',
      capacity_items: [
        { label: 'Hall', capacity: 120 },
        { label: 'Deck', capacity: 0 },
      ],
    });
  });

  it('totals the rows, a blank or bad number counting as nothing', () => {
    expect(capacityTotal([{ label: 'a', capacity: '40' }, { label: 'b', capacity: '' }, { label: 'c', capacity: '12' }])).toBe(52);
  });

  it('accepts a type with one space', () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it('needs a venue type and at least one space', () => {
    expect(messages(schema.safeParse({ venue_type: ' ', capacity_items: [] }))).toEqual([
      'partners.venueSetup.venueTypeRequired',
      'partners.venueSetup.capacityRequired',
    ]);
  });

  it('needs each label, within the server limit', () => {
    const row = (label: string) => ({ ...valid, capacity_items: [{ label, capacity: '10' }] });
    expect(messages(schema.safeParse(row('  ')))).toEqual(['partners.venueSetup.capacityLabelRequired']);
    expect(messages(schema.safeParse(row('x'.repeat(CAPACITY_LABEL_MAX + 1))))).toEqual([
      `partners.venueSetup.capacityLabelTooLong:{"max":${CAPACITY_LABEL_MAX}}`,
    ]);
  });

  it('needs each capacity to be a whole number from 1 to the server maximum', () => {
    const first = (capacity: string) =>
      messages(schema.safeParse({ ...valid, capacity_items: [{ label: 'Hall', capacity }] }))[0];
    expect(first('')).toBe('partners.venueSetup.capacityNumber');
    expect(first('abc')).toBe('partners.venueSetup.capacityNumber');
    expect(first('2.5')).toBe('partners.venueSetup.capacityWhole');
    expect(first('0')).toBe('partners.venueSetup.capacityMin');
    expect(first(String(CAPACITY_MAX + 1))).toBe('partners.venueSetup.capacityMax');
    expect(first(String(CAPACITY_MAX))).toBeUndefined();
  });
});
