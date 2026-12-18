import { logs } from '@duncit/logs';
import { VENUE_DEVICE_FORBIDDEN, VENUE_DEVICE_SESSION_ENDED } from '@duncit/utils';
import type { CountBatch } from '@duncit/venue-vision';

import { VenueFootfallDirection } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import {
  emptyOutbox,
  enqueue,
  nextEntry,
  OUTBOX_LIMITS,
  parseOutbox,
  pendingCount,
  settleEntry,
} from '../sync/outbox';
import {
  batchIdOf,
  chunksOf,
  footfallItemOf,
  GAP_MAX_MS,
  gapItemsOf,
  occupancyUpdatesOf,
  REPORT_MAX_AGE_MS,
  streamIdOf,
} from '../sync/payloads';
import {
  FEATURE_DISABLED,
  stopsCounting,
  syncProblemOf,
  VENUE_CAMERA_LEASE_HELD,
  VENUE_CAMERA_PAUSED,
} from '../sync/syncErrors';

const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const HOUR = 3_600_000;

const batch = (over: Partial<CountBatch> = {}): CountBatch => ({
  id: 'c1-mj3kq0:4:0a1b2c3d',
  streamId: 'c1-mj3kq0',
  seq: 4,
  from: NOW - 60_000,
  to: NOW,
  inCount: 2,
  outCount: 1,
  events: [
    { trackId: 3, direction: 'in', at: NOW - 50_000 },
    { trackId: 4, direction: 'out', at: NOW - 40_000 },
    { trackId: 5, direction: 'in', at: NOW - 30_000 },
  ],
  gaps: [],
  ...over,
});

describe('payloads for the server', () => {
  it('names a run by its camera and start, short enough for a 64-character batch name', () => {
    const id = streamIdOf('6763a1f0c2b4e5d6f7a8b9c0', NOW);
    expect(id).toBe(`6763a1f0c2b4e5d6f7a8b9c0-${NOW.toString(36)}`);
    const name = batchIdOf({ id: `${id}:123456:0a1b2c3d` });
    expect(name).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(name).toBe(`${id}_123456_0a1b2c3d`);
  });

  it('turns a closed door batch into the named batch of IN and OUT times', () => {
    expect(footfallItemOf(batch(), NOW)).toEqual({
      batchId: 'c1-mj3kq0_4_0a1b2c3d',
      events: [
        { at: '2026-12-17T11:59:10.000Z', direction: VenueFootfallDirection.In },
        { at: '2026-12-17T11:59:20.000Z', direction: VenueFootfallDirection.Out },
        { at: '2026-12-17T11:59:30.000Z', direction: VenueFootfallDirection.In },
      ],
    });
  });

  it('sends nothing for an empty batch or one whose counts are all older than a week', () => {
    expect(footfallItemOf(batch({ events: [] }), NOW)).toBeNull();
    const old = batch({
      events: [{ trackId: 1, direction: 'in', at: NOW - REPORT_MAX_AGE_MS - 1 }],
    });
    expect(footfallItemOf(old, NOW)).toBeNull();
    const mixed = batch({
      events: [...old.events, { trackId: 2, direction: 'out', at: NOW - 1000 }],
    });
    expect(footfallItemOf(mixed, NOW)?.events).toHaveLength(1);
  });

  it('reports a stopped stream, never a pause, in pieces of at most a day and no older than a week', () => {
    const gaps = gapItemsOf(
      [
        { start: NOW - 2 * HOUR, end: NOW - HOUR, reason: 'stream' },
        { start: NOW - 3 * HOUR, end: NOW - 2 * HOUR, reason: 'paused' },
        { start: NOW - 30 * HOUR, end: NOW, reason: 'stream' },
        { start: NOW - 10 * 24 * HOUR, end: NOW - 8 * 24 * HOUR, reason: 'stream' },
      ],
      NOW,
    );
    expect(gaps[0]).toEqual({ from: '2026-12-17T10:00:00.000Z', to: '2026-12-17T11:00:00.000Z' });
    expect(gaps[1]).toEqual({ from: '2026-12-16T06:00:00.000Z', to: '2026-12-17T06:00:00.000Z' });
    expect(gaps[2]).toEqual({ from: '2026-12-17T06:00:00.000Z', to: '2026-12-17T12:00:00.000Z' });
    expect(gaps).toHaveLength(3);
    expect(Date.parse(gaps[1]?.to ?? '') - Date.parse(gaps[1]?.from ?? '')).toBe(GAP_MAX_MS);
  });

  it('sends table changes the server still takes, and splits them into calls of 100', () => {
    const updates = occupancyUpdatesOf(
      [
        { tableId: 't1', occupied: true, at: NOW - 1000 },
        { tableId: 't2', occupied: false, at: NOW - REPORT_MAX_AGE_MS - 1 },
      ],
      NOW,
    );
    expect(updates).toEqual([{ table_id: 't1', occupied: true, at: '2026-12-17T11:59:59.000Z' }]);
    const many = Array.from({ length: 250 }, (_, index) => index);
    expect(chunksOf(many).map((chunk) => chunk.length)).toEqual([100, 100, 50]);
    expect(chunksOf(many, 125)).toHaveLength(2);
    expect(chunksOf([])).toEqual([]);
  });
});

describe('the outbox', () => {
  const item = (n: number) => ({
    batchId: `b${n}`,
    events: [{ at: '2026-12-17T11:00:00.000Z', direction: VenueFootfallDirection.In }],
  });
  const gap = { from: '2026-12-17T10:00:00.000Z', to: '2026-12-17T10:05:00.000Z' };
  const update = (id: string) => ({ table_id: id, occupied: true, at: '2026-12-17T11:00:00.000Z' });

  it('queues door batches first, then gaps, then table changes in chunks', () => {
    let box = enqueue(emptyOutbox(), {
      footfall: [item(1)],
      gaps: [gap],
      occupancy: [update('t1'), update('t2'), update('t3')],
    });
    expect(pendingCount(box)).toBe(5);
    const first = nextEntry(box, 2);
    expect(first).toEqual({ kind: 'footfall', item: item(1) });
    box = settleEntry(box, first!, false);
    const second = nextEntry(box, 2);
    expect(second?.kind).toBe('gap');
    box = settleEntry(box, second!, false);
    const third = nextEntry(box, 2);
    expect(third).toEqual({ kind: 'occupancy', items: [update('t1'), update('t2')] });
    box = settleEntry(box, third!, false);
    expect(box.occupancy).toEqual([update('t3')]);
    box = settleEntry(box, nextEntry(box, 2)!, false);
    expect(nextEntry(box, 2)).toBeNull();
    expect(box.dropped).toBe(0);
  });

  it('queues a batch resent from the saved queue once', () => {
    const box = enqueue(enqueue(emptyOutbox(), { footfall: [item(1)] }), {
      footfall: [item(1), item(2)],
    });
    expect(box.footfall.map((entry) => entry.batchId)).toEqual(['b1', 'b2']);
  });

  it('drops the oldest past each limit and counts them', () => {
    const footfall = Array.from({ length: OUTBOX_LIMITS.footfall + 3 }, (_, index) => item(index));
    const box = enqueue(emptyOutbox(), {
      footfall,
      gaps: Array.from({ length: OUTBOX_LIMITS.gaps + 1 }, () => ({ ...gap })),
    });
    expect(box.footfall).toHaveLength(OUTBOX_LIMITS.footfall);
    expect(box.footfall[0]?.batchId).toBe('b3');
    expect(box.gaps).toHaveLength(OUTBOX_LIMITS.gaps);
    expect(box.dropped).toBe(4);
  });

  it('counts a refused entry as dropped and leaves what was queued meanwhile', () => {
    const box = enqueue(emptyOutbox(), {
      footfall: [item(1)],
      occupancy: [update('t1'), update('t2')],
    });
    const entry = nextEntry(box, 100)!;
    const meanwhile = enqueue(box, { footfall: [item(2)] });
    const after = settleEntry(meanwhile, entry, true);
    expect(after.footfall.map((entry) => entry.batchId)).toEqual(['b2']);
    expect(after.dropped).toBe(1);
    const tables = settleEntry(after, { kind: 'occupancy', items: after.occupancy }, true);
    expect(tables.occupancy).toEqual([]);
    expect(tables.dropped).toBe(3);
  });

  it('reads a saved queue back, and an empty one for nothing or damaged text', () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const box = enqueue(emptyOutbox(), { footfall: [item(1)] });
    expect(parseOutbox(JSON.stringify(box))).toEqual(box);
    expect(parseOutbox(null)).toEqual(emptyOutbox());
    expect(parseOutbox('')).toEqual(emptyOutbox());
    expect(parseOutbox('{"footfall":[],"gaps":[]}')).toEqual(emptyOutbox());
    expect(parseOutbox('null')).toEqual(emptyOutbox());
    expect(parseOutbox('{"footfall":[],"gaps":[],"occupancy":[],"dropped":"2"}')).toEqual(
      emptyOutbox(),
    );
    expect(warn).toHaveBeenCalledWith('venue-smart', 'outboxShape', {});
    expect(parseOutbox('{not json')).toEqual(emptyOutbox());
    expect(warn).toHaveBeenCalledWith('venue-smart', 'outboxParse', { message: 'SyntaxError' });
    warn.mockRestore();
  });

  it('logs a non-Error parse failure by a plain word', () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const parse = jest.spyOn(JSON, 'parse').mockImplementation(() => {
      throw 'boom';
    });
    expect(parseOutbox('{}')).toEqual(emptyOutbox());
    expect(warn).toHaveBeenCalledWith('venue-smart', 'outboxParse', { message: 'unknown' });
    parse.mockRestore();
    warn.mockRestore();
  });
});

describe('why a send failed', () => {
  const coded = (code: string) => new ApiError('refused', 200, { code });

  it('reads the server codes the camera phone acts on', () => {
    expect(syncProblemOf(coded(VENUE_CAMERA_LEASE_HELD))).toBe('leaseLost');
    expect(syncProblemOf(coded(VENUE_CAMERA_PAUSED))).toBe('paused');
    expect(syncProblemOf(coded(VENUE_DEVICE_SESSION_ENDED))).toBe('signedOut');
    expect(syncProblemOf(coded(VENUE_DEVICE_FORBIDDEN))).toBe('signedOut');
    expect(syncProblemOf(coded(FEATURE_DISABLED))).toBe('off');
    expect(syncProblemOf(coded('VENUE_PLAN_REQUIRED'))).toBe('off');
    expect(syncProblemOf(coded('BAD_USER_INPUT'))).toBe('refused');
    expect(syncProblemOf(coded('NOT_FOUND'))).toBe('refused');
  });

  it('tells no answer at all from a server hiccup', () => {
    expect(syncProblemOf(new ApiError('Network request failed'))).toBe('offline');
    expect(syncProblemOf(new ApiError('Internal', 500))).toBe('failed');
    expect(syncProblemOf(coded('INTERNAL_SERVER_ERROR'))).toBe('failed');
    expect(syncProblemOf(new Error('odd'))).toBe('failed');
  });

  it('stops counting only for what someone has to act on', () => {
    expect(stopsCounting('leaseLost')).toBe(true);
    expect(stopsCounting('paused')).toBe(true);
    expect(stopsCounting('signedOut')).toBe(true);
    expect(stopsCounting('off')).toBe(true);
    expect(stopsCounting('offline')).toBe(false);
    expect(stopsCounting('refused')).toBe(false);
    expect(stopsCounting('failed')).toBe(false);
  });
});
