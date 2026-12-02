import { Types } from 'mongoose';
import { DATA_TYPE_BY_KEY, type ClickstreamDataType } from '../../data/clickstreamDataTypes';
import { deletionSpecSchema, describeScope, matchFor, timeWindow, type DeletionSpec } from '../../data/clickstreamDeletion.scope';

/** What a bulk deletion covers: the time window in the person's zone, who, and the exact match per data type. */

const NOW = new Date('2026-12-02T10:00:00Z');
const DAY = 24 * 3_600_000;
const PERSON = new Types.ObjectId().toHexString();

const spec = (raw: Record<string, unknown>): DeletionSpec => deletionSpecSchema.parse({ data_types: ['raw_clickstream'], ...raw });
const typeOf = (key: string): ClickstreamDataType => {
  const type = DATA_TYPE_BY_KEY.get(key);
  if (!type) throw new Error(`No data type ${key}`);
  return type;
};
const issuesOf = (raw: Record<string, unknown>) =>
  (deletionSpecSchema.safeParse({ data_types: ['raw_clickstream'], ...raw }).error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

describe('deletionSpecSchema', () => {
  it('reads days in Asia/Kolkata unless told otherwise', () => {
    expect(spec({ condition: 'ALL_MATCHING' }).timezone).toBe('Asia/Kolkata');
  });

  it.each([
    [{ condition: 'BEFORE' }, 'date: Pick the date'],
    [{ condition: 'AFTER' }, 'date: Pick the date'],
    [{ condition: 'ON_DATE' }, 'date: Pick the date'],
    [{ condition: 'OLDER_THAN' }, 'older_than_days: Say how many days'],
    [{ condition: 'SELECTED_RECORDS' }, 'record_ids: Pick the records'],
    [{ condition: 'SELECTED_RECORDS', record_ids: [] }, 'record_ids: Pick the records'],
    [{ condition: 'SELECTED_SESSIONS' }, 'session_ids: Pick the sessions'],
    [{ condition: 'USER' }, 'user_id: Pick the person'],
  ])('asks for what %j needs', (raw, issue) => {
    expect(issuesOf(raw)).toEqual([issue]);
  });

  it('asks for both days of a range, in order', () => {
    expect(issuesOf({ condition: 'BETWEEN', from: '2026-03-01' })).toEqual(['to: Pick the last day']);
    expect(issuesOf({ condition: 'BETWEEN', from: '2026-03-05', to: '2026-03-01' })).toEqual(['to: The last day must not be before the first']);
    expect(issuesOf({ condition: 'BETWEEN', from: '2026-03-01', to: '2026-03-01' })).toEqual([]);
  });

  it('allows selected records on event data types only', () => {
    const records = { condition: 'SELECTED_RECORDS', record_ids: [PERSON] };
    expect(issuesOf({ ...records, data_types: ['raw_clickstream', 'basic_events', 'performance_logs'] })).toEqual([]);
    expect(issuesOf({ ...records, data_types: ['raw_clickstream', 'session_metadata'] })).toEqual(['data_types: Selected records are events: pick event data types only']);
  });

  it('refuses unknown data types, malformed days and ids, and unknown fields', () => {
    expect(deletionSpecSchema.safeParse({ data_types: ['payments'], condition: 'ALL_MATCHING' }).success).toBe(false);
    expect(deletionSpecSchema.safeParse({ data_types: [], condition: 'ALL_MATCHING' }).success).toBe(false);
    expect(issuesOf({ condition: 'BEFORE', date: '2026/03/10' })).toContain('date: Use YYYY-MM-DD');
    expect(deletionSpecSchema.safeParse({ data_types: ['raw_clickstream'], condition: 'USER', user_id: 'priya' }).success).toBe(false);
    expect(deletionSpecSchema.safeParse({ data_types: ['raw_clickstream'], condition: 'ALL_MATCHING', drop_users: true }).success).toBe(false);
  });
});

describe('timeWindow', () => {
  it('turns calendar days into instants in the zone', () => {
    expect(timeWindow(spec({ condition: 'BEFORE', date: '2026-03-10' }), NOW)).toEqual({ from: null, to: new Date('2026-03-09T18:30:00Z') });
    expect(timeWindow(spec({ condition: 'AFTER', date: '2026-03-10' }), NOW)).toEqual({ from: new Date('2026-03-10T18:30:00Z'), to: null });
    expect(timeWindow(spec({ condition: 'ON_DATE', date: '2026-03-10' }), NOW)).toEqual({
      from: new Date('2026-03-09T18:30:00Z'),
      to: new Date('2026-03-10T18:30:00Z'),
    });
    expect(timeWindow(spec({ condition: 'BETWEEN', from: '2026-03-01', to: '2026-03-03', timezone: 'UTC' }), NOW)).toEqual({
      from: new Date('2026-03-01T00:00:00Z'),
      to: new Date('2026-03-04T00:00:00Z'),
    });
  });

  it('follows the zone’s own offset, daylight saving included', () => {
    expect(timeWindow(spec({ condition: 'BEFORE', date: '2026-07-01', timezone: 'America/New_York' }), NOW).to).toEqual(new Date('2026-07-01T04:00:00Z'));
    expect(timeWindow(spec({ condition: 'BEFORE', date: '2026-01-15', timezone: 'America/New_York' }), NOW).to).toEqual(new Date('2026-01-15T05:00:00Z'));
  });

  it('counts OLDER_THAN back from now', () => {
    expect(timeWindow(spec({ condition: 'OLDER_THAN', older_than_days: 30 }), NOW)).toEqual({ from: null, to: new Date(NOW.getTime() - 30 * DAY) });
  });

  it.each(['ALL_MATCHING', 'USER', 'SELECTED_SESSIONS', 'SELECTED_RECORDS'])('leaves %s open at both ends', (condition) => {
    const raw = { condition, user_id: PERSON, session_ids: ['s1'], record_ids: [PERSON] };
    expect(timeWindow(spec(raw), NOW)).toEqual({ from: null, to: null });
  });
});

describe('matchFor', () => {
  it('narrows an event type by its class, the window, the person and the event filters', () => {
    const match = matchFor(
      typeOf('raw_clickstream'),
      spec({ condition: 'BEFORE', date: '2026-03-10', user_id: PERSON, platform: 'android', app_version: '1.2.0', screen_name: 'Home', component_id: 'btn', event_names: ['element_tap'] }),
      NOW
    );
    expect(match).toEqual({
      $and: [
        { data_class: 'RAW' },
        { occurred_at: { $lt: new Date('2026-03-09T18:30:00Z') } },
        { user_id: new Types.ObjectId(PERSON), platform: 'android' },
        { app_version: '1.2.0', screen_name: 'Home', element_id: 'btn', event_name: { $in: ['element_tap'] } },
      ],
    });
  });

  it('matches selected records by id', () => {
    const match = matchFor(typeOf('basic_events'), spec({ data_types: ['basic_events'], condition: 'SELECTED_RECORDS', record_ids: [PERSON] }), NOW);
    expect(match?.$and).toContainEqual({ _id: { $in: [new Types.ObjectId(PERSON)] } });
  });

  it('skips aggregates whenever a person or sessions are named', () => {
    for (const raw of [{ condition: 'USER', user_id: PERSON }, { condition: 'SELECTED_SESSIONS', session_ids: ['s1'] }, { condition: 'OLDER_THAN', older_than_days: 3, user_id: PERSON }]) {
      expect(matchFor(typeOf('heatmap_aggregates'), spec(raw), NOW)).toBeNull();
      expect(matchFor(typeOf('daily_summaries'), spec(raw), NOW)).toBeNull();
      expect(matchFor(typeOf('raw_clickstream'), spec(raw), NOW)).not.toBeNull();
    }
  });

  it.each(['session_metadata', 'heatmap_aggregates', 'daily_summaries', 'screen_recordings'])(
    'matches %s whole when nothing narrows it (never an empty $and, which Mongo refuses)',
    (key) => {
      expect(matchFor(typeOf(key), spec({ data_types: [key], condition: 'ALL_MATCHING' }), NOW)).toEqual({});
    }
  );

  it('keeps an event type’s own class as its only narrowing when nothing else narrows it', () => {
    expect(matchFor(typeOf('raw_clickstream'), spec({ condition: 'ALL_MATCHING' }), NOW)).toEqual({ $and: [{ data_class: 'RAW' }] });
  });

  it('compares calendar-day aggregates by their YYYY-MM-DD string, and applies the platform to them', () => {
    const match = matchFor(typeOf('heatmap_aggregates'), spec({ condition: 'BETWEEN', from: '2026-03-01', to: '2026-03-03', timezone: 'UTC', platform: 'ios' }), NOW);
    expect(match).toEqual({ $and: [{ date: { $gte: '2026-03-01', $lt: '2026-03-04' } }, { platform: 'ios' }] });
  });

  it('leaves event-only filters off types that are not events, and the recording trigger off everything but recordings', () => {
    const narrowed = spec({ condition: 'SELECTED_SESSIONS', session_ids: ['s1', 's2'], screen_name: 'Home', recording_trigger: 'ERROR' });
    expect(matchFor(typeOf('session_metadata'), narrowed, NOW)).toEqual({ $and: [{ session_id: { $in: ['s1', 's2'] } }] });
    expect(matchFor(typeOf('screen_recordings'), narrowed, NOW)).toEqual({ $and: [{ session_id: { $in: ['s1', 's2'] }, trigger: 'ERROR' }] });
  });
});

describe('describeScope', () => {
  it('says what is deleted, until when, and in which zone', () => {
    expect(describeScope(spec({ condition: 'BEFORE', date: '2026-03-10' }), NOW)).toBe(
      'Delete raw_clickstream until 2026-03-09T18:30:00.000Z (exclusive) — days read in Asia/Kolkata.'
    );
  });

  it('names the person, sessions, records and every narrowing', () => {
    const text = describeScope(
      spec({
        data_types: ['raw_clickstream', 'basic_events'], condition: 'ON_DATE', date: '2026-03-10', timezone: 'UTC', user_id: PERSON, session_ids: ['s1', 's2'],
        platform: 'android', app_version: '1.2', screen_name: 'Home', component_id: 'btn', event_names: ['a_b', 'c_d'],
      }),
      NOW
    );
    expect(text).toBe(
      `Delete raw_clickstream, basic_events from 2026-03-10T00:00:00.000Z until 2026-03-11T00:00:00.000Z (exclusive), of person ${PERSON}, in 2 session(s), platform android, version 1.2, screen Home, component btn, events a_b, c_d — days read in UTC.`
    );
  });

  it('reads an open window as at any time, and counts selected records', () => {
    expect(describeScope(spec({ condition: 'SELECTED_RECORDS', record_ids: [PERSON, PERSON] }), NOW)).toBe(
      'Delete raw_clickstream at any time, 2 selected record(s) — days read in Asia/Kolkata.'
    );
  });
});
