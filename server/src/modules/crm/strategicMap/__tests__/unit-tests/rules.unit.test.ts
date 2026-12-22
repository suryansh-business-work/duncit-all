import { instagramAddresses } from '../../strategicMap.centres';
import { checkedFind, checkedSettings } from '../../strategicMap.config';
import { MAP_LIMITS, NEARBY_TYPES } from '../../strategicMap.constants';
import { cityKey } from '../../strategicMap.geocode';
import { tokensIn } from '../../strategicMap.import';
import { withoutDuplicates, type Identified } from '../../strategicMap.identity';
import { routeKey } from '../../strategicMap.refresh';
import { RULE_FACTORS, RULE_WEIGHTS, ruleScore, type Standing } from '../../strategicMap.score';
import { runAt } from '../../strategicMap.settings';
import type { SideFacts } from '@modules/crm/strategic/strategic.compatibility';
import { post, profileOf } from '../fixtures';

/** Every rule that needs no database: scoring, checking, reading text and telling two records apart. */

const ID = '64b7f0c2a1e4c9d3f0a1b2c3';

const side = (over: Partial<SideFacts> = {}): SideFacts => ({
  type: 'HOST',
  super_category_id: 'arts',
  category_ids: ['craft', 'pottery'],
  topics: ['pottery'],
  completed_events: 0,
  precision: 'EXACT',
  price_per_person: null,
  session_cost: null,
  budget_max: null,
  size_min: null,
  size_max: null,
  has_contact: true,
  has_booking: false,
  ...over,
});
const standing = (over: Partial<Standing> = {}): Standing => ({ quality_score: null, onboarding_status: 'NOT_ONBOARDED', outcome: null, ...over });
const factor = (result: ReturnType<typeof ruleScore>, name: string) => result.breakdown.find((row) => row.factor === name);

describe('the compatibility rules', () => {
  it('are worth 100 together', () => {
    expect(Object.values(RULE_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(100);
  });

  it('give the same pair the same score every time, and a reason for every point', () => {
    const score = () => ruleScore(side(), side({ type: 'VENUE', size_max: 40 }), 1.2, standing({ quality_score: 72, outcome: 'OPEN' }));
    expect(score()).toEqual(score());
    expect(score().breakdown.map((row) => row.factor)).toEqual(RULE_FACTORS);
    for (const row of score().breakdown) {
      expect(row.reason).not.toBe('');
      expect(row.points).toBeLessThanOrEqual(row.max);
    }
  });

  it('put the nearer of two equal records first', () => {
    const at = (km: number) => ruleScore(side(), side({ type: 'VENUE' }), km, standing()).score;
    expect(at(0.5)).toBeGreaterThan(at(8));
  });

  it('turn the quality score into its share, kept between 0 and 100', () => {
    const quality = (quality_score: number | null) => factor(ruleScore(side(), side(), 1, standing({ quality_score })), 'quality');
    expect(quality(60)).toMatchObject({ points: 9, reason: 'QUALITY_SCORED', detail: '60', verified: true });
    expect(quality(140)).toMatchObject({ points: 15 });
    expect(quality(-5)).toMatchObject({ points: 0 });
    expect(quality(null)).toMatchObject({ points: 0, reason: 'QUALITY_UNKNOWN', verified: false });
  });

  it.each([
    ['ONBOARDED', 5],
    ['IN_PROGRESS', 3],
    ['NOT_ONBOARDED', 1],
  ] as const)('give %s %d points', (onboarding_status, points) => {
    expect(factor(ruleScore(side(), side(), 1, standing({ onboarding_status })), 'onboarding')).toMatchObject({ points, reason: onboarding_status });
  });

  it.each([
    ['WON', 5, true],
    ['OPEN', 3, true],
    ['LOST', 0, true],
    [null, 0, false],
  ] as const)('read a %s stage as %d points', (outcome, points, verified) => {
    expect(factor(ruleScore(side(), side(), 1, standing({ outcome })), 'crm_status')).toMatchObject({ points, verified, reason: `STAGE_${outcome ?? 'NONE'}` });
  });
});

describe('what a mapping may be asked for', () => {
  it('takes a centre, a radius, types in one order and categories', () => {
    expect(checkedFind({ anchor_id: ID, centre_key: ' crm-pin ', radius_km: 12.5, types: ['VENUE', 'HOST', 'VENUE'], category_ids: [ID] })).toEqual({
      anchor_id: ID,
      centre_key: 'crm-pin',
      radius_km: 12.5,
      types: ['HOST', 'VENUE'],
      category_ids: [ID],
    });
    expect(checkedFind({ anchor_id: ID, radius_km: null })).toEqual({ anchor_id: ID, radius_km: null });
  });

  it.each([
    ['an id that is not one', { anchor_id: 'drishti' }, 'Duncit id'],
    ['a radius under half a kilometre', { anchor_id: ID, radius_km: 0.4 }, 'radius_km'],
    ['a radius over 50 km', { anchor_id: ID, radius_km: 51 }, 'radius_km'],
    ['no type at all', { anchor_id: ID, types: [] }, 'pick at least one'],
    ['a seller as a result', { anchor_id: ID, types: ['ECOMM'] }, 'types'],
    ['a category that is not an id', { anchor_id: ID, category_ids: ['art'] }, 'Duncit id'],
    ['more categories than allowed', { anchor_id: ID, category_ids: Array.from({ length: MAP_LIMITS.categories + 1 }, () => ID) }, 'category_ids'],
    ['an empty address key', { anchor_id: ID, centre_key: ' ' }, 'centre_key'],
    ['anything it does not know', { anchor_id: ID, lat: 19, lng: 72 }, 'lat'],
  ])('refuses %s', (_what, input, named) => {
    expect(() => checkedFind(input)).toThrow(named);
  });

  const settings = { auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5 };

  it('takes a rhythm of 1 to 90 days at any minute of the day', () => {
    expect(checkedSettings(settings)).toEqual(settings);
    expect(checkedSettings({ ...settings, every_days: 90, run_time: '23:59', default_radius_km: 0.5 })).toMatchObject({ every_days: 90, run_time: '23:59' });
  });

  it.each([
    [{ every_days: 0 }, 'every_days'],
    [{ every_days: 91 }, 'every_days'],
    [{ every_days: 1.5 }, 'every_days'],
    [{ run_time: '24:00' }, 'must be a time'],
    [{ run_time: '6:00' }, 'must be a time'],
    [{ default_radius_km: 0 }, 'default_radius_km'],
  ])('refuses %o', (over, named) => {
    expect(() => checkedSettings({ ...settings, ...over })).toThrow(named);
  });
});

describe('when the next run is', () => {
  const from = new Date('2026-12-19T03:00:00.000Z'); // 08:30 in Kolkata

  it('is so many days on, at the time asked for in the time zone of the app', () => {
    expect(runAt(from, 2, '06:00').toISOString()).toBe('2026-12-21T00:30:00.000Z');
    expect(runAt(from, 7, '23:15').toISOString()).toBe('2026-12-26T17:45:00.000Z');
  });

  it('is today when that time is still to come, and tomorrow when it has passed', () => {
    expect(runAt(from, 0, '09:00').toISOString()).toBe('2026-12-19T03:30:00.000Z');
    expect(runAt(from, 0, '06:00').toISOString()).toBe('2026-12-20T00:30:00.000Z');
  });
});

describe('the addresses an Instagram profile names', () => {
  const biography = 'Art evenings\n📍 Studio 5, Versova, Mumbai';

  it('are its bio, then its posts newest first, each once with how many name it', () => {
    const media = [
      post('📍 Brew Yard, Bandra, Mumbai', { timestamp: '2026-10-01T10:00:00.000Z' }),
      post('📍 Doolally Taproom, Andheri', { timestamp: '2026-11-20T10:00:00.000Z', permalink: 'https://www.instagram.com/p/new/' }),
      post('Venue: doolally taproom,  andheri', { timestamp: '2026-09-01T10:00:00.000Z' }),
      post('Just a picture'),
      post('📍 Attic Space, Juhu', { timestamp: null }),
    ];
    const found = instagramAddresses({ ...profileOf({ media }), profile: { biography } as never });
    expect(found.map(({ source, address, uses }) => [source, address, uses])).toEqual([
      ['INSTAGRAM_BIO', 'Studio 5, Versova, Mumbai', 1],
      ['INSTAGRAM_POST', 'Doolally Taproom, Andheri', 2],
      ['INSTAGRAM_POST', 'Brew Yard, Bandra, Mumbai', 1],
      ['INSTAGRAM_POST', 'Attic Space, Juhu', 1],
    ]);
    expect(found[0]).toMatchObject({ source_url: 'https://www.instagram.com/drishti.makes/', last_used_at: null, label: '@drishti.makes' });
    expect(found[1]).toMatchObject({ source_url: 'https://www.instagram.com/p/new/', last_used_at: new Date('2026-11-20T10:00:00.000Z') });
    expect(found[3].last_used_at).toBeNull();
  });

  it('keep their key when the same address is written differently, and stop at the limit', () => {
    const keyOf = (caption: string) => instagramAddresses({ ...profileOf({ media: [post(caption)] }), profile: null })[0].key;
    expect(keyOf('📍 Doolally Taproom, Andheri')).toBe(keyOf('Venue: DOOLALLY taproom - Andheri'));
    const media = Array.from({ length: 30 }, (_row, index) => post(`📍 Hall ${index}, Andheri West`));
    expect(instagramAddresses({ ...profileOf({ media }), profile: null })).toHaveLength(MAP_LIMITS.instagramAddresses);
  });
});

describe('what a PDF names', () => {
  it('is every reference, phone, email and account in it, once', () => {
    const found = tokensIn(`Meera\nRef: ${ID.toUpperCase()}\nRef: ${ID}\n+91 98111 22233, 9811122233\nMEERA@clay.in\ninstagram.com/ClayStudio/ and @clay.mumbai.\ninstagram.com/reel/abc\n\n`);
    expect(found).toMatchObject({ ids: [ID], handles: ['claystudio', 'clay.mumbai'] });
    expect(found.phones).toHaveLength(1);
    expect(found.emails.map((email) => email.toLowerCase())).toEqual(['meera@clay.in']);
    expect(found.lines[0]).toBe('Meera');
  });

  it('leaves the dots of the sentence off an account, however many there are', () => {
    expect(tokensIn('@clay.mumbai... and @plain').handles).toEqual(['clay.mumbai', 'plain']);
    expect(tokensIn('see instagram.com/claystudio.. now').handles).toEqual(['claystudio']);
  });

  it('never reads a phone out of a reference, or an account out of an email', () => {
    expect(tokensIn('Ref: 981112223398111222339811')).toMatchObject({ ids: ['981112223398111222339811'], phones: [] });
    expect(tokensIn('desk@brewyard.in').handles).toEqual([]);
  });

  it('is nothing for a page of plain words', () => {
    expect(tokensIn('Notes from the meeting')).toEqual({ ids: [], phones: [], emails: [], handles: [], lines: ['Notes from the meeting'] });
  });
});

describe('telling records apart', () => {
  const record = (id: string, keys: string[], over: Partial<Identified> = {}): Identified => ({ id, partner_id: null, keys: new Set(keys), point: { lat: 19.13, lng: 72.82 }, precision: 'EXACT', ...over });
  const groups = (...records: Identified[]) => withoutDuplicates(records).map(({ kept, same }) => [kept.id, ...same.map((row) => row.id)]);

  it('makes one of the records that share a phone or an email, also through a third', () => {
    expect(groups(record('a', ['phone:1']), record('b', ['phone:1', 'email:x']), record('c', ['email:x']), record('d', ['phone:2']))).toEqual([['a', 'b', 'c'], ['d']]);
  });

  it('lets the onboarded partner speak for the business', () => {
    expect(groups(record('a', ['phone:1']), record('z', ['phone:1'], { partner_id: 'p' }))).toEqual([['z', 'a']]);
  });

  it('keeps two exact addresses of one Instagram account apart, and joins them when either is only roughly known', () => {
    const far = { lat: 19.2, lng: 72.82 };
    expect(groups(record('a', ['instagram:x']), record('b', ['instagram:x'], { point: far }))).toEqual([['a'], ['b']]);
    expect(groups(record('a', ['instagram:x']), record('b', ['instagram:x'], { point: far, precision: 'AREA' }))).toEqual([['a', 'b']]);
    expect(groups(record('a', ['instagram:x']), record('b', ['instagram:x']))).toEqual([['a', 'b']]);
  });
});

it('knows a city by its old and its new name', () => {
  expect([cityKey('Bombay'), cityKey(' Mumbai '), cityKey('Pune')]).toEqual(['mumbai', 'mumbai', 'pune']);
});

it('names a route by both of its ends, so a moved centre is measured again', () => {
  const [one, two] = [{ lat: 19.1, lng: 72.8 }, { lat: 19.2, lng: 72.9 }];
  expect(routeKey(one, two)).not.toBe(routeKey(two, one));
  expect(routeKey(one, two)).toBe('19.10000,72.80000,19.20000,72.90000');
});

it('lists hosts, venues, creators and communities, and never a seller', () => {
  expect(NEARBY_TYPES).toEqual(['HOST', 'VENUE', 'CREATOR', 'COMMUNITY']);
});
