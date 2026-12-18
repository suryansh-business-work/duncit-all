import { bareEntity, bareProfile, compatibility, configOf } from '../fixtures.upper';
import { meetsConfig, scoreFrom } from '../../strategic.score';
import type { StrategicProfile } from '../../strategic.profile';

const venueWith = (facts: Record<string, unknown>) => bareProfile({ entity: bareEntity({ facts: { events: [], booking_links: [], ...facts } }) });
const hostWith = (facts: Record<string, unknown>) => bareProfile({ entity: bareEntity({ entity_type: 'HOST', facts: { events: [], booking_links: [], ...facts } }) });

describe('scoreFrom', () => {
  const relation = { a_id: 'aaa', a_to_b: compatibility(80), b_to_a: compatibility(35) };

  it('reads the direction the anchor is looking in', () => {
    expect(scoreFrom(relation, 'aaa')?.score).toBe(80);
    expect(scoreFrom(relation, 'bbb')?.score).toBe(35);
  });

  it('is null for a connection nobody has scored', () => {
    expect(scoreFrom({ a_id: 'aaa' }, 'aaa')).toBeNull();
    expect(scoreFrom({ a_id: 'aaa', a_to_b: null, b_to_a: null }, 'bbb')).toBeNull();
  });
});

describe('meetsConfig', () => {
  it('keeps every target when the research set no limits', () => {
    expect(meetsConfig(bareProfile(), 0, configOf())).toBe(true);
  });

  it('holds a target to the smallest quality score, and an unscored one never reaches it', () => {
    const config = configOf({ min_quality_score: 50 });
    const withScore = (quality_score: number | null) => bareProfile({ entity: bareEntity({ quality_score }) });
    expect(meetsConfig(withScore(50), 0, config)).toBe(true);
    expect(meetsConfig(withScore(49), 0, config)).toBe(false);
    expect(meetsConfig(withScore(null), 0, config)).toBe(false);
    expect(meetsConfig(withScore(null), 0, configOf({ min_quality_score: 0 }))).toBe(false);
  });

  it('holds a pair to the smallest compatibility score, the limit itself included', () => {
    const config = configOf({ min_compatibility_score: 60 });
    expect(meetsConfig(bareProfile(), 60, config)).toBe(true);
    expect(meetsConfig(bareProfile(), 59, config)).toBe(false);
  });

  it('asks for a contact or a proven event only when told to', () => {
    const reachable = bareProfile({ candidate: { phones: ['9811122233'], emails: [] } as unknown as StrategicProfile['candidate'] });
    expect(meetsConfig(bareProfile(), 0, configOf({ require_contact: true }))).toBe(false);
    expect(meetsConfig(reachable, 0, configOf({ require_contact: true }))).toBe(true);

    const event = { title: 'Clay night', date: null, place: '', price: null, source_url: '', quote: '' };
    expect(meetsConfig(hostWith({ events: [{ ...event, state: 'UNCONFIRMED' }] }), 0, configOf({ require_events: true }))).toBe(false);
    expect(meetsConfig(hostWith({ events: [{ ...event, state: 'COMPLETED' }] }), 0, configOf({ require_events: true }))).toBe(true);
  });

  it('checks the capacity of venues only, and never throws out one whose capacity nobody stated', () => {
    const config = configOf({ min_capacity: 20, max_capacity: 60 });
    expect(meetsConfig(venueWith({ capacity_max: 19 }), 0, config)).toBe(false);
    expect(meetsConfig(venueWith({ capacity_max: 20 }), 0, config)).toBe(true);
    expect(meetsConfig(venueWith({ capacity_max: 60 }), 0, config)).toBe(true);
    expect(meetsConfig(venueWith({ capacity_max: 61 }), 0, config)).toBe(false);
    expect(meetsConfig(venueWith({}), 0, config)).toBe(true);
    expect(meetsConfig(hostWith({ capacity_max: 500 }), 0, config)).toBe(true);
  });

  it('compares the highest price with what that kind charges', () => {
    const config = configOf({ max_price: 1000 });
    expect(meetsConfig(venueWith({ per_person_price: 1001, hourly_charge: 10 }), 0, config)).toBe(false);
    expect(meetsConfig(venueWith({ per_person_price: 1000 }), 0, config)).toBe(true);
    expect(meetsConfig(venueWith({ hourly_charge: 1500 }), 0, config)).toBe(false);
    expect(meetsConfig(hostWith({ avg_ticket_price: 1001 }), 0, config)).toBe(false);
    expect(meetsConfig(hostWith({ avg_ticket_price: 999 }), 0, config)).toBe(true);
    expect(meetsConfig(hostWith({}), 0, config)).toBe(true);
  });
});
