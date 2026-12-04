import { describe, expect, it } from 'vitest';
import { makeNearbyFilterSchema, nearbyFilterDefaults } from '../src/schemas';

/** The translator echoes the key and its vars, so each assertion names the message and the range it shows. */
const schema = makeNearbyFilterSchema((key, options) => `${key} ${JSON.stringify(options?.vars ?? {})}`);
const messages = (input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};
const RADIUS = 'discoverNearby.filter.radiusRange {"min":1,"max":25}';
const COUNT = 'discoverNearby.filter.countRange {"min":0,"max":100}';

describe('makeNearbyFilterSchema', () => {
  it('accepts the defaults and both ends of each range', () => {
    expect(schema.parse(nearbyFilterDefaults)).toEqual({ radius_km: 5, limit: 30 });
    expect(messages({ radius_km: 1, limit: 0 })).toEqual([]);
    expect(messages({ radius_km: 25, limit: 100 })).toEqual([]);
  });

  it('refuses a distance outside 1–25 km or not whole, naming the range', () => {
    expect(messages({ radius_km: 0, limit: 10 })).toEqual([RADIUS]);
    expect(messages({ radius_km: 26, limit: 10 })).toEqual([RADIUS]);
    expect(messages({ radius_km: 2.5, limit: 10 })).toEqual([RADIUS]);
  });

  it('refuses a pod count outside 0–100 or not whole, naming the range', () => {
    expect(messages({ radius_km: 5, limit: -1 })).toEqual([COUNT]);
    expect(messages({ radius_km: 5, limit: 101 })).toEqual([COUNT]);
    expect(messages({ radius_km: 5, limit: 1.5 })).toEqual([COUNT]);
  });
});
