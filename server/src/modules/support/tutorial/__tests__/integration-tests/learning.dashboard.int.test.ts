/**
 * "My learning": the signed-in staff member's own dashboard. Videos are counted
 * once whatever their language, only the portals the person works in count, and
 * the figures come from what the player reported.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { setAppTimeSettings } from '@utils/app-time';
import { learningResolvers } from '../../learning.resolver';
import { myLearningDashboard } from '../../learningDashboard.service';
import { NOW, TODAY, daysAgo, dayOf, portalVideo, progressOf } from './learning.helpers';
import { newId, refusal, tutorial } from './tutorial.helpers';

const { Query } = learningResolvers;
const CRM = ['CRM_MANAGER'];

beforeEach(async () => {
  await enableSupport();
  setAppTimeSettings({ time_zone: null });
});

/** A CRM library of four videos (the fourth in English and in Hindi) and what a person did in it. */
async function library() {
  const one = await portalVideo('crm', 'One', { size_bytes: 1000 });
  const two = await portalVideo('crm', 'Two', { duration_sec: 200, size_bytes: 2000 });
  const three = await portalVideo('crm', 'Three', { duration_sec: 300, size_bytes: 3000, playlist: 'Advanced' });
  const english = await portalVideo('crm', 'Four', { language: 'en', pair_key: 'FOUR', playlist: 'Advanced', size_bytes: 4000, view_count: 3, like_count: 2, comment_count: 1 });
  const hindi = await portalVideo('crm', 'Four in Hindi', { language: 'hi', pair_key: 'FOUR', playlist: 'Advanced', size_bytes: 5000, view_count: 1, like_count: 1 });
  // Not part of a CRM person's learning: a draft, another portal's video and a member video.
  await portalVideo('crm', 'Draft', { status: 'DRAFT' });
  await portalVideo('finance', 'Refunds');
  await tutorial({ title: 'Join a pod' });
  return { one, two, three, english, hindi };
}

/** One finished, one half watched, one finished in Hindi; study on four days (one too short to count). */
async function study(me: string, videos: Awaited<ReturnType<typeof library>>) {
  await progressOf(me, videos.one.id, { completed: true, completed_at: new Date('2026-12-18T05:00:00.000Z') });
  await progressOf(me, videos.two.id, { watched_sec: 50, position_sec: 50 });
  await progressOf(me, videos.hindi.id, { completed: true, completed_at: NOW });
  await dayOf(me, videos.one.id, TODAY, { played_sec: 600, fast_sec: 120, completions: 1 });
  await dayOf(me, videos.two.id, daysAgo(1), { played_sec: 120 });
  await dayOf(me, videos.two.id, daysAgo(2), { played_sec: 30 });
  await dayOf(me, videos.one.id, daysAgo(5), { played_sec: 300 });
  // Study of a video of another portal, and of a member video, is not this person's training.
  await dayOf(me, videos.three.id, TODAY, { portal: 'finance', played_sec: 3600 });
  await dayOf(me, videos.one.id, daysAgo(1), { portal: null, played_sec: 3600 });
}

describe('myLearningDashboard: the figures', () => {
  it('counts videos once, whatever their language, and finishing either recording finishes the video', async () => {
    const me = newId();
    await study(me, await library());
    const dashboard = await myLearningDashboard(me, CRM, undefined, NOW);
    expect(dashboard).toMatchObject({
      videos_total: 4,
      videos_completed: 2,
      videos_in_progress: 1,
      percent_complete: 50,
      hours_total_content: 0.2,
      bytes_total: 10000,
    });
  });

  it('adds up the hours, the study days, the streaks and today’s minutes from the days only of the person’s portals', async () => {
    const me = newId();
    await study(me, await library());
    const dashboard = await myLearningDashboard(me, CRM, 30, NOW);
    // 600 + 120 + 30 + 300 seconds of CRM video; the finance and member video are left out.
    expect(dashboard).toMatchObject({ hours_watched: 0.3, active_days: 3, streak_days: 2, longest_streak_days: 2, today_minutes: 10 });
  });

  it('draws one point per day, oldest first, with the minutes, the fast minutes and the completions', async () => {
    const me = newId();
    await study(me, await library());
    const { daily } = await myLearningDashboard(me, CRM, 7, NOW);
    expect(daily).toHaveLength(7);
    expect(daily[0]).toEqual({ date: daysAgo(6), minutes: 0, videos_completed: 0, fast_minutes: 0 });
    expect(daily[1]).toMatchObject({ date: daysAgo(5), minutes: 5 });
    expect(daily[5]).toMatchObject({ date: daysAgo(1), minutes: 2 });
    expect(daily[6]).toEqual({ date: TODAY, minutes: 10, videos_completed: 1, fast_minutes: 2 });
  });

  it('keeps the window between 7 and 90 days, 30 when left out', async () => {
    const me = newId();
    await study(me, await library());
    const length = async (days?: number) => (await myLearningDashboard(me, CRM, days, NOW)).daily.length;
    expect([await length(), await length(1), await length(12.9), await length(5000)]).toEqual([30, 7, 12, 90]);
  });

  it('counts the study days of the window only, and the streaks over all of them', async () => {
    const me = newId();
    const videos = await library();
    await study(me, videos);
    await dayOf(me, videos.one.id, daysAgo(20), { played_sec: 300 });
    await dayOf(me, videos.two.id, daysAgo(21), { played_sec: 300 });
    expect(await myLearningDashboard(me, CRM, 7, NOW)).toMatchObject({ active_days: 3, longest_streak_days: 2 });
    expect(await myLearningDashboard(me, CRM, 30, NOW)).toMatchObject({ active_days: 5, longest_streak_days: 2 });
  });

  it('shows the progress of each portal and playlist, in the order of the library', async () => {
    const me = newId();
    await study(me, await library());
    const dashboard = await myLearningDashboard(me, CRM, 30, NOW);
    expect(dashboard.portals).toEqual([
      { portal: 'crm', label: 'CRM', videos_total: 4, videos_completed: 2, seconds_total: 700, seconds_watched: 250, bytes_total: 10000 },
    ]);
    expect(dashboard.playlists.map((row) => [row.playlist, row.slug, row.videos_total, row.videos_completed, row.seconds_total])).toEqual([
      ['Advanced', 'advanced', 2, 1, 400],
      ['Basics', 'basics', 2, 1, 300],
    ]);
  });

  it('lists the video to continue and the ones finished lately, newest first, with the numbers of both languages together', async () => {
    const me = newId();
    const videos = await library();
    await study(me, videos);
    const dashboard = await myLearningDashboard(me, CRM, 30, NOW);
    expect(dashboard.continue_watching).toEqual([
      expect.objectContaining({ tutorial_id: videos.two.id, title: 'Two', position_sec: 50, duration_sec: 200, watched_pct: 25, view_count: 0 }),
    ]);
    expect(dashboard.recently_completed.map((item) => item.title)).toEqual(['Four in Hindi', 'One']);
    expect(dashboard.recently_completed[0]).toMatchObject({ tutorial_id: videos.hindi.id, view_count: 4, like_count: 3, comment_count: 1, watched_pct: 100 });
  });

  it('shows nothing finished or in progress for a person who has not started, and keeps every portal row', async () => {
    await library();
    const dashboard = await myLearningDashboard(newId(), CRM, 7, NOW);
    expect(dashboard).toMatchObject({
      videos_total: 4,
      videos_completed: 0,
      videos_in_progress: 0,
      percent_complete: 0,
      hours_watched: 0,
      active_days: 0,
      streak_days: 0,
      longest_streak_days: 0,
      today_minutes: 0,
      continue_watching: [],
      recently_completed: [],
    });
    expect(dashboard.daily.every((point) => point.minutes === 0)).toBe(true);
  });

  it('shows an empty library as zeros, not an error', async () => {
    const dashboard = await myLearningDashboard(newId(), ['SUPPORT_USER'], undefined, NOW);
    expect(dashboard).toMatchObject({ videos_total: 0, percent_complete: 0, hours_total_content: 0, bytes_total: 0, playlists: [] });
    expect(dashboard.portals).toEqual([
      { portal: 'support', label: 'Support', videos_total: 0, videos_completed: 0, seconds_total: 0, seconds_watched: 0, bytes_total: 0 },
      // A support seat opens the Admin console too, so its training is theirs to watch.
      { portal: 'admin', label: 'Admin', videos_total: 0, videos_completed: 0, seconds_total: 0, seconds_watched: 0, bytes_total: 0 },
    ]);
  });

  it('caps what is listed to continue at 8 videos', async () => {
    const me = newId();
    for (let index = 0; index < 10; index += 1) {
      const video = await portalVideo('crm', `Video ${index}`);
      await progressOf(me, video.id, { watched_sec: 10, position_sec: 10, last_watched_at: new Date(NOW.getTime() - index * 60_000) });
    }
    const { continue_watching: list } = await myLearningDashboard(me, CRM, 30, NOW);
    expect(list).toHaveLength(8);
    expect(list.map((item) => item.title)).toEqual(Array.from({ length: 8 }, (_, index) => `Video ${index}`));
  });
});

describe('myLearningDashboard: who may ask', () => {
  it('answers a staff member with their own dashboard, from the resolver', async () => {
    const me = newId();
    await study(me, await library());
    const dashboard = await Query.myLearningDashboard({}, { days: 7 }, makeContext({ id: me, roles: CRM }));
    expect(dashboard).toMatchObject({ videos_total: 4, videos_completed: 2 });
    expect(dashboard.daily).toHaveLength(7);
  });

  it('never shows one person another’s progress', async () => {
    const me = newId();
    await study(me, await library());
    const other = await Query.myLearningDashboard({}, {}, makeContext({ id: newId(), roles: CRM }));
    expect(other).toMatchObject({ videos_completed: 0, hours_watched: 0, continue_watching: [] });
  });

  it('refuses a member, a partner and a visitor', async () => {
    await library();
    for (const roles of [['USER'], ['HOST', 'VENUE_OWNER']]) {
      expect((await refusal(() => Query.myLearningDashboard({}, {}, makeContext({ id: newId(), roles })))).extensions.code).toBe('FORBIDDEN');
    }
    expect((await refusal(() => Query.myLearningDashboard({}, {}, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a malformed user id', async () => {
    expect((await refusal(() => myLearningDashboard('not-an-id', CRM, 7, NOW))).extensions.code).toBe('BAD_USER_INPUT');
  });
});
