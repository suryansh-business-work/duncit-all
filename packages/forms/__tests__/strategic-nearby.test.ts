import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import {
  NEARBY_EVERY_DAYS,
  NEARBY_RADIUS,
  NEARBY_TARGET,
  STRATEGIC_SHORTLIST_LIMITS,
  makeNearbyMapSchema,
  makeNearbySettingsSchema,
  makeStrategicShortlistSchema,
  nearbyMapDefaults,
  strategicShortlistDefaults,
} from '../src/schemas';

/** The key and its vars are echoed, so each assertion names the message shown. */
const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}(${Object.values(options.vars).join('-')})` : key);

const issuesOf = (schema: ZodType, values: unknown) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

const RADIUS_MESSAGE = `strategic.research.radiusRange(${NEARBY_RADIUS.min}-${NEARBY_RADIUS.max})`;

describe('makeNearbyMapSchema', () => {
  const values = { centre_key: 'crm:pin', radius_km: 5, types: ['VENUE'] };
  const issues = (over: Record<string, unknown>) => issuesOf(makeNearbyMapSchema(t), { ...values, ...over });

  it('takes one address, a radius and at least one type', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ types: ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'], radius_km: NEARBY_RADIUS.max })).toEqual([]);
    expect(issues({ radius_km: NEARBY_RADIUS.min })).toEqual([]);
  });

  it('needs an address to look around and somebody to look for', () => {
    expect(issues({ centre_key: '' })).toEqual(['centre_key:strategic.nearby.centre.required']);
    expect(issues({ types: [] })).toEqual(['types:strategic.research.lookRequired']);
    expect(issues({ types: ['ECOMM'] })).toHaveLength(1);
  });

  it('keeps the radius inside what the server accepts', () => {
    for (const radius_km of [0, NEARBY_RADIUS.min - 0.1, NEARBY_RADIUS.max + 0.1, Number.NaN, '5']) expect(issues({ radius_km })).toEqual([`radius_km:${RADIUS_MESSAGE}`]);
  });

  it('starts from the list as it stands, with no address for one never made', () => {
    const types = ['HOST', 'VENUE'] as const;
    expect(nearbyMapDefaults({ centre: { key: 'event:1' }, radius_km: 8, types })).toEqual({ centre_key: 'event:1', radius_km: 8, types: ['HOST', 'VENUE'] });
    expect(nearbyMapDefaults({ centre: null, radius_km: 5, types }).centre_key).toBe('');
    expect(nearbyMapDefaults({ radius_km: 5, types }).types).not.toBe(types);
  });
});

describe('makeNearbySettingsSchema', () => {
  const values = { auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5, target_hosts: 3, target_venues: 3, target_users: 100 };
  const issues = (over: Record<string, unknown>) => issuesOf(makeNearbySettingsSchema(t), { ...values, ...over });

  it('takes whole days within the limits, ends included, and a 24-hour time', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ every_days: NEARBY_EVERY_DAYS.min, run_time: '23:59', auto_refresh: false })).toEqual([]);
    expect(issues({ every_days: NEARBY_EVERY_DAYS.max, run_time: '00:00' })).toEqual([]);
  });

  it('refuses no days, part of a day, too many days, and a time that does not exist', () => {
    for (const every_days of [0, 91, Number.NaN]) expect(issues({ every_days })).toEqual(['every_days:strategic.nearby.settings.everyRange(1-90)']);
    expect(issues({ every_days: 1.5 })).toEqual(['every_days:strategic.nearby.settings.everyRange(1-90)']);
    for (const run_time of ['', '24:00', '6:00']) expect(issues({ run_time })).toEqual(['run_time:strategic.nearby.settings.timeRequired']);
    expect(issues({ default_radius_km: 51 })).toEqual([`default_radius_km:${RADIUS_MESSAGE}`]);
  });
});

describe('the readiness targets', () => {
  const values = { auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5, target_hosts: 3, target_venues: 3, target_users: 100 };
  const range = `strategic.nearby.settings.targetRange(${NEARBY_TARGET.min}-${NEARBY_TARGET.max})`;

  it.each(['target_hosts', 'target_venues', 'target_users'])('takes a whole %s within the limits, ends included', (field) => {
    for (const value of [NEARBY_TARGET.min, NEARBY_TARGET.max]) expect(issuesOf(makeNearbySettingsSchema(t), { ...values, [field]: value })).toEqual([]);
    for (const value of [0, NEARBY_TARGET.max + 1, 1.5, Number.NaN]) expect(issuesOf(makeNearbySettingsSchema(t), { ...values, [field]: value })).toEqual([`${field}:${range}`]);
  });
});

describe('makeStrategicShortlistSchema', () => {
  const issues = (over: Record<string, unknown>) => issuesOf(makeStrategicShortlistSchema(t), { name: 'July shortlist', note: '', ...over });

  it('needs a name that is more than spaces, and trims both', () => {
    expect(issuesOf(makeStrategicShortlistSchema(t), strategicShortlistDefaults)).toEqual(['name:strategic.shortlist.nameRequired']);
    expect(issues({ name: '   ' })).toEqual(['name:strategic.shortlist.nameRequired']);
    expect(makeStrategicShortlistSchema(t).parse({ name: ' Best ', note: ' Call first ' })).toEqual({ name: 'Best', note: 'Call first' });
  });

  it('caps the name and the note where the server does', () => {
    const { name, note } = STRATEGIC_SHORTLIST_LIMITS;
    expect(issues({ name: 'a'.repeat(name), note: 'b'.repeat(note) })).toEqual([]);
    expect(issues({ name: 'a'.repeat(name + 1) })).toEqual(['name:strategic.shortlist.nameLong(120)']);
    expect(issues({ note: 'b'.repeat(note + 1) })).toEqual(['note:strategic.shortlist.noteLong(1000)']);
  });
});
