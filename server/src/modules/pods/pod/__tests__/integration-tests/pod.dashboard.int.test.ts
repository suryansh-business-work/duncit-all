/**
 * The Pods dashboard against a real Mongo: the live counts, the windowed seats,
 * money, ratings and trends, and the charts — the type / mode / activity mix,
 * money per day, the most viewed pods and the upcoming pods short of their
 * minimum people. Only the platform's venue default is faked.
 */
import { Types } from 'mongoose';

jest.mock('@modules/platform/settings/settings.service', () => ({
  settingsService: { getVenueOfferDefaults: jest.fn() },
}));

import { settingsService } from '@modules/platform/settings/settings.service';
import { CategoryModel } from '@modules/pods/category/category.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { BouncerFeedbackModel } from '@modules/support/bouncer/bouncer.model';
import { PodModel } from '../../pod.model';
import { podDashboardService } from '../../pod.dashboard';
import { fillDays } from '../../pod.dashboard.insights';

const oid = () => new Types.ObjectId();
/** A unique slug per row: categories and clubs carry unique slug indexes. */
const slug = () => `s-${new Types.ObjectId().toHexString()}`;
const DAY = 86_400_000;
const inDays = (d: number) => new Date(Date.now() + d * DAY);

beforeEach(() => {
  (settingsService.getVenueOfferDefaults as jest.Mock).mockResolvedValue({ min_guests: 0, response_hours: 24 });
});

async function seedWorld() {
  const social = oid();
  const sports = oid();
  await CategoryModel.collection.insertMany([
    { _id: social, name: 'Social IRL', slug: slug(), level: 'SUB', min_pax: 3 },
    { _id: sports, name: 'Pickleball', slug: slug(), level: 'SUB', min_pax: 0 },
  ]);
  const socialClub = oid();
  const sportsClub = oid();
  const bareClub = oid();
  await ClubModel.collection.insertMany([
    { _id: socialClub, club_id: slug(), club_name: 'Who Even Are We?', category_id: social },
    { _id: sportsClub, club_id: slug(), club_name: 'Smash', category_id: sports },
    { _id: bareClub, club_id: slug(), club_name: 'No activity' },
  ]);
  const park = oid();
  await VenueModel.collection.insertOne({ _id: park, venue_name: 'Janeshwar Mishra Park', settings: { offers: { min_guests: 8 } } });
  return { socialClub, sportsClub, bareClub, park };
}

const pod = (over: Record<string, unknown>) => ({
  _id: oid(),
  pod_id: `POD-${Math.random().toString(36).slice(2, 7)}`,
  pod_title: 'A pod',
  pod_type: 'PAID',
  pod_mode: 'PHYSICAL',
  no_of_spots: 10,
  pod_attendees: [oid()],
  extra_seats: 0,
  pod_hits: 0,
  is_active: true,
  completed_at: null,
  deleted_at: null,
  created_at: new Date(),
  ...over,
});

describe('podDashboardService.load', () => {
  it('charts the mix, the money per day, the most viewed pods and the pods short of people', async () => {
    const w = await seedWorld();
    const short = pod({ pod_title: 'Sunday Social Meetup', club_id: w.socialClub, venue_id: w.park, pod_type: 'FREE', pod_date_time: inDays(2), pod_hits: 12 });
    const full = pod({ pod_title: 'Smash night', club_id: w.sportsClub, pod_date_time: inDays(3), pod_attendees: [oid(), oid()], extra_seats: 2, pod_hits: 30 });
    const online = pod({ pod_title: 'Online jam', club_id: w.bareClub, pod_mode: 'VIRTUAL', pod_type: 'FREE', pod_date_time: inDays(1), pod_hits: 0 });
    const past = pod({ pod_title: 'Done', club_id: w.sportsClub, pod_date_time: inDays(-2), completed_at: inDays(-2), pod_hits: 5 });
    const cancelled = pod({ pod_title: 'Gone', club_id: w.socialClub, pod_date_time: inDays(4), deleted_at: new Date(), cancellation_risk: { at_risk: true } });
    const risky = pod({ pod_title: 'Risky', club_id: w.sportsClub, pod_date_time: inDays(5), cancellation_risk: { at_risk: true } });
    // A bare upcoming pod at the park: no seat or view fields stored at all.
    const bare = { _id: oid(), pod_id: 'POD-BARE', pod_title: 'Empty park pod', club_id: w.socialClub, venue_id: w.park, is_active: true, completed_at: null, deleted_at: null, pod_date_time: inDays(6) };
    await PodModel.collection.insertMany([short, full, online, past, cancelled, risky, bare]);
    await PaymentModel.collection.insertMany([
      { payment_id: slug(), target_type: 'POD', pod_id: full._id, status: 'SUCCESS', total: 499.6, created_at: new Date() },
      { payment_id: slug(), target_type: 'POD', pod_id: full._id, status: 'REFUNDED', total: 100, created_at: new Date() },
    ]);
    await BouncerFeedbackModel.collection.insertMany([
      { pod_id: past._id, rating: 5, created_at: new Date() },
      { pod_id: short._id, rating: 2, created_at: new Date() },
    ]);

    const board = await podDashboardService.load(7);

    expect(board.days).toBe(7);
    expect(board.attention).toEqual({ at_risk: 1, below_minimum: 2 });
    expect(board.below_minimum).toEqual([
      expect.objectContaining({ title: 'Sunday Social Meetup', filled: 1, min_people: 8, views: 12 }),
      expect.objectContaining({ title: 'Empty park pod', filled: 0, min_people: 8, views: 0, spots: 0 }),
    ]);
    expect(board.most_viewed.map((p) => [p.title, p.views])).toEqual([
      ['Smash night', 30],
      ['Sunday Social Meetup', 12],
      ['Done', 5],
    ]);
    expect(board.by_type).toEqual([
      { key: 'PAID', label: 'PAID', count: 4, seats: 6 },
      { key: 'FREE', label: 'FREE', count: 2, seats: 2 },
    ]);
    expect(board.by_mode).toEqual([
      { key: 'PHYSICAL', label: 'PHYSICAL', count: 5, seats: 7 },
      { key: 'VIRTUAL', label: 'VIRTUAL', count: 1, seats: 1 },
    ]);
    expect(board.by_category).toEqual(
      expect.arrayContaining([
        { key: String((await ClubModel.findById(w.sportsClub).lean())?.category_id), label: 'Pickleball', count: 3, seats: 6 },
        expect.objectContaining({ label: 'Social IRL', count: 2, seats: 1 }),
        { key: 'NONE', label: 'NONE', count: 1, seats: 1 },
      ])
    );
    expect(board.revenue_trend).toHaveLength(7);
    expect(board.revenue_trend.at(-1)).toEqual({ date: new Date().toISOString().slice(0, 10), amount: 500 });
    expect(board.money).toMatchObject({ revenue_total: 500, payments_count: 1, refunded_total: 100 });
    expect(board.top_rated[0]).toMatchObject({ title: 'Done', rating_average: 5, views: 5, min_people: 0 });
    // Two rated pods both fit in the best five, so neither is listed twice as one to fix.
    expect(board.top_rated[1]).toMatchObject({ title: 'Sunday Social Meetup', rating_average: 2, views: 12 });
    expect(board.needs_attention).toEqual([]);
    expect(board.created_trend).toHaveLength(7);
    expect(board.totals).toMatchObject({ upcoming: 5, completed: 1, cancelled: 1 });
  });

  it('reads an empty platform as empty charts, not errors', async () => {
    const board = await podDashboardService.load(3);
    expect(board).toMatchObject({ by_type: [], by_mode: [], by_category: [], most_viewed: [], below_minimum: [], attention: { at_risk: 0, below_minimum: 0 } });
    expect(board.revenue_trend.map((d) => d.amount)).toEqual([0, 0, 0]);
  });
});

describe('fillDays', () => {
  it('gives the last days up to the end, in UTC, with the value found or the empty one', () => {
    const end = new Date('2026-12-03T23:30:00Z');
    expect(fillDays(3, new Map([['2026-12-02', 4]]), 0, end)).toEqual([
      { date: '2026-12-01', value: 0 },
      { date: '2026-12-02', value: 4 },
      { date: '2026-12-03', value: 0 },
    ]);
  });
});
