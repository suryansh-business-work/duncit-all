jest.mock('../../appSession.model', () => ({ AppSessionModel: { bulkWrite: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.record', () => ({ recordInstalls: jest.fn() }));

import { Types } from 'mongoose';
import { AppSessionModel } from '../../appSession.model';
import { recordInstalls } from '../../appDownloads/appInstall.record';
import { FOREGROUND_CAP_MS, foregroundOf, rollUpSessions, sessionDeltas, sessionUpdate, type RollupEvent } from '../../appSession.rollup';

const member = new Types.ObjectId();

const event = (over: Partial<RollupEvent>): RollupEvent => ({
  session_id: 's1',
  device_id: 'd1',
  user_id: null,
  event_name: 'element_click',
  platform: 'android',
  app_version: '1.0.0',
  os_version: '15',
  device_type: 'phone',
  screen_name: '',
  occurred_at: new Date('2026-10-31T10:00:00Z'),
  ...over,
});

describe('sessionDeltas', () => {
  it('folds a batch into each session: span, counts, entry and exit screens', () => {
    const [delta] = sessionDeltas([
      event({ event_name: 'screen_view', screen_name: 'Explore', occurred_at: new Date('2026-10-31T10:05:00Z') }),
      event({ event_name: 'app_open', occurred_at: new Date('2026-10-31T10:00:00Z') }),
      event({ event_name: 'screen_view', screen_name: 'Home', occurred_at: new Date('2026-10-31T10:01:00Z') }),
      event({ event_name: 'element_click', occurred_at: new Date('2026-10-31T10:06:00Z') }),
    ]);
    expect(delta).toMatchObject({
      session_id: 's1',
      first: new Date('2026-10-31T10:00:00Z'),
      last: new Date('2026-10-31T10:06:00Z'),
      events: 4,
      screen_views: 2,
      clicks: 1,
      entry: { screen: 'Home', at: new Date('2026-10-31T10:01:00Z') },
      exit: { screen: 'Explore', at: new Date('2026-10-31T10:05:00Z') },
    });
  });

  it('gives the session to the member who signed in during it, and keeps known values over blanks', () => {
    const [delta] = sessionDeltas([
      event({ user_id: null, app_version: '1.0.0' }),
      event({ user_id: member, app_version: '' }),
      event({ user_id: null, platform: '' }),
    ]);
    expect(delta.user_id).toBe(member);
    expect(delta.app_version).toBe('1.0.0');
    expect(delta.platform).toBe('android');
  });

  it('keeps sessions apart, and leaves out events with no session', () => {
    const deltas = sessionDeltas([event({ session_id: 's1' }), event({ session_id: 's2' }), event({ session_id: '' })]);
    expect(deltas.map((delta) => delta.session_id)).toEqual(['s1', 's2']);
  });

  it('counts errors (crash, render error, network failure) and frustration signals for Session Explorer', () => {
    const [delta] = sessionDeltas([
      event({ event_name: 'app_crash' }),
      event({ event_name: 'render_error' }),
      event({ event_name: 'network_failure' }),
      event({ event_name: 'rage_click' }),
      event({ event_name: 'dead_click' }),
      event({ event_name: 'excessive_back' }),
      event({ event_name: 'screen_load' }),
      event({ event_name: 'element_click' }),
    ]);
    expect(delta).toMatchObject({ events: 8, errors: 3, frustrations: 3, clicks: 1 });
  });

  it('adds the foreground time screen views and backgrounds close, each stretch capped at the session timeout', () => {
    const [delta] = sessionDeltas([
      event({ event_name: 'screen_view', screen_name: 'Home', duration_ms: null }),
      event({ event_name: 'screen_view', screen_name: 'Explore', duration_ms: 40_000 }),
      event({ event_name: 'app_background', duration_ms: 20_000 }),
      event({ event_name: 'screen_view', screen_name: 'Pod', duration_ms: FOREGROUND_CAP_MS + 60_000 }),
      // A press carries no foreground time even when it reports a duration.
      event({ event_name: 'element_click', duration_ms: 99_000 }),
    ]);
    expect(delta.foreground).toBe(40_000 + 20_000 + FOREGROUND_CAP_MS);
  });

  it('records no entry or exit for a session without screen views', () => {
    const [delta] = sessionDeltas([event({ event_name: 'app_open' })]);
    expect(delta.entry).toBeNull();
    expect(delta.exit).toBeNull();
  });
});

describe('foregroundOf', () => {
  it('reads nothing from a missing, zero, negative or non-finite duration', () => {
    expect(foregroundOf({ event_name: 'app_background' })).toBe(0);
    expect(foregroundOf({ event_name: 'app_background', duration_ms: 0 })).toBe(0);
    expect(foregroundOf({ event_name: 'screen_view', duration_ms: -5 })).toBe(0);
    expect(foregroundOf({ event_name: 'screen_view', duration_ms: Number.NaN })).toBe(0);
    expect(foregroundOf({ event_name: 'screen_view', duration_ms: Number.POSITIVE_INFINITY })).toBe(0);
  });

  it('keeps a stretch up to the cap as it is', () => {
    expect(foregroundOf({ event_name: 'screen_view', duration_ms: FOREGROUND_CAP_MS })).toBe(FOREGROUND_CAP_MS);
    expect(foregroundOf({ event_name: 'app_background', duration_ms: 1234 })).toBe(1234);
  });
});

describe('sessionUpdate', () => {
  it('passes every client value through $literal, so a screen named like an operator stays text', () => {
    const [delta] = sessionDeltas([event({ event_name: 'screen_view', screen_name: '$where' })]);
    const [stage] = sessionUpdate(delta) as Array<{ $set: Record<string, unknown> }>;
    const entry = stage.$set.entry_screen as { $cond: unknown[] };
    expect(entry.$cond[1]).toEqual({ $literal: '$where' });
    expect(stage.$set.platform).toEqual({ $literal: 'android' });
  });

  it('adds the batch counts to what the session already holds, and recomputes its length', () => {
    const [delta] = sessionDeltas([event({}), event({})]);
    const [first, second] = sessionUpdate(delta) as Array<{ $set: Record<string, unknown> }>;
    expect(first.$set.events).toEqual({ $add: [{ $ifNull: ['$events', 0] }, 2] });
    expect(second.$set.duration_ms).toEqual({ $subtract: ['$ended_at', '$started_at'] });
  });

  it('adds the batch’s errors and frustration signals to the stored counters', () => {
    const [delta] = sessionDeltas([event({ event_name: 'app_crash' }), event({ event_name: 'rage_click' }), event({ event_name: 'rage_click' })]);
    const [stage] = sessionUpdate(delta) as Array<{ $set: Record<string, unknown> }>;
    expect(stage.$set.error_count).toEqual({ $add: [{ $ifNull: ['$error_count', 0] }, 1] });
    expect(stage.$set.frustration_count).toEqual({ $add: [{ $ifNull: ['$frustration_count', 0] }, 2] });
  });

  it('adds the batch’s foreground time to what the session already holds', () => {
    const [delta] = sessionDeltas([event({ event_name: 'app_background', duration_ms: 5000 })]);
    const [stage] = sessionUpdate(delta) as Array<{ $set: Record<string, unknown> }>;
    expect(stage.$set.foreground_ms).toEqual({ $add: [{ $ifNull: ['$foreground_ms', 0] }, 5000] });
  });

  it('keeps the stored entry and exit when the batch has no screen view', () => {
    const [delta] = sessionDeltas([event({ event_name: 'app_open' })]);
    const [stage] = sessionUpdate(delta) as Array<{ $set: Record<string, unknown> }>;
    expect(stage.$set.entry_screen).toEqual({ $ifNull: ['$entry_screen', ''] });
    expect(stage.$set.exit_at).toEqual({ $ifNull: ['$exit_at', null] });
  });
});

describe('rollUpSessions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('upserts each session of the batch, then records the installs those sessions show', async () => {
    await rollUpSessions([event({ session_id: 's1' }), event({ session_id: 's2', device_id: 'd2' })]);
    const [ops, options] = (AppSessionModel.bulkWrite as jest.Mock).mock.calls[0];
    expect(ops.map((op: { updateOne: { filter: unknown } }) => op.updateOne.filter)).toEqual([{ session_id: 's1' }, { session_id: 's2' }]);
    expect(options).toEqual({ ordered: false });
    const sightings = (recordInstalls as jest.Mock).mock.calls[0][0];
    expect(sightings.map((s: { device_id: string; platform: string }) => `${s.device_id}:${s.platform}`)).toEqual(['d1:android', 'd2:android']);
  });

  it('writes nothing for a batch with no session', async () => {
    await rollUpSessions([event({ session_id: '' })]);
    expect(AppSessionModel.bulkWrite).not.toHaveBeenCalled();
    expect(recordInstalls).not.toHaveBeenCalled();
  });
});
