import { Types } from 'mongoose';

const startClusterJob = jest.fn((job: { run: () => Promise<unknown> }) => {
  void job;
  return () => undefined;
});
jest.mock('@utils/clusterJob', () => ({ startClusterJob: (job: { run: () => Promise<unknown> }) => startClusterJob(job) }));
// Nobody onboarded, and no database: the scheduled run reads an empty list and clears stale rows.
const deleteMany = jest.fn().mockResolvedValue({ deletedCount: 0 });
jest.mock('../../partnerEngagement.sources', () => ({ readPartners: async () => [] }));
jest.mock('../../partnerEngagement.model', () => ({ EngagementPartnerModel: { deleteMany: (...args: unknown[]) => deleteMany(...args) }, EngagementSettingsModel: {} }));

import { EMPTY_PODS, distinctIds, mergePods, type PodTally } from '../../partnerEngagement.metrics';
import { REFRESH_INTERVAL_MS, latest, startEngagementRefreshScheduler } from '../../partnerEngagement.refresh';
import { clampInactiveDays, inactiveCutoff } from '../../partnerEngagement.settings';
import { fillDays, fillMonths } from '../../partnerEngagement.detail';

const d = (iso: string) => new Date(iso);
const tally = (over: Partial<PodTally>): PodTally => ({ ...EMPTY_PODS, ...over });

describe('mergePods', () => {
  it('adds the counts, keeps the latest past pod and the soonest next one', () => {
    const a = tally({ total: 2, conducted: 1, upcoming: 1, last_30d: 1, last_pod_at: d('2026-12-01'), next_pod_at: d('2026-12-30') });
    const b = tally({ total: 3, conducted: 2, upcoming: 2, last_30d: 0, last_pod_at: d('2026-11-01'), next_pod_at: d('2026-12-25') });
    expect(mergePods(a, b)).toEqual({
      total: 5,
      conducted: 3,
      upcoming: 3,
      last_30d: 1,
      last_pod_at: d('2026-12-01'),
      next_pod_at: d('2026-12-25'),
    });
    expect(mergePods(b, a)).toMatchObject({ last_pod_at: d('2026-12-01'), next_pod_at: d('2026-12-25') });
  });

  it('takes whichever side has a date when the other has none', () => {
    const dated = tally({ last_pod_at: d('2026-12-01'), next_pod_at: d('2026-12-30') });
    expect(mergePods(dated, EMPTY_PODS)).toMatchObject({ last_pod_at: d('2026-12-01'), next_pod_at: d('2026-12-30') });
    expect(mergePods(EMPTY_PODS, dated)).toMatchObject({ last_pod_at: d('2026-12-01'), next_pod_at: d('2026-12-30') });
    expect(mergePods(EMPTY_PODS, EMPTY_PODS)).toEqual(EMPTY_PODS);
  });
});

describe('distinctIds', () => {
  it('drops missing, malformed and repeated ids', () => {
    const id = new Types.ObjectId();
    const same = new Types.ObjectId(String(id));
    expect(distinctIds([id, null, same, 'nope' as unknown as Types.ObjectId]).map(String)).toEqual([String(id)]);
  });
});

describe('latest', () => {
  it('is the newest date given, or null when there is none', () => {
    expect(latest(d('2026-01-01'), null, d('2026-03-01'), undefined, d('2026-02-01'))).toEqual(d('2026-03-01'));
    expect(latest(null, undefined)).toBeNull();
    expect(latest()).toBeNull();
  });
});

describe('clampInactiveDays / inactiveCutoff', () => {
  it.each([
    [1, 1],
    [365, 365],
    [45, 45],
    [0, 30],
    [366, 30],
    [7.5, 30],
    ['abc', 30],
    [null, 30],
  ])('reads %p as %p days', (stored, days) => {
    expect(clampInactiveDays(stored)).toBe(days);
  });

  it('puts the cutoff that many whole days before now', () => {
    expect(inactiveCutoff(30, d('2026-12-31T00:00:00Z'))).toEqual(d('2026-12-01T00:00:00Z'));
    expect(inactiveCutoff(1).getTime()).toBeLessThan(Date.now());
  });
});

describe('fillMonths / fillDays', () => {
  it('lays out 12 months to this one, oldest first, filling gaps with zero', () => {
    const months = fillMonths([{ _id: '2026-03', total: 4, conducted: 2 }], d('2026-12-15T00:00:00Z'));
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ month: '2026-01', total: 0, conducted: 0 });
    expect(months[2]).toEqual({ month: '2026-03', total: 4, conducted: 2 });
    expect(months[11].month).toBe('2026-12');
  });

  it('crosses a year boundary', () => {
    expect(fillMonths([], d('2026-02-10T00:00:00Z'))[0].month).toBe('2025-03');
  });

  it('lays out the last 30 days, oldest first, filling gaps with zero', () => {
    const days = fillDays([{ _id: '2026-12-20', events: 5 }], d('2026-12-20T12:00:00Z'));
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ date: '2026-11-21', events: 0 });
    expect(days[29]).toEqual({ date: '2026-12-20', events: 5 });
  });
});

describe('startEngagementRefreshScheduler', () => {
  it('runs the refresh as a cluster job every 30 minutes', async () => {
    const stop = startEngagementRefreshScheduler();
    expect(typeof stop).toBe('function');
    const job = startClusterJob.mock.calls[0][0] as unknown as { component: string; operation: string; intervalMs: number; run: () => Promise<unknown> };
    expect(job).toMatchObject({ component: 'partner-engagement', operation: 'refresh', intervalMs: REFRESH_INTERVAL_MS });
    expect(REFRESH_INTERVAL_MS).toBe(30 * 60_000);
    await expect(job.run()).resolves.toBe(0);
    expect(deleteMany).toHaveBeenCalledWith({ refreshed_at: { $lt: expect.any(Date) } });
  });
});
