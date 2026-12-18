import { ACTOR, configOf, connection, entity, placed, quietWorld, relation } from '../fixtures.upper';
import { DEFAULT_WEIGHTS } from '../../strategic.constants';
import { StrategicSettingsModel } from '../../strategic.model';
import { loadProfile } from '../../strategic.profile';
import { meetsConfig, relationBetween, saveWeights, scorePair, scoringRules } from '../../strategic.score';

beforeEach(quietWorld);

describe('the compatibility weights', () => {
  it('start at the built-in ones, version 1', async () => {
    await expect(scoringRules()).resolves.toEqual({ weights: DEFAULT_WEIGHTS, weights_version: 1 });
  });

  it('are saved as a new version with who changed them', async () => {
    const weights = { category: 40, proximity: 20, events: 10, pricing: 10, capacity: 10, contact: 10 };
    await expect(saveWeights(weights, ACTOR)).resolves.toEqual({ weights, weights_version: 2 });
    expect((await StrategicSettingsModel.findOne({ key: 'default' }).lean())?.updated_by).toEqual(ACTOR);
  });

  it('are refused when they do not add up to 100, leaving the old ones in use', async () => {
    await expect(saveWeights({ ...DEFAULT_WEIGHTS, category: 24 }, ACTOR)).rejects.toMatchObject({ message: expect.stringContaining('add up to 100'), extensions: { code: 'BAD_USER_INPUT' } });
    await expect(scoringRules()).resolves.toEqual({ weights: DEFAULT_WEIGHTS, weights_version: 1 });
  });
});

describe('scorePair', () => {
  it('stores how each side sees the other, whichever of the two is the anchor', async () => {
    // Only the venue has proven events and a booking page, so it looks better than it is looked at.
    const event = { title: 'Clay night', state: 'COMPLETED', source_url: 'https://barn.in/', quote: 'Clay night was a hit' };
    const venue = await placed('VENUE', 'The Barn', 0, { topics: ['pottery'], facts: { events: [event, event, event], booking_links: ['https://barn.in/book'] } });
    const host = await placed('HOST', 'Meera', 1, { topics: ['pottery'] });
    const link = await connection(venue, host, 1);
    const [venueProfile, hostProfile, rules] = [await loadProfile(venue), await loadProfile(host), await scoringRules()];

    const fromHost = await scorePair(hostProfile, venueProfile, link, rules);
    const stored = await relation(venue, host);
    const fromVenue = await scorePair(venueProfile, hostProfile, link, rules);

    expect(fromHost.forward.score).toBeGreaterThan(fromVenue.forward.score);
    expect(fromHost.forward).toMatchObject({ rules_version: 1, weights_version: 1 });
    expect(stored.matching_topics).toEqual(['pottery']);
    const hostIsA = stored.a_id === String(host._id);
    expect((hostIsA ? stored.a_to_b : stored.b_to_a)?.score).toBe(fromHost.forward.score);
    expect((hostIsA ? stored.b_to_a : stored.a_to_b)?.score).toBe(fromVenue.forward.score);
    // Scored from the other side, the stored pair says the same thing.
    const again = await relation(venue, host);
    expect([again.a_to_b?.score, again.b_to_a?.score]).toEqual([stored.a_to_b?.score, stored.b_to_a?.score]);
  });

  it('counts an unknown distance as missing evidence, not as far away', async () => {
    const [venue, host] = [await entity('VENUE', 'The Barn'), await entity('HOST', 'Meera')];
    const { forward } = await scorePair(await loadProfile(venue), await loadProfile(host), await connection(venue, host, null), await scoringRules());
    expect(forward.breakdown.find((row) => row.factor === 'proximity')).toMatchObject({ points: 0, reason: 'LOCATION_UNKNOWN', verified: false });
    expect(meetsConfig(await loadProfile(host), forward.score, configOf({ min_compatibility_score: 1 }))).toBe(false);
  });
});

describe('relationBetween', () => {
  it('finds the one connection from either side', async () => {
    const [venue, host, other] = [await entity('VENUE', 'The Barn'), await entity('HOST', 'Meera'), await entity('HOST', 'Ravi')];
    const link = await connection(venue, host);
    expect((await relationBetween(venue, host))?._id).toEqual(link._id);
    expect((await relationBetween(host, venue))?._id).toEqual(link._id);
    await expect(relationBetween(venue, other)).resolves.toBeNull();
  });
});
