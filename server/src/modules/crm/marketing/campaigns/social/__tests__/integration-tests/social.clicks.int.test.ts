/** What a campaign's links brought, read in one go off the clicks, bookings and payments that exist anyway. */
import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { ShortLinkClickModel, type JourneyStep } from '../../../../shortLinkClick.model';
import { clickStory, clicksByDay, linkTotals } from '../../social.clicks';
import { click as follow, indexesBuilt } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const A = new Types.ObjectId();
const B = new Types.ObjectId();
const OTHER = new Types.ObjectId();
const IDS = [String(A), String(B)];
const at = (iso: string): Date => new Date(iso);

const click = (link: Types.ObjectId, over: Record<string, unknown> = {}, steps: JourneyStep[] = []) =>
  follow(link, { clicked_at: at('2026-11-20T10:00:00Z'), journey: steps.map((step) => ({ step, at: at('2026-11-20T10:01:00Z') })), ...over });

const joined = (user_id: Types.ObjectId, joined_at: string, over: Record<string, unknown> = {}) =>
  PodMemberModel.create({ pod_id: new Types.ObjectId(), user_id, status: 'JOINED', source: 'FREE', joined_at: at(joined_at), ...over });

const paid = async (target_type: string, total: number): Promise<{ payment_id: Types.ObjectId; amount: number; at: Date }> => {
  const _id = new Types.ObjectId();
  await PaymentModel.collection.insertOne({ _id, payment_id: String(_id), target_type, total, status: 'SUCCESS' });
  return { payment_id: _id, amount: total, at: at('2026-11-21T10:00:00Z') };
};

beforeEach(() => Promise.all([ShortLinkClickModel.deleteMany({}), PodMemberModel.deleteMany({}), PaymentModel.deleteMany({})]));

describe('linkTotals', () => {
  it('tells people from clicks, each link on its own and all of them together', async () => {
    await click(A, { ip_hash: 'asha' });
    await click(A, { ip_hash: 'asha', clicked_at: at('2026-11-22T10:00:00Z') });
    await click(A, { ip_hash: 'ravi' });
    // Asha followed the other link too: one person in all.
    await click(B, { ip_hash: 'asha' });
    // Somebody who asked not to be told apart is one click, one person.
    await click(B, { ip_hash: null, consent_signal: 'GPC' });
    await click(OTHER, { ip_hash: 'asha' });
    const totals = await linkTotals(IDS, 7);
    expect(totals).toMatchObject({ clicks: 5, people: 3, conversions: 0, revenue: 0 });
    expect(totals.byLink.get(String(A))).toEqual({ clicks: 3, people: 2, signups: 0, pod_views: 0, checkouts: 0, bookings: 0, payments: 0, revenue: 0, last_at: at('2026-11-22T10:00:00Z') });
    expect(totals.byLink.get(String(B))).toMatchObject({ clicks: 2, people: 2 });
    expect(totals.byLink.has(String(OTHER))).toBe(false);
  });

  it('follows a click to what it led to', async () => {
    const podMoney = await paid('POD', 499.5);
    const giftMoney = await paid('GIFT_CARD', 1000);
    await click(A, { ip_hash: 'asha', conversions: [podMoney, giftMoney], converted_amount: 1499.5 }, ['LANDED', 'SIGNED_UP', 'VIEWED_POD', 'CHECKOUT_STARTED', 'PAID']);
    await click(A, { ip_hash: 'ravi' }, ['LANDED', 'VIEWED_POD']);
    const totals = await linkTotals(IDS, 7);
    expect(totals.byLink.get(String(A))).toMatchObject({ signups: 1, pod_views: 2, checkouts: 1, payments: 2, revenue: 1499.5 });
    // The sign-up, and the gift card: a pod's payment is its booking.
    expect(totals).toMatchObject({ conversions: 2, revenue: 1499.5 });
  });

  it('counts a booking made after the click and inside the window, once however many links led to it', async () => {
    const [asha, ravi, late] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    await click(A, { user_id: asha, ip_hash: 'asha' });
    await click(A, { user_id: asha, ip_hash: 'asha', clicked_at: at('2026-11-21T10:00:00Z') });
    await click(B, { user_id: asha, ip_hash: 'asha' });
    await click(B, { user_id: ravi, ip_hash: 'ravi' });
    await click(B, { user_id: late, ip_hash: 'late' });
    await joined(asha, '2026-11-20T12:00:00Z');
    await joined(asha, '2026-11-25T12:00:00Z');
    // Before the click, after the window, and backed out of.
    await joined(ravi, '2026-11-20T09:59:00Z');
    await joined(late, '2026-11-27T10:00:01Z');
    await joined(ravi, '2026-11-21T12:00:00Z', { status: 'BACKED_OUT' });
    const totals = await linkTotals(IDS, 7);
    expect(totals.byLink.get(String(A))?.bookings).toBe(2);
    expect(totals.byLink.get(String(B))?.bookings).toBe(2);
    expect(totals.conversions).toBe(2);
  });

  it('is not moved by a crawler, and is nothing without links or clicks', async () => {
    await click(A, { device_type: 'BOT', ip_hash: 'crawler' });
    expect(await linkTotals(IDS, 7)).toMatchObject({ clicks: 0, people: 0, conversions: 0, revenue: 0 });
    expect(await linkTotals([], 7)).toEqual({ byLink: new Map(), clicks: 0, people: 0, conversions: 0, revenue: 0 });
  });
});

describe('clicksByDay', () => {
  it('counts each day in the admin’s zone', async () => {
    await click(A, { ip_hash: 'asha', clicked_at: at('2026-11-20T18:29:00Z') });
    // Past midnight in Kolkata.
    await click(A, { ip_hash: 'asha', clicked_at: at('2026-11-20T18:31:00Z') });
    await click(B, { ip_hash: 'asha', clicked_at: at('2026-11-20T18:40:00Z') });
    await click(B, { ip_hash: 'ravi', clicked_at: at('2026-11-20T18:50:00Z') });
    expect([...(await clicksByDay(IDS))].sort()).toEqual([
      ['2026-11-20', { clicks: 1, visitors: 1 }],
      ['2026-11-21', { clicks: 3, visitors: 2 }],
    ]);
    expect(await clicksByDay([])).toEqual(new Map());
  });
});

describe('clickStory', () => {
  it('says when, where and on what the links were followed', async () => {
    await click(A, { clicked_at: at('2026-11-20T04:10:00Z') });
    await click(A, { clicked_at: at('2026-11-20T04:50:00Z'), device_type: 'DESKTOP', os: 'Windows', browser: 'Chrome', platform: 'Direct', city: null });
    await click(B, { clicked_at: at('2026-11-21T04:10:00Z'), country: null });
    const hourly = await clickStory(IDS, 'hour');
    expect(hourly.timeline).toEqual([
      { at: '2026-11-20T09:00', clicked: 1, opened: 0, delivered: 0 },
      { at: '2026-11-20T10:00', clicked: 1, opened: 0, delivered: 0 },
      { at: '2026-11-21T09:00', clicked: 1, opened: 0, delivered: 0 },
    ]);
    // 20 November 2026 is a Friday; 1 is Sunday.
    expect(hourly.heatmap).toEqual([
      { weekday: 6, hour: 9, count: 1 },
      { weekday: 6, hour: 10, count: 1 },
      { weekday: 7, hour: 9, count: 1 },
    ]);
    expect(hourly.where).toEqual({
      devices: [{ label: 'MOBILE', count: 2 }, { label: 'DESKTOP', count: 1 }],
      systems: [{ label: 'iOS', count: 2 }, { label: 'Windows', count: 1 }],
      browsers: [{ label: 'Instagram in-app', count: 2 }, { label: 'Chrome', count: 1 }],
      countries: [{ label: 'IN', count: 2 }],
      cities: [{ label: 'Pune', count: 2 }],
      platforms: [{ label: 'Instagram', count: 2 }, { label: 'Direct', count: 1 }],
    });
    expect((await clickStory(IDS, 'day')).timeline.map((point) => [point.at, point.clicked])).toEqual([['2026-11-20', 2], ['2026-11-21', 1]]);
  });

  it('has nothing to tell without links', async () => {
    expect(await clickStory([], 'day')).toEqual({ timeline: [], heatmap: [], where: { devices: [], systems: [], browsers: [], countries: [], cities: [], platforms: [] } });
  });
});
