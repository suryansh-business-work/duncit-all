/**
 * The video library of the Learning console and its two bulk actions. The Support
 * and Website seats change every recording; the Learning manager only the
 * staff-only ones filed under a portal. The server decides, never the screen.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { TutorialModel } from '../../tutorial.model';
import { learningResolvers } from '../../learning.resolver';
import { portalVideo, progressOf } from './learning.helpers';
import { counters, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = learningResolvers;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const table = (ctx: ReturnType<typeof as>, args: Record<string, unknown> = {}) => Query.learningVideosTable({}, args, ctx);
const titles = (page: { rows: { title: string }[] }) => page.rows.map((row) => row.title);
const code = async (run: () => unknown) => (await refusal(run)).extensions.code;

beforeEach(enableSupport);
afterEach(() => jest.restoreAllMocks());

/** Staff videos of CRM and finance, a Partners video in English and Hindi, and a member video under no portal. */
async function library() {
  const a = await portalVideo('crm', 'A', { sort_order: 2, size_bytes: 1000, play_count: 7, view_count: 5, like_count: 3, comment_count: 2 });
  const b = await portalVideo('crm', 'B', { sort_order: 1, size_bytes: 2000, duration_sec: 200, status: 'DRAFT' });
  const c = await portalVideo('finance', 'C', { playlist: 'Money', size_bytes: 3000, duration_sec: 300 });
  const open = await tutorial({ title: 'Open', audience: 'PUBLIC', portal: 'partners', playlist: 'Venues', language: 'en', pair_key: 'OPEN', size_bytes: 4000, duration_sec: 400 });
  const hindi = await tutorial({ title: 'Open (Hindi)', audience: 'PUBLIC', portal: 'partners', playlist: 'Venues', language: 'hi', pair_key: 'OPEN', size_bytes: 5000, duration_sec: 400 });
  const member = await tutorial({ title: 'Join a pod', size_bytes: 500, duration_sec: 50 });
  return { a, b, c, open, hindi, member };
}

describe('learningVideosTable: who sees what', () => {
  it('shows every recording to the seats that write them, each one changeable', async () => {
    await library();
    for (const role of ['SUPPORT_MANAGER', 'WEBSITE_MANAGER', 'SUPER_ADMIN', 'CITY_ADMIN']) {
      const page = await table(as(role));
      expect(page.total).toBe(6);
      expect(page.rows.every((row) => row.editable)).toBe(true);
    }
  });

  it('shows the Learning manager the recordings filed under a portal, and lets them change the staff-only ones only', async () => {
    await library();
    const page = await table(as('LEARNING_MANAGER'));
    expect(titles(page).sort()).toEqual(['A', 'B', 'C', 'Open', 'Open (Hindi)']);
    expect(Object.fromEntries(page.rows.map((row) => [row.title, row.editable]))).toEqual({ A: true, B: true, C: true, Open: false, 'Open (Hindi)': false });
  });

  it('refuses another console’s staff, a member and a visitor', async () => {
    await library();
    expect(await code(() => table(as('CRM_MANAGER')))).toBe('FORBIDDEN');
    expect(await code(() => table(as('USER')))).toBe('FORBIDDEN');
    expect(await code(() => table(makeContext()))).toBe('UNAUTHENTICATED');
  });
});

describe('learningVideosTable: the rows', () => {
  it('gives each recording its fields flat, with the numbers a manager reads', async () => {
    const { a } = await library();
    await progressOf(newId(), a.id, { completed: true });
    await progressOf(newId(), a.id, { completed: true });
    await progressOf(newId(), a.id, { watched_sec: 40 });
    const page = await table(as('SUPPORT_MANAGER'), { portal: 'crm', query: { sort_by: 'view_count', sort_dir: 'desc' } });
    expect(page.rows[0]).toMatchObject({
      id: a.id,
      title: 'A',
      description: 'How to join',
      portal: 'crm',
      playlist: 'Basics',
      language: 'en',
      pair_key: null,
      status: 'PUBLISHED',
      audience: 'STAFF',
      sort_order: 2,
      duration_sec: 100,
      size_bytes: 1000,
      play_count: 7,
      view_count: 5,
      completions: 2,
      like_count: 3,
      comment_count: 2,
      chapters: [],
      editable: true,
    });
    expect(page.rows[0].tutorial).toMatchObject({ id: a.id, view_count: 5 });
    expect(page.rows[0].created_at).toBeTruthy();
    expect(page.rows[1]).toMatchObject({ title: 'B', status: 'DRAFT', completions: 0 });
  });

  it('totals what the library holds over every row of the filter, not just the page', async () => {
    await library();
    const support = as('SUPPORT_MANAGER');
    const page = await table(support, { query: { page_size: 2 } });
    expect(page.rows).toHaveLength(2);
    expect(page.totals).toEqual({ recordings: 6, videos: 5, published: 5, drafts: 1, total_seconds: 1450, total_bytes: 15500 });
    expect((await table(as('LEARNING_MANAGER'))).totals).toEqual({ recordings: 5, videos: 4, published: 4, drafts: 1, total_seconds: 1400, total_bytes: 15000 });
    expect((await table(support, { portal: 'crm' })).totals).toEqual({ recordings: 2, videos: 2, published: 1, drafts: 1, total_seconds: 300, total_bytes: 3000 });
  });

  it('totals an empty library as zeros', async () => {
    expect((await table(as('SUPPORT_MANAGER'))).totals).toEqual({ recordings: 0, videos: 0, published: 0, drafts: 0, total_seconds: 0, total_bytes: 0 });
  });

  it('narrows by portal and by status, and refuses a portal that is not on the list', async () => {
    await library();
    const support = as('SUPPORT_MANAGER');
    expect(titles(await table(support, { portal: ' CRM ' })).sort()).toEqual(['A', 'B']);
    expect(titles(await table(support, { portal: 'crm', status: 'DRAFT' }))).toEqual(['B']);
    expect(titles(await table(support, { status: 'DRAFT' }))).toEqual(['B']);
    const error = await refusal(() => table(support, { portal: 'mweb' }));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'portal' });
  });

  it('puts a portal’s playlist in its curated order by default', async () => {
    await library();
    expect(titles(await table(as('SUPPORT_MANAGER'), { portal: 'crm' }))).toEqual(['B', 'A']);
  });

  it('searches the title, the playlist and the pair key', async () => {
    await library();
    const support = as('SUPPORT_MANAGER');
    expect(titles(await table(support, { query: { search: 'money' } }))).toEqual(['C']);
    expect(titles(await table(support, { query: { search: 'venues' } })).sort()).toEqual(['Open', 'Open (Hindi)']);
    expect(titles(await table(support, { query: { search: 'open' } })).sort()).toEqual(['Open', 'Open (Hindi)']);
  });

  it('sorts by view_count, like_count, comment_count, play_count and size, and ignores a column it does not have', async () => {
    const { a, hindi } = await library();
    const support = as('SUPPORT_MANAGER');
    for (const sort_by of ['view_count', 'like_count', 'comment_count', 'play_count']) {
      expect((await table(support, { query: { sort_by, sort_dir: 'desc' } })).rows[0].id).toBe(a.id);
      expect((await table(support, { query: { sort_by, sort_dir: 'asc' } })).rows[5].id).toBe(a.id);
    }
    expect((await table(support, { query: { sort_by: 'size_bytes', sort_dir: 'desc' } })).rows[0].id).toBe(hindi.id);
    expect((await table(support, { query: { sort_by: 'password', sort_dir: 'asc' } })).total).toBe(6);
  });

  it('pages the rows', async () => {
    await library();
    const support = as('SUPPORT_MANAGER');
    const first = await table(support, { query: { page_size: 4 } });
    const second = await table(support, { query: { page: 2, page_size: 4 } });
    expect([first.rows.length, second.rows.length, first.total, second.page]).toEqual([4, 2, 6, 2]);
    expect(new Set([...first.rows, ...second.rows].map((row) => row.id)).size).toBe(6);
  });
});

describe('setLearningVideosStatus', () => {
  const setStatus = (ctx: ReturnType<typeof as>, ids: string[], status: 'DRAFT' | 'PUBLISHED') => Mutation.setLearningVideosStatus({}, { ids, status }, ctx);
  const statusOf = async (id: string) => (await counters(id)).status;

  it('publishes and unpublishes in one go and answers how many changed', async () => {
    const { a, b, c } = await library();
    const support = as('SUPPORT_MANAGER');
    expect(await setStatus(support, [a.id, b.id, c.id], 'PUBLISHED')).toBe(1);
    expect(await statusOf(b.id)).toBe('PUBLISHED');
    expect(await setStatus(support, [a.id, b.id, c.id], 'PUBLISHED')).toBe(0);
    expect(await setStatus(support, [a.id, b.id, a.id], 'DRAFT')).toBe(2);
    expect([await statusOf(a.id), await statusOf(b.id), await statusOf(c.id)]).toEqual(['DRAFT', 'DRAFT', 'PUBLISHED']);
  });

  it('changes nothing when one id is unknown', async () => {
    const { a, b } = await library();
    expect(await code(() => setStatus(as('SUPPORT_MANAGER'), [b.id, newId(), a.id], 'PUBLISHED'))).toBe('NOT_FOUND');
    expect(await statusOf(b.id)).toBe('DRAFT');
  });

  it('asks for between 1 and 500 videos, each a real id', async () => {
    const support = as('SUPPORT_MANAGER');
    expect(await code(() => setStatus(support, [], 'PUBLISHED'))).toBe('BAD_USER_INPUT');
    expect(await code(() => setStatus(support, Array.from({ length: 501 }, newId), 'PUBLISHED'))).toBe('BAD_USER_INPUT');
    expect(await code(() => setStatus(support, ['not-an-id'], 'PUBLISHED'))).toBe('BAD_USER_INPUT');
  });

  it('lets the Learning manager change staff-only videos only, and writes nothing when one in the batch is not', async () => {
    const { a, b, open } = await library();
    const learning = as('LEARNING_MANAGER');
    expect(await setStatus(learning, [a.id, b.id], 'PUBLISHED')).toBe(1);
    expect(await code(() => setStatus(learning, [b.id, open.id], 'DRAFT'))).toBe('FORBIDDEN');
    expect(await statusOf(b.id)).toBe('PUBLISHED');
    expect(await code(() => setStatus(learning, [open.id], 'DRAFT'))).toBe('FORBIDDEN');
    expect(await statusOf(open.id)).toBe('PUBLISHED');
  });

  it('refuses another console’s staff, a member and a visitor', async () => {
    const { a } = await library();
    expect(await code(() => setStatus(as('CRM_MANAGER'), [a.id], 'DRAFT'))).toBe('FORBIDDEN');
    expect(await code(() => setStatus(as('USER'), [a.id], 'DRAFT'))).toBe('FORBIDDEN');
    expect(await code(() => setStatus(makeContext(), [a.id], 'DRAFT'))).toBe('UNAUTHENTICATED');
    expect(await statusOf(a.id)).toBe('PUBLISHED');
  });
});

describe('reorderLearningPlaylist', () => {
  /** Three staff videos of one playlist, in the order X, Y, Z. */
  async function playlist() {
    const x = await portalVideo('crm', 'X', { sort_order: 0 });
    const y = await portalVideo('crm', 'Y', { sort_order: 1 });
    const z = await portalVideo('crm', 'Z', { sort_order: 2 });
    return { x, y, z };
  }
  const reorder = (ctx: ReturnType<typeof as>, ids: string[], over: Record<string, unknown> = {}) =>
    Mutation.reorderLearningPlaylist({}, { portal: 'crm', playlist: 'Basics', ids, ...over }, ctx);
  const order = async () => (await TutorialModel.find({ portal: 'crm', playlist: 'Basics' }).sort({ sort_order: 1 }).lean()).map((doc) => doc.title);

  it('puts the playlist in the order given, the videos left out following in their old order', async () => {
    const { x, z } = await playlist();
    expect(await reorder(as('LEARNING_MANAGER'), [z.id, x.id])).toBe(true);
    expect(await order()).toEqual(['Z', 'X', 'Y']);
    expect((await TutorialModel.find({ portal: 'crm' }).lean()).map((doc) => doc.sort_order).sort((p, q) => p - q)).toEqual([0, 1, 2]);
  });

  it('writes only the videos whose place changed, and nothing when the order is already right', async () => {
    const { x, y, z } = await playlist();
    const write = jest.spyOn(TutorialModel, 'bulkWrite');
    expect(await reorder(as('SUPPORT_MANAGER'), [x.id, y.id, z.id])).toBe(true);
    expect(write).not.toHaveBeenCalled();
    await reorder(as('SUPPORT_MANAGER'), [x.id, z.id]);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toHaveLength(2);
    expect(await order()).toEqual(['X', 'Z', 'Y']);
  });

  it('reads the playlist’s name without its spaces and the portal in any case', async () => {
    const { x, z } = await playlist();
    expect(await reorder(as('SUPPORT_MANAGER'), [z.id, x.id], { portal: ' CRM ', playlist: ' Basics ' })).toBe(true);
    expect(await order()).toEqual(['Z', 'X', 'Y']);
  });

  it('refuses a video that is not in the playlist, and an unknown id, writing nothing', async () => {
    const { x, z } = await playlist();
    const other = await portalVideo('crm', 'Elsewhere', { playlist: 'Advanced' });
    expect(await code(() => reorder(as('SUPPORT_MANAGER'), [z.id, other.id]))).toBe('BAD_USER_INPUT');
    expect(await code(() => reorder(as('SUPPORT_MANAGER'), [x.id, newId()]))).toBe('BAD_USER_INPUT');
    expect(await order()).toEqual(['X', 'Y', 'Z']);
  });

  it('asks for a portal from the list, a playlist and between 1 and 500 ids', async () => {
    const { x } = await playlist();
    const support = as('SUPPORT_MANAGER');
    expect(await code(() => reorder(support, [x.id], { portal: 'mweb' }))).toBe('BAD_USER_INPUT');
    expect(await code(() => reorder(support, [x.id], { portal: '' }))).toBe('BAD_USER_INPUT');
    expect(await code(() => reorder(support, [x.id], { playlist: '   ' }))).toBe('BAD_USER_INPUT');
    expect(await code(() => reorder(support, []))).toBe('BAD_USER_INPUT');
    expect(await code(() => reorder(support, Array.from({ length: 501 }, newId)))).toBe('BAD_USER_INPUT');
  });

  it('keeps the Learning manager out of a playlist that holds a member video, and lets Support in', async () => {
    const { open, hindi } = await library();
    const args = { portal: 'partners', playlist: 'Venues', ids: [hindi.id, open.id] };
    expect(await code(() => Mutation.reorderLearningPlaylist({}, args, as('LEARNING_MANAGER')))).toBe('FORBIDDEN');
    expect(await Mutation.reorderLearningPlaylist({}, args, as('SUPPORT_MANAGER'))).toBe(true);
    expect((await counters(hindi.id)).sort_order).toBe(0);
    expect((await counters(open.id)).sort_order).toBe(1);
  });

  it('refuses another console’s staff, a member and a visitor', async () => {
    const { x } = await playlist();
    expect(await code(() => reorder(as('CRM_MANAGER'), [x.id]))).toBe('FORBIDDEN');
    expect(await code(() => reorder(as('USER'), [x.id]))).toBe('FORBIDDEN');
    expect(await code(() => reorder(makeContext(), [x.id]))).toBe('UNAUTHENTICATED');
  });
});
