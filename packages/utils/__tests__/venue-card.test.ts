import { describe, expect, it } from 'vitest';
import { sharedVenueCity, venueCardFacts } from '../src/venue-card';

const t = (key: string, opts?: { vars?: Record<string, string | number>; count?: number }) =>
  `${key}:${opts?.vars?.capacity ?? opts?.count ?? ''}`;

describe('venueCardFacts', () => {
  it('lists capacity, the first real amenity and the pods', () => {
    expect(
      venueCardFacts({ capacity: 40, amenities: [null, '  ', ' Parking ', 'AC'], pod_count: 3 }, t),
    ).toEqual([
      { key: 'capacity', text: 'mweb.venues.upTo:40' },
      { key: 'amenity', text: 'Parking' },
      { key: 'pods', text: 'mweb.venues.podCount:3' },
    ]);
  });

  it('leaves out what the venue has no value for', () => {
    expect(venueCardFacts({ capacity: 0, amenities: null, pod_count: 0 }, t)).toEqual([]);
    expect(venueCardFacts({ amenities: [] }, t)).toEqual([]);
  });
});

describe('sharedVenueCity', () => {
  it('names the city every venue is in', () => {
    expect(sharedVenueCity([{ city: 'Lucknow' }, { city: ' Lucknow ' }])).toBe('Lucknow');
  });

  it('is empty when cities differ, one names none, or there are no venues', () => {
    expect(sharedVenueCity([{ city: 'Lucknow' }, { city: 'Kanpur' }])).toBe('');
    expect(sharedVenueCity([{ city: 'Lucknow' }, { city: null }])).toBe('');
    expect(sharedVenueCity([{}, {}])).toBe('');
    expect(sharedVenueCity([])).toBe('');
  });
});
