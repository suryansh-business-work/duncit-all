/**
 * Analytics > Content Studio against a real database: what was made in each
 * period, how exports ended and how long they took, what posted reels and pod
 * promotions brought in, and the library as it stands now.
 */
import { Types } from 'mongoose';
import { ReelProjectModel } from '@modules/ai/reel/reel.model';
import { ReelExportModel } from '@modules/ai/reel/reel.export.model';
import { PodBannerModel } from '@modules/crm/marketing/podBanner/podBanner.model';
import { MediaAssetModel } from '@modules/crm/marketing/mediaAsset/mediaAsset.model';
import { OccasionThemeModel } from '@modules/crm/marketing/occasions/occasion.model';
import { PodPromoModel } from '@modules/crm/marketing/podPromo/podPromo.model';
import { SocialPostModel } from '@modules/crm/marketing/social/social.model';
import { SocialScheduledPostModel } from '@modules/crm/marketing/social/social.publish.model';
import { contentStudioAnalytics } from '../../entity/contentStudio.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MINUTE = 60_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 60 * MINUTE);
const window = resolveWindow(30, NOW);

type Over = Record<string, unknown>;

/** Rows go in on the collection, so `created_at` is the day the test says. */
const reel = async (created_at: Date, over: Over = {}) =>
  (await ReelProjectModel.collection.insertOne({ name: 'Reel', created_at, updated_at: created_at, ...over })).insertedId as Types.ObjectId;
const exported = (status: string, created_at: Date, over: Over = {}) =>
  ReelExportModel.collection.insertOne({ project_id: 'p', engine: 'BROWSER', status, completed_at: null, created_at, updated_at: created_at, ...over });
const done = (created_at: Date, minutes: number, over: Over = {}) =>
  exported('READY', created_at, { completed_at: new Date(created_at.getTime() + minutes * MINUTE), ...over });
const banner = (size: string, created_at: Date) =>
  PodBannerModel.collection.insertOne({ name: 'Banner', size, engine: 'TEMPLATE', created_at });
const image = (kind: string, created_at: Date, archived_at: Date | null = null) =>
  MediaAssetModel.collection.insertOne({ name: 'Image', kind, archived_at, created_at });
const look = (key: string, region: string, over: Over = {}) => OccasionThemeModel.create({ key, name: key, region, ...over });
const promo = (status: string, published_at: Date | null, figures: Over = {}) =>
  PodPromoModel.create({ pod_id: new Types.ObjectId(), pod_start: NOW, style: 'SPORT_NIGHT', status, published_at, figures });

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((one) => one.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((one) => one.key === key)?.slices ?? []).map((one) => [one.key, one.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends.find((one) => one.key === trendKey)?.series.find((one) => one.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

/** A post carrying a reel, out on one account, and what its network reported. */
async function posted(reelId: string, published_at: Date, views: number | null, engagement: number, over: Over = {}) {
  const external_id = new Types.ObjectId().toHexString();
  await SocialScheduledPostModel.create({
    status: 'PUBLISHED',
    published_at,
    reel_project_id: reelId,
    targets: [{ account_id: 'a1', platform: 'INSTAGRAM', status: 'PUBLISHED', external_id, published_at }],
    ...over,
  });
  await SocialPostModel.create({ account_id: 'a1', platform: 'INSTAGRAM', external_id, published_at, views, engagement });
}

describe('contentStudioAnalytics', () => {
  it('counts what was made in the period and in the one before', async () => {
    await reel(ago(1));
    await reel(ago(2));
    await reel(ago(40));
    await reel(ago(90));
    await banner('STORY', ago(1));
    await banner('STORY', ago(3));
    await banner('SQUARE', ago(3));
    await banner('PORTRAIT', ago(45));
    await image('LOGO', ago(1));
    await image('PHOTO', ago(50));
    // Archived since: not in the library any more.
    await image('PHOTO', ago(1), ago(0));
    const page = await contentStudioAnalytics(window);

    expect(kpi(page, 'cst_reels')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'cst_banners')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'cst_media_added')).toMatchObject({ value: 1, previous: 1 });
    expect(sum(series(page, 'cst_made', 'cst_reels'))).toBe(2);
    expect(series(page, 'cst_made', 'cst_banners').filter((value) => value > 0)).toEqual([2, 1]);
    expect(sum(series(page, 'cst_made', 'cst_media_added'))).toBe(1);
    expect(slices(page, 'cst_banners_by_size')).toEqual({ PORTRAIT: 0, SQUARE: 1, STORY: 2, LANDSCAPE: 0 });
    expect(page.breakdowns.find((one) => one.key === 'cst_media_by_kind')?.scope).toBe('ALL_TIME');
    expect(slices(page, 'cst_media_by_kind')).toEqual({ LOGO: 1, BACKGROUND: 0, PHOTO: 1, STICKER: 0, VIDEO: 0, AUDIO: 0 });
  });

  it('says how exports ended, and the typical time one took to give its file', async () => {
    await done(ago(1), 2);
    await done(ago(2), 4, { engine: 'CLOUD' });
    await done(ago(3), 30, { engine: 'CLOUD' });
    await exported('FAILED', ago(3), { completed_at: ago(2) });
    // No outcome: still going, and stopped by somebody.
    await exported('RENDERING', ago(0));
    await exported('CANCELLED', ago(4), { completed_at: ago(4) });
    // Kept from before the finish was written down.
    await exported('READY', ago(5));
    await done(ago(40), 10);
    await done(ago(90), 99);
    const page = await contentStudioAnalytics(window);

    expect(kpi(page, 'cst_exports')).toMatchObject({ value: 7, previous: 1 });
    expect(kpi(page, 'cst_export_success')).toMatchObject({ value: 80, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'cst_export_time')).toMatchObject({ value: 4 * MINUTE, previous: 10 * MINUTE, format: 'DURATION', higher_is_better: false });
    expect(sum(series(page, 'cst_export_results', 'cst_exports_ready'))).toBe(4);
    expect(sum(series(page, 'cst_export_results', 'cst_exports_failed'))).toBe(1);
    expect(slices(page, 'cst_exports_by_status')).toEqual({ QUEUED: 0, RENDERING: 1, UPLOADING: 0, READY: 4, FAILED: 1, CANCELLED: 1 });
    expect(slices(page, 'cst_exports_by_engine')).toEqual({ BROWSER: 5, CLOUD: 2 });
  });

  it('reads posted reels as the Marketing console does, and ranks them by views', async () => {
    const diwali = (await reel(ago(50), { name: 'Diwali reel' })).toHexString();
    const jam = (await reel(ago(50), { name: 'Jam night' })).toHexString();
    const deleted = new Types.ObjectId().toHexString();
    await posted(diwali, ago(2), 300, 30);
    await posted(diwali, ago(1), 200, 20);
    await posted(jam, ago(3), null, 9);
    await posted(deleted, ago(3), 100, 1);
    await posted(jam, ago(45), 70, 7);
    // Never went out, and a post that carries no reel.
    await posted(jam, ago(1), 999, 999, { status: 'FAILED' });
    await posted('', ago(1), 999, 999);
    const page = await contentStudioAnalytics(window);

    expect(kpi(page, 'cst_reels_posted')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'cst_reel_views')).toMatchObject({ value: 600, previous: 70 });
    expect(page.leaderboard).toMatchObject({ key: 'cst_top_reels', link: { surface: 'marketing', path: '/analytics/content' } });
    expect(page.leaderboard?.rows.map((row) => [row.name, row.values, row.link])).toEqual([
      ['Diwali reel', [2, 500, 50], { surface: 'marketing', path: `/studio/reels/${diwali}` }],
      [deleted, [1, 100, 1], null],
      ['Jam night', [1, 0, 9], { surface: 'marketing', path: `/studio/reels/${jam}` }],
    ]);
  });

  it('counts pod promotions on the day they went out, with what they brought in', async () => {
    await promo('PUBLISHED', ago(1), { bookings: 3, revenue: 750.4 });
    await promo('PUBLISHED', ago(2), { bookings: 1, revenue: 250.2 });
    await promo('PUBLISHED', ago(40), { bookings: 2, revenue: 99 });
    await promo('SCHEDULED', null, { bookings: 9, revenue: 999 });
    await promo('FAILED', null);
    const page = await contentStudioAnalytics(window);

    expect(kpi(page, 'cst_promos')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'cst_promo_bookings')).toMatchObject({ value: 4, previous: 2 });
    expect(kpi(page, 'cst_promo_revenue')).toMatchObject({ value: 1001, previous: 99, format: 'CURRENCY' });
    expect(series(page, 'cst_promotions', 'cst_promos').filter((value) => value > 0)).toEqual([1, 1]);
    expect(series(page, 'cst_promotions', 'cst_promo_bookings').filter((value) => value > 0)).toEqual([1, 3]);
    expect(slices(page, 'cst_promos_by_status')).toEqual({ PLANNED: 0, BANNER_READY: 0, SCHEDULED: 1, PUBLISHED: 3, SKIPPED: 0, FAILED: 1, CANCELLED: 0 });
  });

  it('counts the looks in the library, and the ones whose dates are still to come', async () => {
    const dates = (from: number, to: number) => ({ starts_at: ago(from), ends_at: ago(to) });
    await look('diwali', 'INDIAN', { schedule_enabled: true, ...dates(-10, -20) });
    await look('holi', 'INDIAN', { schedule_enabled: true, ...dates(3, -3) });
    // Over, switched off, never dated, and put away.
    await look('eid', 'GLOBAL', { schedule_enabled: true, ...dates(20, 10) });
    await look('winter', 'WESTERN', { schedule_enabled: false, ...dates(-10, -20) });
    await look('ours', 'CUSTOM', { schedule_enabled: true });
    await look('old', 'CUSTOM', { schedule_enabled: true, is_archived: true, ...dates(-10, -20) });
    const page = await contentStudioAnalytics(window);

    expect(kpi(page, 'cst_looks_scheduled')).toMatchObject({ value: 2, previous: null });
    expect(slices(page, 'cst_looks_by_region')).toEqual({ INDIAN: 2, NATIONAL: 0, WESTERN: 1, GLOBAL: 1, CUSTOM: 1 });
  });

  it('links every widget to the Marketing console', async () => {
    const page = await contentStudioAnalytics(window);
    expect(page.link).toEqual({ surface: 'marketing', path: '/analytics/content' });
    expect([...page.kpis, ...page.trends, ...page.breakdowns].every((one) => one.link)).toBe(true);
    expect(kpi(page, 'cst_promos')?.link).toEqual({ surface: 'marketing', path: '/publish/pod-promos' });
    expect(kpi(page, 'cst_looks_scheduled')?.link).toEqual({ surface: 'marketing', path: '/occasions' });
  });

  it('is all zeroes, not an error, with nothing made', async () => {
    const page = await contentStudioAnalytics(window);
    expect(page.kpis.every((one) => one.value === 0 && !one.previous)).toBe(true);
    expect(page.trends.flatMap((one) => one.series.flatMap((line) => line.values)).every((value) => value === 0)).toBe(true);
    expect(page.breakdowns.flatMap((one) => one.slices).every((one) => one.value === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
