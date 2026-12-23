/**
 * Analytics › Venues against a real database: how slot requests ended now that
 * a venue can counter a host's offer — the host may accept or turn the counter
 * down — and the Pods console pages behind each number.
 */
import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodAuditLogModel } from '@modules/pods/podAudit/podAudit.model';
import { venueAnalytics } from '../../entity/venues.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

const audit = (action: string, source: string, daysAgo: number, pod_id = new Types.ObjectId()) => ({
  pod_id,
  pod_title: 'Pod',
  action,
  source,
  created_at: ago(daysAgo),
});

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);

describe('venueAnalytics — how slot requests ended', () => {
  beforeEach(async () => {
    const timed = new Types.ObjectId();
    await PodAuditLogModel.collection.insertMany([
      audit('CREATE', 'HOST', 3, timed),
      audit('VENUE_APPROVED', 'VENUE_OWNER', 1, timed),
      // The host accepting the venue's counter is a booking too.
      audit('VENUE_APPROVED', 'HOST', 2),
      audit('VENUE_DECLINED', 'VENUE_OWNER', 3),
      audit('VENUE_DECLINED', 'HOST', 4),
      audit('VENUE_DECLINED', 'SYSTEM', 5),
      // Not an answer, and an answer from the period before.
      audit('UPDATE', 'HOST', 2),
      audit('VENUE_APPROVED', 'VENUE_OWNER', 40),
    ]);
  });

  it('tells the host turning a counter down from the venue declining and from nobody answering', async () => {
    const page = await venueAnalytics(window);

    expect(slices(page, 'ven_request_outcomes')).toEqual({ APPROVED: 2, DECLINED: 1, HOST_DECLINED: 1, EXPIRED: 1 });
    expect(kpi(page, 'ven_approval_rate')).toMatchObject({ value: 40, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'ven_requests_expired')).toMatchObject({ value: 1, previous: 0, higher_is_better: false });
    expect(kpi(page, 'ven_decision_time')?.value).toBe(2 * DAY);
  });

  it('draws every request that did not end in a booking on one line', async () => {
    const page = await venueAnalytics(window);

    const series = page.trends.find((t) => t.key === 'ven_requests')?.series ?? [];
    const sums = Object.fromEntries(series.map((s) => [s.key, s.values.reduce((sum, value) => sum + value, 0)]));
    expect(sums).toMatchObject({ ven_approved: 2, ven_declined: 3 });
  });

  it('opens the Pods console for pods and for the answers behind them', async () => {
    const page = await venueAnalytics(window);

    expect(kpi(page, 'ven_pods_held')?.link).toEqual({ surface: 'pods', path: '/pods' });
    expect(kpi(page, 'ven_approval_rate')?.link).toEqual({ surface: 'pods', path: '/pod-monitoring' });
    expect(kpi(page, 'ven_verified')?.link).toEqual({ surface: 'venues', path: '/venues?status=APPROVED' });
  });

  it('reads zero with no answers', async () => {
    await PodAuditLogModel.collection.deleteMany({});
    const page = await venueAnalytics(window);

    expect(slices(page, 'ven_request_outcomes')).toEqual({ APPROVED: 0, DECLINED: 0, HOST_DECLINED: 0, EXPIRED: 0 });
    expect(kpi(page, 'ven_approval_rate')).toMatchObject({ value: 0, previous: 0 });
    expect(kpi(page, 'ven_decision_time')?.value).toBe(0);
  });
});

describe('venueAnalytics — test events', () => {
  const venueId = new Types.ObjectId();
  const seed = (over: Record<string, unknown>) =>
    PodModel.create({
      pod_id: `va-${new Types.ObjectId().toString()}`,
      pod_title: 'Pod',
      club_id: new Types.ObjectId(),
      pod_description: 'desc',
      pod_type: 'PAID',
      pod_date_time: ago(2),
      pod_end_date_time: ago(1),
      is_active: true,
      venue_id: venueId,
      venue_approval_status: 'APPROVED',
      ...over,
    } as never);

  it('leaves them out of pods held, slot requests and cancellations', async () => {
    await seed({});
    await seed({ deleted_at: ago(1) });
    await seed({ is_test: true });
    await seed({ is_test: true, deleted_at: ago(1) });

    const page = await venueAnalytics(resolveWindow(30, new Date(Date.now() + 60_000)));

    expect(kpi(page, 'ven_pods_held')?.value).toBe(1);
    expect(kpi(page, 'ven_slot_requests')?.value).toBe(2);
    expect(kpi(page, 'ven_cancellations')?.value).toBe(1);
  });
});
