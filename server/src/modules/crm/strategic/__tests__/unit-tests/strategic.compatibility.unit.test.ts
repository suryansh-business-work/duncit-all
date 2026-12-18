import { COMPATIBILITY_RULES_VERSION, DEFAULT_WEIGHTS, type CompatibilityFactor } from '../../strategic.constants';
import { scoreCompatibility, sharedTopics, weightsProblem, type SideFacts } from '../../strategic.compatibility';
import { side } from '../fixtures.lower';

/** How well a target suits an anchor: each factor earns its share from proven facts, and an unknown fact says so. */

const factor = (name: CompatibilityFactor, anchor: SideFacts, target: SideFacts, km: number | null = null) => {
  const row = scoreCompatibility(anchor, target, km, DEFAULT_WEIGHTS).breakdown.find((entry) => entry.factor === name);
  return { points: row?.points, reason: row?.reason, detail: row?.detail, verified: row?.verified };
};

const potter = side('HOST', {
  super_category_id: 's1',
  category_ids: ['c1', 'c2'],
  topics: ['pottery', 'art'],
  completed_events: 2,
  precision: 'EXACT',
  price_per_person: 800,
  budget_max: 5000,
  size_max: 30,
  has_contact: true,
});
/** A venue that suits the potter on every count. */
const studio = side('VENUE', {
  super_category_id: 's1',
  category_ids: ['c1', 'c2'],
  topics: ['pottery', 'art'],
  completed_events: 12,
  precision: 'EXACT',
  session_cost: 3000,
  size_min: 10,
  size_max: 40,
  has_contact: true,
  has_booking: true,
});

describe('scoreCompatibility', () => {
  it('gives a venue that fits on every count the full 100, every point explained', () => {
    const result = scoreCompatibility(potter, studio, 0.8, DEFAULT_WEIGHTS);
    expect(result).toMatchObject({ score: 100, matching_topics: ['pottery', 'art'], rules_version: COMPATIBILITY_RULES_VERSION });
    expect(result.breakdown.map((row) => [row.factor, row.points, row.max, row.reason, row.verified])).toEqual([
      ['category', 25, 25, 'CATEGORY_SAME_SUB', true],
      ['proximity', 20, 20, 'DISTANCE_EXACT', true],
      ['events', 20, 20, 'EVENTS_PROVEN', true],
      ['pricing', 15, 15, 'PRICE_FITS', true],
      ['capacity', 10, 10, 'SIZE_FITS', true],
      ['contact', 10, 10, 'CONTACT_AND_BOOKING', true],
    ]);
  });

  it('unverified facts earn no points and show as missing', () => {
    const result = scoreCompatibility(side('HOST'), side('VENUE'), null, DEFAULT_WEIGHTS);
    expect(result.score).toBe(0);
    expect(result.matching_topics).toEqual([]);
    expect(result.breakdown.map((row) => [row.reason, row.points, row.verified])).toEqual([
      ['CATEGORY_UNKNOWN', 0, false],
      ['LOCATION_UNKNOWN', 0, false],
      ['EVENTS_NONE_PROVEN', 0, false],
      ['PRICE_UNKNOWN', 0, false],
      ['SIZE_UNKNOWN', 0, false],
      ['CONTACT_UNKNOWN', 0, false],
    ]);
  });

  it('compatibility is directional: what the host sees in the venue is not what the venue sees in the host', () => {
    expect(scoreCompatibility(potter, studio, 0.8, DEFAULT_WEIGHTS).score).toBe(100);
    // Two events earn 8 of 20, and a phone with no booking page 7 of 10.
    expect(scoreCompatibility(studio, potter, 0.8, DEFAULT_WEIGHTS).score).toBe(85);
    expect(factor('events', studio, potter)).toMatchObject({ points: 8, detail: '2' });
    expect(factor('contact', studio, potter)).toMatchObject({ points: 7, reason: 'CONTACT_ONLY' });
  });

  it('scales with the weights it is given', () => {
    const onlyEvents = { category: 0, proximity: 0, events: 100, pricing: 0, capacity: 0, contact: 0 };
    expect(scoreCompatibility(studio, potter, 0.8, onlyEvents).score).toBe(40);
  });
});

describe('category fit', () => {
  it.each([
    ['one shared category', { category_ids: ['c1'] }, { category_ids: ['c1', 'c9'] }, 18.8, 'CATEGORY_SAME'],
    ['only a shared topic', { category_ids: ['c1'], topics: ['art'] }, { category_ids: ['c9'], topics: ['art'] }, 15, 'CATEGORY_TOPIC'],
    ['only the same super category', { super_category_id: 's1' }, { super_category_id: 's1' }, 10, 'CATEGORY_SAME_SUPER'],
    ['a different super category', { super_category_id: 's1' }, { super_category_id: 's2' }, 0, 'CATEGORY_DIFFERENT'],
    ['different topics and no super category', { topics: ['art'] }, { topics: ['golf'] }, 0, 'CATEGORY_DIFFERENT'],
  ])('%s', (_case, anchor, target, points, reason) => {
    expect(factor('category', side('HOST', anchor), side('VENUE', target))).toMatchObject({ points, reason, verified: true });
  });

  it('is unknown while either side has no category at all', () => {
    expect(factor('category', side('HOST', { topics: ['art'] }), side('VENUE'))).toMatchObject({ points: 0, reason: 'CATEGORY_UNKNOWN', verified: false });
    expect(factor('category', side('HOST'), side('VENUE', { topics: ['art'] }))).toMatchObject({ reason: 'CATEGORY_UNKNOWN' });
  });

  it('lists each shared topic once', () => {
    expect(sharedTopics(side('HOST', { topics: ['art', 'art', 'golf'] }), side('VENUE', { topics: ['art'] }))).toEqual(['art']);
  });
});

describe('proximity', () => {
  const at = (km: number, precision: 'EXACT' | 'AREA' = 'EXACT') => factor('proximity', side('HOST', { precision: 'EXACT' }), side('VENUE', { precision }), km);

  it.each([
    [1, 20],
    [1.01, 17],
    [5, 14],
    [10, 10],
    [15, 7],
    [25, 4],
    [50, 2],
    [50.1, 0],
  ])('%d km earns %d of 20', (km, points) => {
    expect(at(km)).toMatchObject({ points, reason: 'DISTANCE_EXACT', detail: `${km.toFixed(1)} km` });
  });

  it('never gives an approximate distance the full share, and says it is approximate', () => {
    expect(at(0.2, 'AREA')).toMatchObject({ points: 14, reason: 'DISTANCE_APPROXIMATE' });
    expect(at(10, 'AREA')).toMatchObject({ points: 10, reason: 'DISTANCE_APPROXIMATE' });
    expect(factor('proximity', side('HOST', { precision: 'AREA' }), side('VENUE', { precision: 'EXACT' }), 0.2)).toMatchObject({
      reason: 'DISTANCE_APPROXIMATE',
    });
  });

  it('distance is symmetric: both directions earn the same for it', () => {
    expect(factor('proximity', potter, studio, 4)).toEqual(factor('proximity', studio, potter, 4));
  });
});

describe('past events', () => {
  it.each([
    [0, 0],
    [1, 8],
    [3, 12],
    [5, 16],
    [10, 20],
  ])('%d proven events earn %d of 20', (completed_events, points) => {
    expect(factor('events', side('HOST'), side('VENUE', { completed_events })).points).toBe(points);
  });
});

describe('pricing', () => {
  const venueAt = (session_cost: number) => side('VENUE', { session_cost });

  it.each([
    [5000, 15, 'PRICE_FITS'],
    [6250, 7.5, 'PRICE_CLOSE'],
    [6251, 0, 'PRICE_TOO_HIGH'],
  ])('a space at %d against a budget of 5000', (cost, points, reason) => {
    expect(factor('pricing', side('HOST', { budget_max: 5000 }), venueAt(cost))).toMatchObject({ points, reason, detail: `${cost} / 5000` });
  });

  it('reads the pair the same way round when the venue is the anchor', () => {
    expect(factor('pricing', venueAt(4000), side('COMMUNITY', { budget_max: 5000 }))).toMatchObject({ reason: 'PRICE_FITS', detail: '4000 / 5000' });
  });

  it('compares the price of a seat with the ticket when no session cost or budget is known', () => {
    expect(factor('pricing', side('HOST', { price_per_person: 800 }), side('VENUE', { price_per_person: 500 }))).toMatchObject({
      reason: 'PRICE_FITS',
      detail: '500 / 800',
    });
    expect(factor('pricing', side('HOST', { budget_max: 5000 }), side('VENUE', { price_per_person: 500 }))).toMatchObject({ reason: 'PRICE_UNKNOWN' });
    expect(factor('pricing', side('HOST', { price_per_person: 800 }), side('VENUE', { session_cost: 500 }))).toMatchObject({ reason: 'PRICE_UNKNOWN' });
  });

  it.each([
    [600, 15, 'PRICE_SIMILAR'],
    [1000, 7.5, 'PRICE_CLOSE'],
    [1001, 0, 'PRICE_FAR'],
  ])('a host selling at 400 beside a community selling at %d', (price, points, reason) => {
    expect(factor('pricing', side('HOST', { price_per_person: 400 }), side('COMMUNITY', { price_per_person: price }))).toMatchObject({ points, reason });
  });
});

describe('capacity', () => {
  it.each([
    ['holds the crowd', { size_max: 40, size_min: 10 }, 10, 'SIZE_FITS'],
    ['holds it with no stated minimum', { size_max: 40 }, 10, 'SIZE_FITS'],
    ['wants a bigger crowd', { size_max: 40, size_min: 35 }, 5, 'SIZE_BELOW_MINIMUM'],
    ['is too small', { size_max: 20 }, 0, 'SIZE_TOO_SMALL'],
    ['has no known size', {}, 0, 'SIZE_UNKNOWN'],
  ])('a venue that %s', (_case, venue, points, reason) => {
    expect(factor('capacity', side('HOST', { size_max: 30 }), side('VENUE', venue))).toMatchObject({ points, reason });
  });

  it('uses the smallest crowd when the largest is not known', () => {
    expect(factor('capacity', side('HOST', { size_min: 15 }), side('VENUE', { size_max: 20 }))).toMatchObject({ reason: 'SIZE_FITS', detail: '20 / 15' });
  });

  it('compares the crowds of a host and a community', () => {
    const host = side('HOST', { size_max: 30 });
    expect(factor('capacity', host, side('COMMUNITY', { size_max: 60 }))).toMatchObject({ points: 10, reason: 'SIZE_SIMILAR' });
    expect(factor('capacity', host, side('COMMUNITY', { size_max: 61 }))).toMatchObject({ points: 5, reason: 'SIZE_DIFFERENT' });
    expect(factor('capacity', host, side('COMMUNITY'))).toMatchObject({ points: 0, reason: 'SIZE_UNKNOWN', verified: false });
    expect(factor('capacity', side('COMMUNITY'), host)).toMatchObject({ reason: 'SIZE_UNKNOWN' });
  });
});

it('a booking page alone earns less than a phone or email', () => {
  expect(factor('contact', side('HOST'), side('VENUE', { has_booking: true }))).toMatchObject({ points: 4, reason: 'BOOKING_ONLY' });
});

describe('weightsProblem', () => {
  it('accepts whole weights that add up to 100', () => {
    expect(weightsProblem(DEFAULT_WEIGHTS)).toBeNull();
  });

  it('refuses fractions, negatives and any other total', () => {
    expect(weightsProblem({ ...DEFAULT_WEIGHTS, category: 24.5 })).toBe('Every weight must be a whole number from 0 to 100.');
    expect(weightsProblem({ ...DEFAULT_WEIGHTS, category: -5 })).toContain('whole number');
    expect(weightsProblem({ ...DEFAULT_WEIGHTS, category: 30 })).toBe('The weights must add up to 100 (they add up to 105).');
  });
});
