/**
 * A manager reads one person's learning: study days, hours, each recording
 * played with the flags it earned, and one plain sentence. Figures and facts
 * only, never a score, and only for the portals that person works in.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { setAppTimeSettings } from '@utils/app-time';
import { learningResolvers } from '../../learning.resolver';
import { learningUserReport } from '../../learningReport.service';
import { NOW, TODAY, daysAgo, dayOf, flagged, library, portalVideo, progressOf, staffUser, steady, type StaffUser } from './learning.helpers';
import { newId, refusal } from './tutorial.helpers';

const { Query } = learningResolvers;
const WEEK = { from: daysAgo(6), to: TODAY };
const report = (person: StaffUser, over: Record<string, unknown> = {}) => learningUserReport({ user_id: person.id, ...WEEK, ...over });

beforeEach(async () => {
  await enableSupport();
  setAppTimeSettings({ time_zone: null });
});

describe('learningUserReport: a person who studied every day', () => {
  it('answers the figures a manager asks first', async () => {
    const v = await library();
    const asha = await staffUser('Asha', ['CRM_MANAGER']);
    await steady(asha, v);
    const result = await report(asha);
    expect(result).toMatchObject({
      user_id: asha.id,
      name: 'Asha Tester',
      roles: ['CRM_MANAGER'],
      from: WEEK.from,
      to: WEEK.to,
      videos_total: 3,
      videos_completed: 1,
      hours_watched: 0.1,
      active_days: 3,
      streak_days: 3,
      longest_gap_days: 0,
      continuous: true,
      flags: [],
      verdict: 'Watched 3 of 3 videos over 3 of 7 days, no skipping or speeding.',
    });
    expect(result.email).toMatch(/^asha-.*@example\.com$/);
  });

  it('draws the week day by day, with the portal’s progress', async () => {
    const v = await library();
    const asha = await staffUser('Asha', ['CRM_MANAGER']);
    await steady(asha, v);
    const result = await report(asha);
    expect(result.daily.map((point) => [point.date, point.minutes])).toEqual([
      [daysAgo(6), 0],
      [daysAgo(5), 0],
      [daysAgo(4), 0],
      [daysAgo(3), 0],
      [daysAgo(2), 1.7],
      [daysAgo(1), 1.7],
      [TODAY, 1.7],
    ]);
    expect(result.portals).toEqual([expect.objectContaining({ portal: 'crm', label: 'CRM', videos_total: 3, videos_completed: 1, seconds_total: 600 })]);
  });

  it('lists each recording played, the latest first, with what was done to it', async () => {
    const v = await library();
    const asha = await staffUser('Asha', ['CRM_MANAGER']);
    await steady(asha, v);
    const { videos } = await report(asha);
    expect(videos.map((line) => line.title)).toEqual(['One', 'Two', 'Three']);
    expect(videos[0]).toEqual({
      tutorial_id: v.one.id,
      title: 'One',
      portal: 'crm',
      playlist: 'Basics',
      duration_sec: 100,
      coverage_pct: 100,
      completed: true,
      watch_seconds: 100,
      skipped_seconds: 0,
      skip_count: 0,
      avg_speed: 1,
      max_speed: 1,
      sessions: 1,
      first_watched_at: `${TODAY}T06:00:00.000Z`,
      last_watched_at: `${TODAY}T06:00:00.000Z`,
      flags: [],
      view_count: 0,
      like_count: 0,
      comment_count: 0,
    });
    expect(videos[1]).toMatchObject({ title: 'Two', completed: false, coverage_pct: 0 });
  });
});

describe('learningUserReport: the flags', () => {
  it('flags a skip, a fast video and a completion ticked by hand, on the video and in the sentence', async () => {
    const v = await library();
    const bala = await staffUser('Bala', ['CRM_MANAGER']);
    await flagged(bala, v);
    const result = await report(bala);
    expect(Object.fromEntries(result.videos.map((line) => [line.title, line.flags]))).toEqual({
      One: ['manual_tick'],
      Two: ['skipped_ahead'],
      Three: ['sped_through'],
    });
    expect(result.videos.find((line) => line.title === 'Two')).toMatchObject({ skipped_seconds: 80, skip_count: 2 });
    expect(result.videos.find((line) => line.title === 'Three')).toMatchObject({ avg_speed: 3, max_speed: 3 });
    expect(result.verdict).toBe(
      'Watched 3 of 3 videos over 3 of 7 days; skipped ahead in 1 video, watched faster than 2x in 1 video, ticked 1 video as done by hand.'
    );
    // Across all three videos the skip and the speed are small shares; the tick is not.
    expect(result.flags).toEqual(['manual_tick']);
  });

  it('flags a person who sped, hid the tab and muted the sound through most of what they watched', async () => {
    const v = await library();
    const chitra = await staffUser('Chitra', ['CRM_MANAGER']);
    await dayOf(chitra.id, v.one.id, TODAY, { played_sec: 100, wall_sec: 100, fast_sec: 90, hidden_sec: 80, muted_sec: 80, speed_sum: 300, max_speed: 3 });
    const result = await report(chitra);
    expect(result.flags).toEqual(['sped_through', 'mostly_hidden', 'mostly_muted']);
    expect(result.videos[0].flags).toEqual(['sped_through', 'mostly_hidden', 'mostly_muted']);
  });

  it('flags a video finished in far less time than it lasts', async () => {
    const v = await library();
    const dev = await staffUser('Dev', ['CRM_MANAGER']);
    await progressOf(dev.id, v.three.id, { completed: true, wall_seconds: 100 });
    await dayOf(dev.id, v.three.id, TODAY, { played_sec: 300, wall_sec: 100 });
    const result = await report(dev);
    expect(result.flags).toEqual(['too_quick']);
    expect(result.verdict).toBe('Watched 1 of 3 videos over 1 of 7 days; finished 1 video in far less time than they last.');
  });

  it('flags a completion only in the period it happened in', async () => {
    const v = await library();
    const fay = await staffUser('Fay', ['CRM_MANAGER']);
    await progressOf(fay.id, v.one.id, { completed: true, completed_manual: true, completed_at: new Date(NOW.getTime() - 10 * 86_400_000) });
    await dayOf(fay.id, v.one.id, TODAY, { played_sec: 100, wall_sec: 100 });
    expect((await report(fay)).flags).toEqual([]);
    expect((await report(fay, { from: daysAgo(12), to: TODAY })).flags).toEqual(['manual_tick']);
  });

  it('raises no share flag for under ten seconds of watching', async () => {
    const v = await library();
    const gus = await staffUser('Gus', ['CRM_MANAGER']);
    await dayOf(gus.id, v.one.id, TODAY, { played_sec: 8, wall_sec: 8, fast_sec: 8, hidden_sec: 8, muted_sec: 8 });
    expect((await report(gus)).flags).toEqual([]);
  });
});

describe('learningUserReport: gaps, silence and the portals', () => {
  it('says a person who skipped a day did not study continuously, and how long the longest gap was', async () => {
    const v = await library();
    const hal = await staffUser('Hal', ['CRM_MANAGER']);
    await dayOf(hal.id, v.one.id, TODAY, { played_sec: 100 });
    await dayOf(hal.id, v.two.id, daysAgo(3), { played_sec: 100 });
    const result = await report(hal);
    expect(result).toMatchObject({ continuous: false, longest_gap_days: 2, active_days: 2, streak_days: 1 });
  });

  it('does not count a day of under a minute as a study day', async () => {
    const v = await library();
    const ila = await staffUser('Ila', ['CRM_MANAGER']);
    await dayOf(ila.id, v.one.id, TODAY, { played_sec: 59 });
    expect(await report(ila)).toMatchObject({ active_days: 0, continuous: false, streak_days: 0 });
  });

  it('answers a person with no learning in the period plainly', async () => {
    await library();
    const eva = await staffUser('Eva', ['CRM_MANAGER']);
    const result = await report(eva);
    expect(result).toMatchObject({
      active_days: 0,
      continuous: false,
      longest_gap_days: 7,
      hours_watched: 0,
      videos: [],
      flags: [],
      verdict: `No learning activity from ${WEEK.from} to ${WEEK.to}.`,
    });
    expect((await report(eva, { from: TODAY, to: TODAY })).verdict).toBe(`No learning activity on ${TODAY}.`);
  });

  it('reports the portals the person works in, and one when asked', async () => {
    const v = await library();
    const gus = await staffUser('Gus', ['CRM_MANAGER', 'FINANCE_MANAGER']);
    await dayOf(gus.id, v.one.id, TODAY, { played_sec: 100 });
    await dayOf(gus.id, v.money.id, TODAY, { played_sec: 100, portal: 'finance' });
    const all = await report(gus);
    expect(all.videos_total).toBe(4);
    expect(all.videos.map((line) => line.title).sort()).toEqual(['One', 'Refunds']);
    expect(all.portals.map((row) => row.portal)).toEqual(['crm', 'finance']);
    const finance = await report(gus, { portal: ' Finance ' });
    expect(finance.videos_total).toBe(1);
    expect(finance.videos.map((line) => line.title)).toEqual(['Refunds']);
    expect(finance.portals.map((row) => row.portal)).toEqual(['finance']);
  });

  it('leaves out the study of a portal the person no longer works in', async () => {
    const v = await library();
    const hal = await staffUser('Hal', ['CRM_MANAGER']);
    await dayOf(hal.id, v.money.id, TODAY, { played_sec: 100, portal: 'finance' });
    const result = await report(hal);
    expect(result).toMatchObject({ active_days: 0, videos: [], videos_total: 3 });
    expect((await report(hal, { portal: 'finance' })).videos_total).toBe(0);
  });

  it('counts a video in two languages once, with the numbers of both recordings', async () => {
    await portalVideo('crm', 'Calls', { language: 'en', pair_key: 'CALLS', view_count: 3, like_count: 2 });
    const hindi = await portalVideo('crm', 'Calls in Hindi', { language: 'hi', pair_key: 'CALLS', view_count: 1, like_count: 1, comment_count: 1 });
    const ila = await staffUser('Ila', ['CRM_MANAGER']);
    await progressOf(ila.id, hindi.id, { completed: true, wall_seconds: 100 });
    await dayOf(ila.id, hindi.id, TODAY, { played_sec: 100, wall_sec: 100 });
    const result = await report(ila);
    expect(result).toMatchObject({ videos_total: 1, videos_completed: 1, verdict: 'Watched 1 of 1 video over 1 of 7 days, no skipping or speeding.' });
    expect(result.videos).toEqual([expect.objectContaining({ tutorial_id: hindi.id, view_count: 4, like_count: 3, comment_count: 1 })]);
  });
});

describe('learningUserReport: what is refused', () => {
  const code = async (run: () => unknown) => (await refusal(run)).extensions;

  it('refuses a window that ends before it starts, is too long or is not a date', async () => {
    const eva = await staffUser('Eva', ['CRM_MANAGER']);
    expect(await code(() => report(eva, { from: TODAY, to: daysAgo(3) }))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await code(() => report(eva, { from: '2025-01-01', to: TODAY }))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await code(() => report(eva, { from: 'yesterday', to: TODAY }))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('refuses a portal that is not on the list', async () => {
    const eva = await staffUser('Eva', ['CRM_MANAGER']);
    expect(await code(() => report(eva, { portal: 'mweb' }))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'portal' });
  });

  it('answers NOT_FOUND for an unknown or deleted person and BAD_USER_INPUT for a malformed id', async () => {
    const gone = await staffUser('Gone', ['CRM_MANAGER'], { deleted_at: new Date() });
    expect(await code(() => report(gone))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await code(() => learningUserReport({ user_id: newId(), ...WEEK }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await code(() => learningUserReport({ user_id: 'nope', ...WEEK }))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('learningUserReport: who may read it', () => {
  it('lets the platform admins and the Learning manager read anyone’s report', async () => {
    const v = await library();
    const asha = await staffUser('Asha', ['CRM_MANAGER']);
    await steady(asha, v);
    for (const roles of [['SUPER_ADMIN'], ['LEARNING_MANAGER']]) {
      const result = await Query.learningUserReport({}, { user_id: asha.id, ...WEEK }, makeContext({ id: newId(), roles }));
      expect(result).toMatchObject({ user_id: asha.id, active_days: 3 });
    }
  });

  it('refuses the person’s own portal manager, a member and a visitor', async () => {
    const asha = await staffUser('Asha', ['CRM_MANAGER']);
    for (const roles of [['CRM_MANAGER'], ['SUPPORT_MANAGER'], ['USER']]) {
      const error = await refusal(() => Query.learningUserReport({}, { user_id: asha.id, ...WEEK }, makeContext({ id: newId(), roles })));
      expect(error.extensions.code).toBe('FORBIDDEN');
    }
    expect((await refusal(() => Query.learningUserReport({}, { user_id: asha.id, ...WEEK }, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });
});
