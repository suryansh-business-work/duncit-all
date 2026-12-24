/**
 * "How am I doing next to my colleagues": any staff member compares their own
 * learning with the staff who watch the same portal(s). Names, shares, hours and
 * streaks only; the integrity figures stay with the managers.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { setAppTimeSettings } from '@utils/app-time';
import { learningResolvers } from '../../learning.resolver';
import { learningColleagues } from '../../learningColleagues.service';
import { NOW, TODAY, daysAgo, dayOf, portalVideo, progressOf, staffUser, type StaffUser } from './learning.helpers';
import { newId, refusal } from './tutorial.helpers';

const { Query } = learningResolvers;
const read = (viewer: StaffUser, args: Record<string, unknown> = {}) => learningColleagues({ id: viewer.id, roles: viewer.roles }, args, NOW);
const names = (page: { rows: { name: string }[] }) => page.rows.map((row) => row.name.replace(' Tester', ''));

beforeEach(async () => {
  await enableSupport();
  setAppTimeSettings({ time_zone: null });
});

/** Four CRM videos and one finance video, and a CRM team of four with the figures worked out in the tests. */
async function team() {
  const crm = [await portalVideo('crm', 'One'), await portalVideo('crm', 'Two'), await portalVideo('crm', 'Three'), await portalVideo('crm', 'Four')];
  const money = await portalVideo('finance', 'Refunds');
  const asha = await staffUser('Asha', ['CRM_MANAGER']);
  const bala = await staffUser('Bala', ['CRM_MANAGER', 'USER']);
  const chitra = await staffUser('Chitra', ['CRM_MANAGER']);
  const dev = await staffUser('Dev', ['CRM_MANAGER']);
  // Asha and Chitra: half the videos and half an hour. Bala: three quarters and an hour. Dev: nothing.
  for (const person of [asha, chitra]) for (const video of crm.slice(0, 2)) await progressOf(person.id, video.id, { completed: true });
  for (const video of crm.slice(0, 3)) await progressOf(bala.id, video.id, { completed: true });
  await dayOf(asha.id, crm[0].id, TODAY, { played_sec: 900 });
  await dayOf(asha.id, crm[1].id, daysAgo(1), { played_sec: 900 });
  await dayOf(chitra.id, crm[0].id, TODAY, { played_sec: 1800 });
  await dayOf(bala.id, crm[2].id, daysAgo(2), { played_sec: 3600 });
  return { crm, money, asha, bala, chitra, dev };
}

describe('learningColleagues: the ranking', () => {
  it('ranks by the share completed, then the hours, and gives a tie the same rank', async () => {
    const { asha } = await team();
    const page = await read(asha);
    expect(names(page)).toEqual(['Bala', 'Asha', 'Chitra', 'Dev']);
    expect(page.rows.map((row) => [row.percent_complete, row.hours_watched, row.rank])).toEqual([
      [75, 1, 1],
      [50, 0.5, 2],
      [50, 0.5, 2],
      [0, 0, 4],
    ]);
    expect(page.rows.map((row) => [row.videos_completed, row.videos_total])).toEqual([[3, 4], [2, 4], [2, 4], [0, 4]]);
  });

  it('breaks a tie in shares by the hours', async () => {
    const { crm, asha, chitra } = await team();
    await dayOf(chitra.id, crm[1].id, daysAgo(3), { played_sec: 1800 });
    const page = await read(asha);
    expect(names(page)).toEqual(['Bala', 'Chitra', 'Asha', 'Dev']);
    expect(page.rows.map((row) => row.rank)).toEqual([1, 2, 3, 4]);
    expect(page.my_rank).toBe(3);
  });

  it('answers who the viewer is, where they stand and the team’s average and median', async () => {
    const { asha } = await team();
    const page = await read(asha);
    expect(page.me).toMatchObject({ is_me: true, user_id: asha.id, name: 'Asha Tester', rank: 2, percent_complete: 50, active_days: 2, streak_days: 2 });
    expect(page).toMatchObject({ my_rank: 2, team_size: 4, average_percent_complete: 43.8, median_percent_complete: 50, total: 4, has_more: false });
    expect(page.rows.filter((row) => row.is_me).map((row) => row.user_id)).toEqual([asha.id]);
  });

  it('shows each person’s study days, streak and last day of study', async () => {
    const { asha, bala } = await team();
    const page = await read(asha);
    const byName = Object.fromEntries(page.rows.map((row) => [row.name.replace(' Tester', ''), row]));
    expect(byName.Bala).toMatchObject({ active_days: 1, streak_days: 0, last_active_at: `${daysAgo(2)}T06:00:00.000Z` });
    expect(byName.Asha).toMatchObject({ active_days: 2, streak_days: 2, last_active_at: `${TODAY}T06:00:00.000Z` });
    expect(byName.Dev).toMatchObject({ active_days: 0, streak_days: 0, last_active_at: null });
    expect([byName.Asha.user_id, byName.Bala.user_id]).toEqual([asha.id, bala.id]);
  });

  it('counts the hours and study days of the last `days` days only, 30 unless asked', async () => {
    const { crm, asha } = await team();
    await dayOf(asha.id, crm[3].id, daysAgo(10), { played_sec: 3600 });
    const week = await read(asha, { days: 7 });
    expect(week.me).toMatchObject({ hours_watched: 0.5, active_days: 2 });
    const month = await read(asha);
    expect(month.me).toMatchObject({ hours_watched: 1.5, active_days: 3 });
    // Under 7 days is a week, over 90 is 90: the same cap the dashboard has.
    expect((await read(asha, { days: 1 })).me.hours_watched).toBe(0.5);
    expect((await read(asha, { days: 5000 })).me.hours_watched).toBe(1.5);
  });

  it('counts a video in two languages once, and finishing either recording finishes it', async () => {
    const english = await portalVideo('crm', 'Calls', { language: 'en', pair_key: 'CALLS' });
    const hindi = await portalVideo('crm', 'Calls in Hindi', { language: 'hi', pair_key: 'CALLS' });
    const other = await portalVideo('crm', 'Notes');
    const asha = await staffUser('Asha', ['CRM_MANAGER']);
    const bala = await staffUser('Bala', ['CRM_MANAGER']);
    await progressOf(asha.id, hindi.id, { completed: true });
    await progressOf(asha.id, other.id, { completed: true });
    await progressOf(bala.id, english.id, { completed: true });
    await progressOf(bala.id, hindi.id, { completed: true });
    const page = await read(asha);
    const byName = Object.fromEntries(page.rows.map((row) => [row.name.replace(' Tester', ''), row]));
    expect(byName.Asha).toMatchObject({ videos_completed: 2, videos_total: 2, percent_complete: 100 });
    expect(byName.Bala).toMatchObject({ videos_completed: 1, videos_total: 2, percent_complete: 50 });
  });
});

describe('learningColleagues: who is in the team', () => {
  it('is the staff who may watch the portal, never another portal’s staff, a member, a blocked or a deleted account', async () => {
    const { asha, money } = await team();
    const eka = await staffUser('Eka', ['FINANCE_MANAGER']);
    await progressOf(eka.id, money.id, { completed: true });
    await staffUser('Gita', ['CRM_MANAGER'], { status: 'INACTIVE' });
    await staffUser('Hari', ['CRM_MANAGER'], { deleted_at: new Date() });
    await staffUser('Ivan', ['USER']);
    const page = await read(asha);
    expect(names(page)).toEqual(['Bala', 'Asha', 'Chitra', 'Dev']);
    expect(page.team_size).toBe(4);
  });

  it('puts a Learning manager, who watches every portal, in a portal’s team', async () => {
    const { asha } = await team();
    await staffUser('Farah', ['LEARNING_MANAGER']);
    const page = await read(asha, { portal: 'crm' });
    expect(names(page)).toContain('Farah');
    expect(page.rows.find((row) => row.name.startsWith('Farah'))).toMatchObject({ videos_total: 4, roles: ['LEARNING_MANAGER'] });
  });

  it('shows only the staff roles of each person', async () => {
    const { asha } = await team();
    const page = await read(asha);
    expect(page.rows.find((row) => row.name.startsWith('Bala'))?.roles).toEqual(['CRM_MANAGER']);
  });

  it('measures each person on the videos they may watch, within the portals the viewer shares with them', async () => {
    await portalVideo('onboarding', 'Applications');
    const partners = await portalVideo('partners', 'Open your venue');
    const olga = await staffUser('Olga', ['ONBOARDING_MANAGER']);
    const vik = await staffUser('Vik', ['ALL_VENUES_ACCESS']);
    await progressOf(olga.id, partners.id, { completed: true });
    await progressOf(vik.id, partners.id, { completed: true });
    const page = await read(olga);
    expect(page.rows.map((row) => [row.name.replace(' Tester', ''), row.videos_completed, row.videos_total, row.percent_complete, row.rank])).toEqual([
      ['Vik', 1, 1, 100, 1],
      ['Olga', 1, 2, 50, 2],
    ]);
  });

  it('puts the viewer in their own team even when the search or a later page leaves them out', async () => {
    const { dev } = await team();
    const search = await read(dev, { search: 'bala' });
    expect(names(search)).toEqual(['Bala']);
    expect(search.me).toMatchObject({ is_me: true, name: 'Dev Tester', rank: 4 });
    const first = await read(dev, { page_size: 2 });
    expect(names(first)).toEqual(['Bala', 'Asha']);
    expect(first.me).toMatchObject({ is_me: true, user_id: dev.id, rank: 4 });
  });
});

describe('learningColleagues: search and paging', () => {
  it('searches the name and the email, and keeps the ranks and the team figures of the whole team', async () => {
    const { asha, chitra } = await team();
    const byName = await read(asha, { search: '  chit ' });
    expect(byName.rows.map((row) => [row.user_id, row.rank])).toEqual([[chitra.id, 2]]);
    expect(byName).toMatchObject({ total: 1, team_size: 4, my_rank: 2, average_percent_complete: 43.8 });
    expect(names(await read(asha, { search: 'CHITRA-' }))).toEqual(['Chitra']);
    const none = await read(asha, { search: 'nobody' });
    expect(none).toMatchObject({ rows: [], total: 0, has_more: false, my_rank: 2 });
    expect(none.me.user_id).toBe(asha.id);
  });

  it('treats what is typed as text, not as a pattern', async () => {
    const { asha } = await team();
    expect((await read(asha, { search: '.*' })).total).toBe(0);
    expect((await read(asha, { search: '(' })).total).toBe(0);
  });

  it('pages the team and says whether there is more', async () => {
    const { asha } = await team();
    const first = await read(asha, { page_size: 3 });
    expect(names(first)).toEqual(['Bala', 'Asha', 'Chitra']);
    expect(first).toMatchObject({ page: 1, page_size: 3, total: 4, has_more: true });
    const second = await read(asha, { page: 2, page_size: 3 });
    expect(names(second)).toEqual(['Dev']);
    expect(second).toMatchObject({ page: 2, has_more: false });
    expect((await read(asha, { page: 9, page_size: 3 })).rows).toEqual([]);
  });

  it('caps a page at 50, keeps one to at least 1, and starts at 20', async () => {
    const { asha } = await team();
    expect((await read(asha, { page_size: 500 })).page_size).toBe(50);
    expect(await read(asha, { page_size: 0 })).toMatchObject({ page_size: 1, has_more: true });
    expect((await read(asha)).page_size).toBe(20);
    expect((await read(asha, { page: 0 })).page).toBe(1);
  });
});

describe('learningColleagues: who may ask', () => {
  it('refuses a member, a partner and a visitor', async () => {
    await team();
    for (const roles of [['USER'], ['HOST', 'VENUE_OWNER'], ['ECOMM_MANAGER']]) {
      const error = await refusal(() => Query.learningColleagues({}, {}, makeContext({ id: newId(), roles })));
      expect(error.extensions.code).toBe('FORBIDDEN');
    }
    expect((await refusal(() => Query.learningColleagues({}, {}, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });

  it('refuses the colleagues of a portal the person does not work in, and shows nothing of it when no portal is named', async () => {
    const { asha, money } = await team();
    const eka = await staffUser('Eka', ['FINANCE_MANAGER']);
    await progressOf(eka.id, money.id, { completed: true });
    expect((await refusal(() => Query.learningColleagues({}, { portal: 'crm' }, eka.ctx))).extensions.code).toBe('FORBIDDEN');
    expect((await refusal(() => Query.learningColleagues({}, { portal: 'finance' }, asha.ctx))).extensions.code).toBe('FORBIDDEN');
    const own = await Query.learningColleagues({}, {}, eka.ctx);
    expect(names(own)).toEqual(['Eka']);
    expect(JSON.stringify(own)).not.toMatch(/Asha|Bala|Chitra|Dev/);
  });

  it('refuses a portal that is not on the list', async () => {
    const { asha } = await team();
    const error = await refusal(() => Query.learningColleagues({}, { portal: 'mweb' }, asha.ctx));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'portal' });
  });

  it('answers NOT_FOUND for a signed-in id that has no account', async () => {
    await team();
    const error = await refusal(() => Query.learningColleagues({}, {}, makeContext({ id: newId(), roles: ['CRM_MANAGER'] })));
    expect(error.extensions.code).toBe('NOT_FOUND');
  });

  it('answers the viewer’s own team through the resolver, with the email of staff of the portal', async () => {
    const { asha } = await team();
    const page = await Query.learningColleagues({}, { portal: ' CRM ' }, asha.ctx);
    expect(page).toMatchObject({ total: 4, my_rank: 2 });
    for (const row of page.rows) expect(row.email).toMatch(/@example\.com$/);
  });

  it('gives a manager, who watches every portal, the staff of every portal', async () => {
    const { money } = await team();
    const eka = await staffUser('Eka', ['FINANCE_MANAGER']);
    await progressOf(eka.id, money.id, { completed: true });
    const lead = await staffUser('Farah', ['LEARNING_MANAGER']);
    const page = await read(lead);
    expect(names(page)).toEqual(expect.arrayContaining(['Asha', 'Bala', 'Chitra', 'Dev', 'Eka', 'Farah']));
    expect(page.rows.find((row) => row.name.startsWith('Eka'))).toMatchObject({ videos_total: 1, videos_completed: 1, percent_complete: 100 });
  });
});

describe('learningColleagues: what it never tells', () => {
  it('has no skip, speed or integrity figure on any row', async () => {
    const { crm, asha, chitra } = await team();
    await dayOf(chitra.id, crm[3].id, TODAY, { played_sec: 100, fast_sec: 100, skipped_sec: 90, skip_count: 4, hidden_sec: 100, max_speed: 3 });
    const page = await read(asha);
    for (const row of [...page.rows, page.me]) {
      expect(Object.keys(row).sort()).toEqual(
        [
          'active_days',
          'email',
          'hours_watched',
          'is_me',
          'last_active_at',
          'name',
          'percent_complete',
          'rank',
          'roles',
          'streak_days',
          'user_id',
          'videos_completed',
          'videos_total',
        ].sort()
      );
    }
    expect(Object.keys(page).sort()).toEqual(
      ['average_percent_complete', 'has_more', 'median_percent_complete', 'me', 'my_rank', 'page', 'page_size', 'rows', 'team_size', 'total'].sort()
    );
  });
});
