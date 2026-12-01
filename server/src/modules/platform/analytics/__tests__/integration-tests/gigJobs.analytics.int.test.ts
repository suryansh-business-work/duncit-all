/**
 * Analytics > Gig Jobs against a real database: gigs posted by each partner
 * role, the interest they drew, the budgets they name, and the freelancers and
 * categories behind them.
 */
import { Types } from 'mongoose';
import {
  FreelancerProfileModel,
  GigCategoryModel,
  GigInterestModel,
  GigJobModel,
} from '@modules/engagement/gigJob/gigJob.model';
import { gigJobsAnalytics } from '../../entity/gigJobs.analytics';
import { resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const PHOTO = new Types.ObjectId();
const FOOD = new Types.ObjectId();
const MUSIC = new Types.ObjectId();
const DECOR = new Types.ObjectId();
const UNUSED = new Types.ObjectId();
const HOST = new Types.ObjectId();
const OWNER = new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(
    page.breakdowns.filter((item) => item.key === key).flatMap((item) => item.slices.map((s) => [s.key, s.value]))
  );
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  total(
    page.trends
      .filter((item) => item.key === trendKey)
      .flatMap((item) => item.series)
      .filter((item) => item.key === seriesKey)
      .flatMap((item) => item.values)
  );

const gig = (days: number, extra: Record<string, unknown>) => ({
  poster_user_id: HOST,
  poster_role: 'HOST',
  poster_name: 'Hari',
  category_id: PHOTO,
  title: 'Gig',
  event_type: 'EVENT',
  city: 'Delhi',
  budget: null,
  openings: 1,
  contact_phone: '9000000001',
  status: 'OPEN',
  interest_count: 0,
  created_at: ago(days),
  ...extra,
});

const seedGigs = () =>
  GigJobModel.collection.insertMany([
    gig(1, { budget: 5000, openings: 2, interest_count: 7 }),
    gig(2, { event_type: 'WORKSHOP', status: 'CLOSED', interest_count: 4, city: 'Mumbai' }),
    gig(3, { poster_role: 'VENUE_OWNER', poster_user_id: OWNER, category_id: FOOD, budget: 2000, interest_count: 1 }),
    gig(4, { poster_role: 'ECOMM_MANAGER', poster_user_id: new Types.ObjectId(), event_type: 'OTHER', city: '' }),
    // The previous period.
    gig(40, { budget: 1000, openings: 3, interest_count: 2, status: 'CLOSED' }),
    gig(45, { category_id: MUSIC }),
    // Older than both: only what is open or closed right now counts it.
    gig(90, { category_id: MUSIC, status: 'OPEN', interest_count: 50, openings: 9, budget: 99_000 }),
  ]);

const interest = (days: number) => ({
  job_id: new Types.ObjectId(),
  poster_user_id: HOST,
  freelancer_user_id: new Types.ObjectId(),
  freelancer_phone: '9000000002',
  message: 'private words',
  created_at: ago(days),
});

const freelancer = (days: number, categories: Types.ObjectId[], available?: boolean) => ({
  user_id: new Types.ObjectId(),
  display_name: 'Someone',
  category_ids: categories,
  created_at: ago(days),
  ...(available === undefined ? {} : { is_available: available }),
});

const seedPeople = async () => {
  await GigInterestModel.collection.insertMany([interest(1), interest(1), interest(5), interest(40), interest(90)]);
  await FreelancerProfileModel.collection.insertMany([
    freelancer(2, [PHOTO, FOOD], true),
    // Saved before availability was asked: available, as the console shows it.
    freelancer(6, [PHOTO]),
    freelancer(50, [DECOR], false),
    freelancer(200, [], true),
  ]);
};

const seedCategories = () =>
  GigCategoryModel.collection.insertMany(
    [
      { _id: PHOTO, title: 'Photography' },
      { _id: FOOD, title: 'Catering' },
      { _id: MUSIC, title: 'Music' },
      { _id: DECOR, title: 'Decor' },
      // Nothing posted, nothing open, nobody in it: not worth a row.
      { _id: UNUSED, title: 'Magic' },
    ].map((row) => ({ ...row, slug_id: row.title.toLowerCase(), is_active: true }))
  );

describe('gigJobsAnalytics', () => {
  describe('with gigs posted', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await seedCategories();
      await seedGigs();
      await seedPeople();
      page = await gigJobsAnalytics(window);
    });

    it('counts the gigs posted, who posted them and the people they ask for', () => {
      expect(kpi(page, 'gig_posted')).toMatchObject({ value: 4, previous: 2 });
      // Three different posters: the host posted twice.
      expect(kpi(page, 'gig_posters')).toMatchObject({ value: 3, previous: 1 });
      expect(kpi(page, 'gig_openings')).toMatchObject({ value: 5, previous: 4 });
      // Only gigs that name a budget: 5000 and 2000, against 1000.
      expect(kpi(page, 'gig_budget')).toMatchObject({ value: 3500, previous: 1000, format: 'CURRENCY' });
    });

    it('counts open and closed gigs right now, as the Gig Jobs dashboard does', () => {
      expect(kpi(page, 'gig_open')).toMatchObject({ value: 5, previous: null });
      expect(kpi(page, 'gig_closed')).toMatchObject({ value: 2, previous: null });
    });

    it('counts interest by when it was shown and how much each gig drew', () => {
      expect(kpi(page, 'gig_interests')).toMatchObject({ value: 3, previous: 1 });
      expect(kpi(page, 'gig_interests_per_gig')).toMatchObject({ value: 3, previous: 1, format: 'DECIMAL' });
      expect(kpi(page, 'gig_answered_rate')).toMatchObject({ value: 75, previous: 50, format: 'PERCENT' });
    });

    it('counts freelancers, those who joined and those free to work', () => {
      expect(kpi(page, 'gig_freelancers_joined')).toMatchObject({ value: 2, previous: 1 });
      expect(kpi(page, 'gig_freelancers')).toMatchObject({ value: 4, previous: null });
      expect(kpi(page, 'gig_available')).toMatchObject({ value: 3, previous: null });
    });

    it('splits the period’s gigs by poster, event, status, city and interest', () => {
      expect(slices(page, 'gig_by_role')).toEqual({ HOST: 2, VENUE_OWNER: 1, ECOMM_MANAGER: 1 });
      expect(slices(page, 'gig_by_event')).toEqual({ EVENT: 2, WORKSHOP: 1, OTHER: 1 });
      expect(slices(page, 'gig_by_status')).toEqual({ OPEN: 3, CLOSED: 1 });
      expect(slices(page, 'gig_by_city')).toEqual({ Delhi: 2, Mumbai: 1, none: 1 });
      expect(
        page.breakdowns.filter((item) => item.key === 'gig_by_city').flatMap((item) => item.slices.map((s) => s.label))
      ).toEqual(['Delhi', 'Mumbai', null]);
      expect(slices(page, 'gig_interest_bands')).toEqual({ NONE_YET: 1, ONE_TO_TWO: 1, THREE_TO_FIVE: 1, SIX_PLUS: 1 });
    });

    it('draws the same totals over time', () => {
      expect(seriesTotal(page, 'gig_demand', 'gig_posted')).toBe(4);
      expect(seriesTotal(page, 'gig_demand', 'gig_answered')).toBe(3);
      expect(seriesTotal(page, 'gig_supply', 'gig_interests')).toBe(3);
      expect(seriesTotal(page, 'gig_supply', 'gig_freelancers_joined')).toBe(2);
    });

    it('ranks categories by gigs posted, then open, then name, leaving out an empty one', () => {
      expect(page.leaderboard?.columns.map((column) => column.key)).toEqual([
        'gig_category_posted',
        'gig_category_interests',
        'gig_category_open',
        'gig_category_people',
      ]);
      expect(page.leaderboard?.rows).toEqual([
        { id: PHOTO.toHexString(), name: 'Photography', caption: null, values: [3, 11, 2, 2] },
        { id: FOOD.toHexString(), name: 'Catering', caption: null, values: [1, 1, 1, 1] },
        { id: MUSIC.toHexString(), name: 'Music', caption: null, values: [0, 0, 2, 0] },
        { id: DECOR.toHexString(), name: 'Decor', caption: null, values: [0, 0, 0, 1] },
      ]);
    });

    it('links every widget to the Gig Jobs console', () => {
      expect(page.link).toEqual({ surface: 'gig-jobs', path: '/' });
      expect(kpi(page, 'gig_posted')?.link).toEqual({ surface: 'gig-jobs', path: '/gigs' });
      expect(kpi(page, 'gig_interests')?.link).toEqual({ surface: 'gig-jobs', path: '/interests' });
      expect(kpi(page, 'gig_freelancers')?.link).toEqual({ surface: 'gig-jobs', path: '/freelancers' });
      expect(page.leaderboard?.link).toEqual({ surface: 'gig-jobs', path: '/categories' });
      expect(page.kpis.every((item) => item.link)).toBe(true);
      expect(page.trends.every((item) => item.link)).toBe(true);
      expect(page.breakdowns.every((item) => item.link)).toBe(true);
    });
  });

  it('breaks a full tie between categories by name', async () => {
    await seedCategories();
    await FreelancerProfileModel.collection.insertMany([freelancer(1, [FOOD]), freelancer(2, [DECOR])]);

    const page = await gigJobsAnalytics(window);

    expect(page.leaderboard?.rows.map((row) => row.name)).toEqual(['Catering', 'Decor']);
  });

  it('is all zeroes before anybody posts a gig', async () => {
    const page = await gigJobsAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(page.kpis.map(() => 0));
    expect(page.trends.flatMap((item) => item.series).every((item) => total(item.values) === 0)).toBe(true);
    expect(slices(page, 'gig_by_status')).toEqual({ OPEN: 0, CLOSED: 0 });
    expect(slices(page, 'gig_by_city')).toEqual({});
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
