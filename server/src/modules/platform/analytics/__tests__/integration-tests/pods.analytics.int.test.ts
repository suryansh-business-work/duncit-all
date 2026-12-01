/**
 * Analytics › Pods against a real database: free pods held in person have a
 * format of their own, a cancelled spot on a free pod is not a backout, and
 * every widget opens the Pods console.
 */
import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { podAnalytics } from '../../entity/pods.analytics';
import { funnelAnalytics } from '../../entity/funnel.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const club_id = new Types.ObjectId();

const pod = (slug: string, pod_mode: string, pod_type: string, daysAgo: number) => ({
  club_id,
  pod_id: slug,
  pod_title: slug,
  pod_mode,
  pod_type,
  pod_date_time: ago(daysAgo),
  no_of_spots: 10,
  pod_attendees: [],
  pod_amount: pod_type === 'FREE' ? 0 : 300,
  deleted_at: null,
  created_at: ago(daysAgo + 1),
});

/** A booking; `spot_cancelled_at` is left out on rows from before free spots could be cancelled. */
const booking = (joinedDaysAgo: number, over: Record<string, unknown> = {}) => ({
  pod_id: new Types.ObjectId(),
  user_id: new Types.ObjectId(),
  payment_id: new Types.ObjectId(),
  status: 'JOINED',
  seats: 1,
  source: 'PAID',
  joined_at: ago(joinedDaysAgo),
  backed_out_at: null,
  ...over,
});

const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);
const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);

describe('podAnalytics', () => {
  beforeEach(async () => {
    await PodModel.collection.insertMany([
      pod('paid-1', 'PHYSICAL', 'PAID', 2),
      pod('free-1', 'PHYSICAL', 'FREE', 3),
      pod('free-2', 'PHYSICAL', 'FREE', 4),
      pod('online-free', 'VIRTUAL', 'FREE', 5),
      // Still to come, and held before the period.
      pod('upcoming', 'PHYSICAL', 'FREE', -2),
      pod('older', 'PHYSICAL', 'FREE', 45),
    ]);
    await PodMemberModel.collection.insertMany([
      booking(6, { spot_cancelled_at: null }),
      booking(6, { status: 'BACKOUT_IN_PROCESS', backed_out_at: ago(2), spot_cancelled_at: null }),
      booking(6, { status: 'BACKED_OUT', backed_out_at: ago(3) }),
      // A free pod's cancelled spot: same date, but no backout.
      booking(6, { status: 'BACKED_OUT', source: 'FREE', backed_out_at: ago(2), spot_cancelled_at: ago(2) }),
      // The period before: one booking, backed out.
      booking(40, { status: 'BACKED_OUT', backed_out_at: ago(35), spot_cancelled_at: null }),
    ]);
  });

  it('splits held pods by format, free pods held in person included', async () => {
    const page = await podAnalytics(window);

    expect(slices(page, 'pod_format')).toEqual({ PHYSICAL_PAID: 1, PHYSICAL_FREE: 2, VIRTUAL_PAID: 0, VIRTUAL_FREE: 1 });
    expect(kpi(page, 'pods_held')).toMatchObject({ value: 4, previous: 1 });
  });

  it('counts backouts without the spots cancelled on free pods', async () => {
    const page = await podAnalytics(window);

    expect(kpi(page, 'backout_rate')).toMatchObject({ value: 50, previous: 100, higher_is_better: false });
    const backouts = page.trends.find((t) => t.key === 'bookings')?.series.find((s) => s.key === 'backouts');
    expect(backouts?.values.reduce((sum, value) => sum + value, 0)).toBe(2);
  });

  it('opens the Pods console, except where Finance holds the records', async () => {
    const page = await podAnalytics(window);

    expect(page.link).toEqual({ surface: 'pods', path: '/pods' });
    expect(kpi(page, 'pods_held')?.link).toEqual({ surface: 'pods', path: '/pods' });
    expect(kpi(page, 'revenue')?.link).toEqual({ surface: 'finance', path: '/pod-finance' });
    expect(kpi(page, 'backout_rate')?.link).toEqual({ surface: 'finance', path: '/backout-refunds' });
    expect(page.breakdowns.map((b) => b.link)).toEqual(page.breakdowns.map(() => ({ surface: 'pods', path: '/pods' })));

    const funnel = await funnelAnalytics(window);
    expect(kpi(funnel, 'fun_bookers')?.link).toEqual({ surface: 'pods', path: '/pods' });
  });

  it('reads zero everywhere with no pods', async () => {
    await Promise.all([PodModel.collection.deleteMany({}), PodMemberModel.collection.deleteMany({})]);
    const page = await podAnalytics(window);

    expect(page.kpis.every((k) => k.value === 0 && k.previous === 0)).toBe(true);
    expect(Object.values(slices(page, 'pod_format'))).toEqual([0, 0, 0, 0]);
  });
});
