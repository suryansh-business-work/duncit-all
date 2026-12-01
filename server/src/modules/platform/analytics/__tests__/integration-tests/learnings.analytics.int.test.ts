/**
 * Analytics > Learnings against a real database: engagement by period for the
 * videos that still exist, the splits by topic and language, and the videos
 * ranked the way Support > Learnings > Insights ranks them.
 */
import { Types } from 'mongoose';
import { ShortLinkModel } from '@modules/crm/marketing/shortLink.model';
import { ShortLinkClickModel } from '@modules/crm/marketing/shortLinkClick.model';
import { TutorialModel, TutorialTopicModel } from '@modules/support/tutorial/tutorial.model';
import {
  TutorialActivityModel,
  TutorialCommentModel,
  TutorialLikeModel,
  TutorialRatingModel,
  TutorialSaveModel,
  TutorialViewModel,
} from '@modules/support/tutorial/tutorialEngagement.model';
import { learningsAnalytics } from '../../entity/learnings.analytics';
import { dayKeyIn, resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const id = () => new Types.ObjectId();
const [ONE, TWO, DRAFT, UNTOUCHED, GONE] = [id(), id(), id(), id(), id()];
const [AMY, BEN, CAT] = [id(), id(), id()];

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((b) => b.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

const video = (_id: Types.ObjectId, title: string, topic: string, language: 'en' | 'hi', status: string) => ({
  _id, title, topic, language, status, video_url: 'https://x.test/v.mp4', created_at: ago(200),
});
const on = (tutorial_id: Types.ObjectId, user_id: Types.ObjectId, at: Date) => ({ tutorial_id, user_id, created_at: at });
const act = (tutorial_id: Types.ObjectId, user_id: Types.ObjectId, kind: string, at: Date) => ({
  ...on(tutorial_id, user_id, at), kind, day: dayKeyIn(at, window.zone),
});
const view = (tutorial_id: Types.ObjectId, user_id: Types.ObjectId, at: Date, completed?: boolean) => ({
  tutorial_id, user_id, watched_at: at, ...(completed === undefined ? {} : { completed }),
});
const rating = (tutorial_id: Types.ObjectId, user_id: Types.ObjectId, at: Date, helpful: boolean) => ({
  tutorial_id, user_id, helpful, created_at: at, updated_at: at,
});

async function seed() {
  await TutorialTopicModel.collection.insertMany([{ key: 'joining', label: 'Joining pods', sort_order: 0, is_active: true }]);
  await TutorialModel.collection.insertMany([
    video(ONE, 'How to join', 'joining', 'en', 'PUBLISHED'),
    // Its topic has been removed since, so it is named by its key.
    video(TWO, 'Kaise jude', 'removed', 'hi', 'PUBLISHED'),
    video(DRAFT, 'Back in draft', 'joining', 'en', 'DRAFT'),
    video(UNTOUCHED, 'Nobody came', 'joining', 'en', 'PUBLISHED'),
  ]);
  await TutorialViewModel.collection.insertMany([
    view(ONE, AMY, ago(1), true),
    // Rows from before completion was recorded count as played through.
    view(ONE, BEN, ago(2)),
    view(ONE, CAT, ago(3), false),
    view(TWO, AMY, ago(4), true),
    view(DRAFT, AMY, ago(5), true),
    view(TWO, BEN, ago(40), true),
    // Before both periods, and for a video that no longer exists.
    view(TWO, CAT, ago(70), true),
    view(GONE, CAT, ago(1), true),
  ]);
  await TutorialLikeModel.collection.insertMany([on(ONE, AMY, ago(1)), on(TWO, BEN, ago(45)), on(GONE, AMY, ago(1))]);
  await TutorialSaveModel.collection.insertMany([on(ONE, AMY, ago(1)), on(ONE, BEN, ago(2))]);
  await TutorialCommentModel.collection.insertMany([
    { ...on(ONE, AMY, ago(1)), text: 'nice', deleted_at: null },
    { ...on(ONE, AMY, ago(1)), text: 'gone', deleted_at: ago(0) },
  ]);
  await TutorialRatingModel.collection.insertMany([
    rating(ONE, AMY, ago(1), true),
    rating(ONE, BEN, ago(1), false),
    rating(TWO, AMY, ago(2), true),
    rating(TWO, BEN, ago(50), false),
  ]);
  await TutorialActivityModel.collection.insertMany([
    act(ONE, AMY, 'PLAY', ago(1)),
    act(ONE, BEN, 'PLAY', ago(2)),
    act(ONE, CAT, 'PLAY', ago(3)),
    act(TWO, AMY, 'PLAY', ago(4)),
    act(UNTOUCHED, AMY, 'SHARE', ago(4)),
    act(ONE, AMY, 'SHARE', ago(1)),
    act(ONE, AMY, 'DOWNLOAD', ago(1)),
    act(TWO, BEN, 'PLAY', ago(40)),
    act(TWO, BEN, 'SHARE', ago(41)),
    act(GONE, BEN, 'PLAY', ago(1)),
    act(ONE, BEN, 'PLAY', ago(75)),
  ]);
  const [shared, other] = [id(), id()];
  await ShortLinkModel.collection.insertMany([
    { _id: shared, code: 'lrn1', label: 'Learning', share_target: 'TUTORIAL', share_key: 'TUTORIAL:1' },
    { _id: other, code: 'pod1', label: 'Pod', share_target: 'POD', share_key: 'POD:1' },
  ] as never[]);
  await ShortLinkClickModel.collection.insertMany([
    { click_id: 'a', code: 'lrn1', short_link_id: shared, clicked_at: ago(1) },
    { click_id: 'b', code: 'lrn1', short_link_id: shared, clicked_at: ago(33) },
    { click_id: 'c', code: 'pod1', short_link_id: other, clicked_at: ago(1) },
  ] as never[]);
}

describe('learningsAnalytics', () => {
  it('counts what members did in the period, with the previous period beside it', async () => {
    await seed();
    const page = await learningsAnalytics(window);

    expect(kpi(page, 'lrn_views')).toMatchObject({ value: 5, previous: 1, format: 'COUNT' });
    expect(kpi(page, 'lrn_viewers')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'lrn_plays')).toMatchObject({ value: 4, previous: 1 });
    // Four views played through and four plays.
    expect(kpi(page, 'lrn_completion_rate')).toMatchObject({ value: 100, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'lrn_likes')).toMatchObject({ value: 1, previous: 1 });
    expect(kpi(page, 'lrn_saves')).toMatchObject({ value: 2, previous: 0 });
    expect(kpi(page, 'lrn_comments')).toMatchObject({ value: 1, previous: 0 });
    expect(kpi(page, 'lrn_shares')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'lrn_downloads')).toMatchObject({ value: 1, previous: 0 });
    expect(kpi(page, 'lrn_helpful_rate')).toMatchObject({ value: 66.7, previous: 0 });
    expect(kpi(page, 'lrn_link_clicks')).toMatchObject({ value: 1, previous: 1 });
    expect(kpi(page, 'lrn_published')).toMatchObject({ value: 3, previous: null });
  });

  it('never reports a completion rate above 100%', async () => {
    await seed();
    await TutorialActivityModel.deleteMany({ user_id: { $in: [AMY, BEN] } });
    const page = await learningsAnalytics(window);
    // Four finished views against the one play left in the period.
    expect(kpi(page, 'lrn_completion_rate')?.value).toBe(100);
  });

  it('draws each day of the period once', async () => {
    await seed();
    const page = await learningsAnalytics(window);

    expect(page.trends.map((t) => t.key)).toEqual(['lrn_watching', 'lrn_engagement', 'lrn_reach']);
    expect(sum(series(page, 'lrn_watching', 'lrn_plays'))).toBe(4);
    expect(sum(series(page, 'lrn_watching', 'lrn_views'))).toBe(5);
    expect(sum(series(page, 'lrn_watching', 'lrn_completed'))).toBe(4);
    expect(sum(series(page, 'lrn_engagement', 'lrn_saves'))).toBe(2);
    expect(sum(series(page, 'lrn_reach', 'lrn_link_clicks'))).toBe(1);
    const yesterday = window.buckets.indexOf(dayKeyIn(ago(1), window.zone));
    expect(series(page, 'lrn_reach', 'lrn_shares')[yesterday]).toBe(1);
  });

  it('splits views by topic and language, completion and ratings, and videos by topic', async () => {
    await seed();
    const page = await learningsAnalytics(window);

    expect(breakdownOf(page, 'lrn_views_by_topic')?.slices).toEqual([
      { key: 'joining', label: 'Joining pods', value: 4 },
      { key: 'removed', label: 'removed', value: 1 },
    ]);
    expect(slices(page, 'lrn_views_by_language')).toEqual({ en: 4, hi: 1 });
    expect(slices(page, 'lrn_completion')).toEqual({ COMPLETED: 4, NOT_COMPLETED: 1 });
    expect(slices(page, 'lrn_ratings')).toEqual({ HELPFUL: 2, NOT_HELPFUL: 1 });
    expect(breakdownOf(page, 'lrn_videos_by_topic')).toMatchObject({ scope: 'ALL_TIME' });
    expect(slices(page, 'lrn_videos_by_topic')).toEqual({ joining: 2, removed: 1 });
  });

  it('ranks the watched videos, most views first, and leaves the unwatched out', async () => {
    await seed();
    const rows = (await learningsAnalytics(window)).leaderboard?.rows ?? [];

    expect(rows.map((row) => row.name)).toEqual(['How to join', 'Kaise jude', 'Back in draft']);
    expect(rows[0]).toMatchObject({
      id: ONE.toHexString(),
      caption: 'Joining pods',
      values: [3, 3, 1, 2, 1, 50],
      link: { surface: 'support', path: `/learnings/insights?learning=${ONE.toHexString()}` },
    });
    expect(rows[1]).toMatchObject({ caption: 'removed', values: [1, 1, 0, 0, 0, 100] });
    expect(rows[2]).toMatchObject({ values: [1, 0, 0, 0, 0, 0] });
  });

  it('breaks a tie by plays, then by title', async () => {
    await TutorialModel.collection.insertMany([
      video(ONE, 'B', 'joining', 'en', 'PUBLISHED'),
      video(TWO, 'A', 'joining', 'en', 'PUBLISHED'),
      video(DRAFT, 'C', 'joining', 'en', 'PUBLISHED'),
    ]);
    await TutorialActivityModel.collection.insertMany([
      act(ONE, AMY, 'PLAY', ago(1)),
      act(TWO, AMY, 'PLAY', ago(1)),
      act(DRAFT, AMY, 'PLAY', ago(1)),
      act(DRAFT, BEN, 'PLAY', ago(1)),
    ]);
    const rows = (await learningsAnalytics(window)).leaderboard?.rows ?? [];
    expect(rows.map((row) => row.name)).toEqual(['C', 'A', 'B']);
  });

  it('compares with the same dates last year when asked to', async () => {
    await seed();
    await TutorialViewModel.collection.insertMany([view(ONE, id(), ago(366), true)] as never[]);
    const page = await learningsAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(page, 'lrn_views')).toMatchObject({ value: 5, previous: 1 });
    expect(kpi(page, 'lrn_plays')).toMatchObject({ value: 4, previous: 0 });
  });

  it('links every widget to Support', async () => {
    await seed();
    const page = await learningsAnalytics(window);
    expect(page.link).toEqual({ surface: 'support', path: '/learnings/insights' });
    expect(kpi(page, 'lrn_published')?.link).toEqual({ surface: 'support', path: '/learnings' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
  });

  it('reads an empty database as zeros', async () => {
    const page = await learningsAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.trends.every((t) => t.series.every((s) => sum(s.values) === 0))).toBe(true);
    expect(slices(page, 'lrn_views_by_topic')).toEqual({});
    expect(slices(page, 'lrn_views_by_language')).toEqual({ en: 0, hi: 0 });
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
