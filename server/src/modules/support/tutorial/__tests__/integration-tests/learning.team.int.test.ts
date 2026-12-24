/**
 * The team overview a manager reads: one row per staff member over a period,
 * paged by name, each judged on the videos their own roles let them watch.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { setAppTimeSettings } from '@utils/app-time';
import { learningResolvers } from '../../learning.resolver';
import { learningTeamOverview } from '../../learningTeam.service';
import { TODAY, daysAgo, flagged, library, staffUser, steady } from './learning.helpers';
import { newId, refusal } from './tutorial.helpers';

const { Query } = learningResolvers;
const WEEK = { from: daysAgo(6), to: TODAY };
const overview = (over: Record<string, unknown> = {}) => learningTeamOverview({ ...WEEK, ...over });
const names = (page: { rows: { name: string }[] }) => page.rows.map((row) => row.name.replace(' Tester', ''));

beforeEach(async () => {
  await enableSupport();
  setAppTimeSettings({ time_zone: null });
});

/** A CRM team: one who studied steadily, one with flags, one who did nothing; a finance person and a Learning manager. */
async function team() {
  const v = await library();
  const asha = await staffUser('Asha', ['CRM_MANAGER']);
  const bala = await staffUser('Bala', ['CRM_MANAGER']);
  const dev = await staffUser('Dev', ['CRM_MANAGER']);
  const eka = await staffUser('Eka', ['FINANCE_MANAGER']);
  const farah = await staffUser('Farah', ['LEARNING_MANAGER']);
  await steady(asha, v);
  await flagged(bala, v);
  return { v, asha, bala, dev, eka, farah };
}

describe('learningTeamOverview: the rows', () => {
  it('lists the staff who may watch the portal, by name, with each one’s figures and flags', async () => {
    const { asha } = await team();
    const page = await overview({ portal: 'crm' });
    expect(names(page)).toEqual(['Asha', 'Bala', 'Dev', 'Farah']);
    expect(page).toMatchObject({ total: 4, page: 1, page_size: 25, has_more: false });
    expect(page.rows[0]).toEqual({
      user_id: asha.id,
      name: 'Asha Tester',
      roles: ['CRM_MANAGER'],
      videos_completed: 1,
      videos_total: 3,
      percent_complete: 33.3,
      hours_watched: 0.1,
      active_days: 3,
      streak_days: 3,
      last_active_at: `${TODAY}T06:00:00.000Z`,
      flags: [],
    });
    expect(page.rows[1]).toMatchObject({ name: 'Bala Tester', flags: ['manual_tick'], active_days: 3 });
  });

  it('shows a person who did nothing as zeros, not as missing', async () => {
    await team();
    const page = await overview({ portal: 'crm' });
    expect(page.rows[2]).toEqual({
      user_id: expect.any(String),
      name: 'Dev Tester',
      roles: ['CRM_MANAGER'],
      videos_completed: 0,
      videos_total: 3,
      percent_complete: 0,
      hours_watched: 0,
      active_days: 0,
      streak_days: 0,
      last_active_at: null,
      flags: [],
    });
  });

  it('measures a Learning manager, who watches every portal, on the portal asked for', async () => {
    await team();
    const page = await overview({ portal: 'finance' });
    expect(page.rows.map((row) => [row.name.replace(' Tester', ''), row.videos_total])).toEqual([
      ['Eka', 1],
      ['Farah', 1],
    ]);
  });

  it('lists every staff member when no portal is named, each on their own portals, and never a member', async () => {
    await team();
    await staffUser('Ivan', ['USER']);
    const page = await overview();
    expect(names(page)).toEqual(['Asha', 'Bala', 'Dev', 'Eka', 'Farah']);
    const totals = Object.fromEntries(page.rows.map((row) => [row.name.replace(' Tester', ''), row.videos_total]));
    expect(totals).toEqual({ Asha: 3, Bala: 3, Dev: 3, Eka: 1, Farah: 4 });
  });

  it('counts the hours, the study days and the flags of the period asked for only', async () => {
    await team();
    const today = await overview({ portal: 'crm', from: TODAY, to: TODAY });
    expect(today.rows.map((row) => [row.active_days, row.streak_days])).toEqual([[1, 3], [1, 3], [0, 0], [0, 0]]);
    expect(today.rows[1].flags).toEqual(['manual_tick']);
    const earlier = await overview({ portal: 'crm', from: daysAgo(2), to: daysAgo(1) });
    expect(earlier.rows.map((row) => row.active_days)).toEqual([2, 2, 0, 0]);
    // Completed today: a window that ends before it holds no tick.
    expect(earlier.rows[1].flags).toEqual([]);
  });

  it('leaves out a blocked and a deleted account', async () => {
    await team();
    await staffUser('Gita', ['CRM_MANAGER'], { status: 'INACTIVE' });
    await staffUser('Hari', ['CRM_MANAGER'], { deleted_at: new Date() });
    expect(names(await overview({ portal: 'crm' }))).toEqual(['Asha', 'Bala', 'Dev', 'Farah']);
  });

  it('answers an empty team with an empty page', async () => {
    await library();
    expect(await overview({ portal: 'crm' })).toEqual({ rows: [], total: 0, page: 1, page_size: 25, has_more: false });
  });
});

describe('learningTeamOverview: search and paging', () => {
  it('searches the name and the email', async () => {
    const { bala } = await team();
    const byName = await overview({ portal: 'crm', search: ' BAL ' });
    expect(byName.rows.map((row) => row.user_id)).toEqual([bala.id]);
    expect(byName.total).toBe(1);
    expect(names(await overview({ portal: 'crm', search: 'farah-' }))).toEqual(['Farah']);
    expect(await overview({ portal: 'crm', search: 'nobody' })).toMatchObject({ rows: [], total: 0, has_more: false });
    expect((await overview({ portal: 'crm', search: '.*' })).total).toBe(0);
  });

  it('pages by name and says whether there is more', async () => {
    await team();
    const first = await overview({ portal: 'crm', page_size: 3 });
    expect(names(first)).toEqual(['Asha', 'Bala', 'Dev']);
    expect(first).toMatchObject({ total: 4, page_size: 3, has_more: true });
    const second = await overview({ portal: 'crm', page: 2, page_size: 3 });
    expect(names(second)).toEqual(['Farah']);
    expect(second).toMatchObject({ page: 2, has_more: false });
    expect(await overview({ portal: 'crm', page: 9, page_size: 3 })).toMatchObject({ rows: [], total: 4, has_more: false });
  });

  it('caps a page at 100 and keeps one to at least 1', async () => {
    await team();
    expect((await overview({ portal: 'crm', page_size: 1000 })).page_size).toBe(100);
    expect(await overview({ portal: 'crm', page_size: 0 })).toMatchObject({ page_size: 1, has_more: true });
  });
});

describe('learningTeamOverview: what is refused', () => {
  const code = async (run: () => unknown) => (await refusal(run)).extensions;

  it('refuses a portal that is not on the list and a window that is not a window', async () => {
    expect(await code(() => overview({ portal: 'mweb' }))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'portal' });
    expect(await code(() => overview({ from: TODAY, to: daysAgo(2) }))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await code(() => overview({ from: '2025-01-01', to: TODAY }))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('lets the platform admins and the Learning manager read it', async () => {
    await team();
    for (const roles of [['SUPER_ADMIN'], ['LEARNING_MANAGER']]) {
      const page = await Query.learningTeamOverview({}, { ...WEEK, portal: 'crm' }, makeContext({ id: newId(), roles }));
      expect(page.total).toBe(4);
    }
  });

  it('refuses a portal’s own manager, a member and a visitor', async () => {
    await team();
    for (const roles of [['CRM_MANAGER'], ['USER']]) {
      const error = await refusal(() => Query.learningTeamOverview({}, WEEK, makeContext({ id: newId(), roles })));
      expect(error.extensions.code).toBe('FORBIDDEN');
    }
    expect((await refusal(() => Query.learningTeamOverview({}, WEEK, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });
});
