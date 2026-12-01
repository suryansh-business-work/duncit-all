/**
 * Analytics > Ads against a real database: requests and decisions by period,
 * the wait for a decision, what ads are worth, what is live, scheduled or
 * overdue right now, and the advertisers behind them.
 */
import { Types } from 'mongoose';
import { AdRequestModel } from '@modules/ads/ads.model';
import { UserModel } from '@modules/access/user/user.model';
import { adsAnalytics } from '../../entity/ads.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - HOUR);
const ahead = (days: number) => new Date(NOW.getTime() + days * DAY + HOUR);
const window = resolveWindow(30, NOW);

const BRAND_OWNER = new Types.ObjectId();
const AGENCY = new Types.ObjectId();
const GONE = new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((slice) => [slice.key, slice.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === seriesKey)
    ?.values.reduce((sum, value) => sum + value, 0);

interface Seed {
  by: Types.ObjectId;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created: Date;
  reviewed?: Date;
  start: Date;
  end: Date;
  estimated: number;
  approved?: number;
  position?: string;
  kind?: string;
  media?: string;
  brand?: string;
}

const seedAds = (rows: Seed[]) =>
  AdRequestModel.collection.insertMany(
    rows.map((row) => ({
      trace_id: String(new Types.ObjectId()),
      ad_title: 'An ad',
      submitted_by: row.by,
      status: row.status,
      created_at: row.created,
      reviewed_at: row.reviewed ?? null,
      start_at: row.start,
      end_at: row.end,
      estimated_cost: row.estimated,
      approved_cost: row.approved ?? null,
      position: row.position ?? 'HOME_BOTTOM',
      ...(row.kind ? { ad_kind: row.kind } : {}),
      ad_type: row.media ?? 'IMAGE',
      brand_name: row.brand ?? null,
    }))
  );

async function seed() {
  await UserModel.collection.insertMany([
    { _id: AGENCY, profile: { first_name: 'Nila', last_name: 'Rao' }, metadata: {} },
    { _id: BRAND_OWNER, profile: { first_name: 'Om', last_name: 'Das' }, metadata: {} },
  ]);
  await seedAds([
    // Live, reviewed two hours after it was sent.
    {
      by: BRAND_OWNER,
      status: 'APPROVED',
      created: ago(5),
      reviewed: new Date(ago(5).getTime() + 2 * HOUR),
      start: ago(2),
      end: ahead(3),
      estimated: 1000,
      approved: 1200,
      kind: 'PRODUCT_AD',
      brand: 'Pawsome',
    },
    // Scheduled, reviewed four hours after it was sent.
    {
      by: BRAND_OWNER,
      status: 'APPROVED',
      created: ago(6),
      reviewed: new Date(ago(6).getTime() + 4 * HOUR),
      start: ahead(4),
      end: ahead(8),
      estimated: 500,
      approved: 500,
      kind: 'BRAND_AD',
      brand: 'Pawsome',
      position: 'STATUS',
      media: 'VIDEO',
    },
    // Ended, and approved before approval prices were kept.
    {
      by: AGENCY,
      status: 'APPROVED',
      created: ago(20),
      reviewed: new Date(ago(20).getTime() + 3 * HOUR),
      start: ago(15),
      end: ago(10),
      estimated: 700,
    },
    {
      by: AGENCY,
      status: 'REJECTED',
      created: ago(4),
      reviewed: new Date(ago(4).getTime() + 3 * HOUR),
      start: ahead(1),
      end: ahead(2),
      estimated: 300,
      kind: 'PLACEMENT',
      position: 'SIDEBAR',
    },
    // Waiting, its start already gone by.
    { by: GONE, status: 'PENDING', created: ago(3), start: ago(1), end: ahead(4), estimated: 50, position: 'STATUS' },
    // Waiting from before the period.
    { by: AGENCY, status: 'PENDING', created: ago(100), start: ahead(5), end: ahead(9), estimated: 80 },
    // The previous period: sent then, rejected in it.
    {
      by: AGENCY,
      status: 'REJECTED',
      created: ago(40),
      reviewed: new Date(ago(40).getTime() + 10 * HOUR),
      start: ago(30),
      end: ago(29),
      estimated: 400,
    },
    // Sent in the previous period, decided in this one.
    {
      by: AGENCY,
      status: 'APPROVED',
      created: ago(31),
      reviewed: ago(29),
      start: ago(28),
      end: ago(27),
      estimated: 250,
      approved: 260,
    },
  ]);
}

describe('adsAnalytics', () => {
  it('counts requests and decisions by the day each happened', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(kpi(page, 'ads_submitted')).toMatchObject({ value: 5, previous: 2 });
    expect(kpi(page, 'ads_approved')).toMatchObject({ value: 4, previous: 0 });
    expect(kpi(page, 'ads_rejected')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
    expect(kpi(page, 'ads_approval_rate')).toMatchObject({ value: 80, previous: 0, format: 'PERCENT' });
    // 2, 4, 3, 3 and 48 hours over five decisions, against one of 10 hours.
    expect(kpi(page, 'ads_review_days')).toMatchObject({
      value: 0.5,
      previous: 0.4,
      format: 'DAYS',
      higher_is_better: false,
    });
  });

  it('adds up what was quoted and what was approved', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(kpi(page, 'ads_estimated')).toMatchObject({ value: 2550, previous: 650, format: 'CURRENCY' });
    expect(kpi(page, 'ads_approved_cost')).toMatchObject({ value: 1960, previous: 0, format: 'CURRENCY' });
  });

  it('reads what is waiting, live and scheduled from the dates, right now', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(kpi(page, 'ads_pending')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    expect(kpi(page, 'ads_overdue')).toMatchObject({ value: 1, previous: null, higher_is_better: false });
    expect(kpi(page, 'ads_live')).toMatchObject({ value: 1, previous: null });
    expect(kpi(page, 'ads_live_value')).toMatchObject({ value: 1200, previous: null, format: 'CURRENCY' });
    expect(kpi(page, 'ads_scheduled')).toMatchObject({ value: 1, previous: null });
  });

  it('splits the period’s requests by status, placement, kind and media', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(slices(page, 'ads_by_status')).toEqual({ PENDING: 1, APPROVED: 1, LIVE: 1, EXPIRED: 1, REJECTED: 1 });
    expect(slices(page, 'ads_by_position')).toEqual({
      AUTO: 0,
      HOME_BOTTOM: 2,
      SIDEBAR: 1,
      EXPLORE_SCROLL: 0,
      STATUS: 2,
      VENUE_LIST: 0,
      CLUB_LIST: 0,
      POD_LIST: 0,
      POD_DETAILS: 0,
    });
    expect(slices(page, 'ads_worth_by_position')).toMatchObject({ HOME_BOTTOM: 1700, SIDEBAR: 300, STATUS: 550, AUTO: 0 });
    expect(breakdownOf(page, 'ads_worth_by_position')?.format).toBe('CURRENCY');
    // A request from before ad kinds existed is a placement.
    expect(slices(page, 'ads_by_kind')).toEqual({ PLACEMENT: 3, PRODUCT_AD: 1, BRAND_AD: 1 });
    expect(slices(page, 'ads_by_media')).toEqual({ IMAGE: 4, VIDEO: 1 });
  });

  it('draws the period’s totals over its buckets', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(seriesTotal(page, 'ads_requests', 'ads_submitted')).toBe(5);
    expect(seriesTotal(page, 'ads_requests', 'ads_approved')).toBe(4);
    expect(seriesTotal(page, 'ads_requests', 'ads_rejected')).toBe(1);
    expect(seriesTotal(page, 'ads_worth', 'ads_estimated')).toBe(2550);
    expect(seriesTotal(page, 'ads_worth', 'ads_approved_cost')).toBe(1960);
    expect(page.trends.map((item) => item.format)).toEqual(['COUNT', 'CURRENCY']);
  });

  it('ranks advertisers by what their ads were quoted, named by brand, then by account', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(page.leaderboard?.rows).toMatchObject([
      { id: String(BRAND_OWNER), name: 'Pawsome', values: [2, 2, 0, 1500, 1700] },
      { id: String(AGENCY), name: 'Nila Rao', values: [2, 1, 1, 1000, 0] },
      { id: String(GONE), name: '', values: [1, 0, 0, 50, 0] },
    ]);
  });

  it('links every widget to Marketing’s ads pages', async () => {
    await seed();
    const page = await adsAnalytics(window);

    expect(page.link).toEqual({ surface: 'marketing', path: '/ads-approvals' });
    expect(kpi(page, 'ads_live')?.link).toEqual({ surface: 'marketing', path: '/live-ads' });
    expect(kpi(page, 'ads_live_value')?.link).toEqual({ surface: 'marketing', path: '/live-ads' });
    expect(page.leaderboard?.link).toEqual({ surface: 'marketing', path: '/ads-approvals' });
    expect([...page.kpis, ...page.trends, ...page.breakdowns].filter((widget) => !widget.link)).toEqual([]);
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await adsAnalytics(window);

    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.filter((item) => item.value !== 0)).toEqual([]);
    expect(page.breakdowns.flatMap((item) => item.slices).filter((slice) => slice.value !== 0)).toEqual([]);
    expect(page.trends.flatMap((item) => item.series.flatMap((line) => line.values)).filter((value) => value !== 0)).toEqual([]);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
