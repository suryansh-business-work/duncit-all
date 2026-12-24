/**
 * What the Learning platform adds to a video: the key that pairs its English and
 * Hindi recordings, its lower-quality copies and its size; one row per video in
 * the lists; and the settings the Learning console's upload dialog reads.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { TutorialTopicModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { portalVideo } from './learning.helpers';
import { VIDEO, counters, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const SECOND_VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join-v2.mp4';
const support = () => as('SUPPORT_MANAGER');

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
  await TutorialTopicModel.updateOne({ key: 'joining' }, { $setOnInsert: { key: 'joining', label: 'Joining pods' } }, { upsert: true });
});

const input = (over: Record<string, unknown> = {}) => ({ title: 'Log a call', topic: 'joining', language: 'en', video_url: VIDEO, ...over });
const rendition = (height: number, over: Record<string, unknown> = {}) => ({
  label: `${height}p`,
  height,
  url: `https://ik.imagekit.io/duncit/production/support/tutorials/join-${height}.mp4`,
  size_bytes: height * 1000,
  ...over,
});
const errorsOf = async (over: Record<string, unknown>) => {
  const error = await refusal(() => Mutation.createTutorial({}, { input: input(over) }, support()));
  expect(error.extensions.code).toBe('BAD_USER_INPUT');
  return error.extensions.errors as string[];
};

describe('a video’s pair key, qualities and size', () => {
  it('saves them, the pair key in capitals and the qualities best first', async () => {
    const saved = await Mutation.createTutorial(
      {},
      { input: input({ pair_key: ' calls-001 ', size_bytes: 5_000_000, renditions: [rendition(360), rendition(720), rendition(540, { size_bytes: undefined })] }) },
      support()
    );
    expect(saved).toMatchObject({ pair_key: 'CALLS-001', size_bytes: 5_000_000 });
    expect(saved.renditions.map((item) => [item.label, item.height, item.size_bytes])).toEqual([
      ['720p', 720, 720_000],
      ['540p', 540, 0],
      ['360p', 360, 360_000],
    ]);
    expect((await counters(saved.id)).renditions?.map((item) => item.height)).toEqual([720, 540, 360]);
  });

  it('starts with none when a video is saved without them, as an older Support portal does', async () => {
    const saved = await Mutation.createTutorial({}, { input: input() }, support());
    expect(saved).toMatchObject({ pair_key: null, renditions: [], size_bytes: 0 });
  });

  it('keeps them when an edit leaves them out, and replaces or removes them when sent', async () => {
    const support1 = support();
    const saved = await Mutation.createTutorial({}, { input: input({ pair_key: 'CALLS', size_bytes: 900, renditions: [rendition(720)] }) }, support1);
    const kept = await Mutation.updateTutorial({}, { tutorial_id: saved.id, input: input({ title: 'Renamed' }) }, support1);
    expect(kept).toMatchObject({ title: 'Renamed', pair_key: 'CALLS', size_bytes: 900 });
    expect(kept.renditions).toHaveLength(1);
    const changed = await Mutation.updateTutorial({}, { tutorial_id: saved.id, input: input({ pair_key: 'calls-2', size_bytes: 1200, renditions: [rendition(480)] }) }, support1);
    expect(changed).toMatchObject({ pair_key: 'CALLS-2', size_bytes: 1200 });
    expect(changed.renditions.map((item) => item.height)).toEqual([480]);
    const removed = await Mutation.updateTutorial({}, { tutorial_id: saved.id, input: input({ pair_key: '', renditions: [] }) }, support1);
    expect(removed).toMatchObject({ pair_key: null, renditions: [], size_bytes: 1200 });
  });

  it('drops the qualities and the size of a video that is replaced, unless the edit brings its own', async () => {
    const support1 = support();
    const saved = await Mutation.createTutorial({}, { input: input({ pair_key: 'CALLS', size_bytes: 900, renditions: [rendition(720)] }) }, support1);
    const replaced = await Mutation.updateTutorial({}, { tutorial_id: saved.id, input: input({ video_url: SECOND_VIDEO }) }, support1);
    expect(replaced).toMatchObject({ video_url: SECOND_VIDEO, pair_key: 'CALLS', renditions: [], size_bytes: 0 });
    const again = await Mutation.updateTutorial(
      {},
      { tutorial_id: saved.id, input: input({ video_url: VIDEO, size_bytes: 700, renditions: [rendition(360)] }) },
      support1
    );
    expect(again).toMatchObject({ size_bytes: 700 });
    expect(again.renditions.map((item) => item.height)).toEqual([360]);
  });

  it('refuses a pair key with spaces or marks, one that is too long', async () => {
    expect(await errorsOf({ pair_key: 'calls 001!' })).toContain('Use letters, digits, dots, dashes and underscores, like CRM-001');
    expect((await errorsOf({ pair_key: 'x'.repeat(81) })).some((message) => message.includes('80'))).toBe(true);
  });

  it('refuses qualities that repeat a height or a name, an insecure link, too many, or a size that is not bytes', async () => {
    expect(await errorsOf({ renditions: [rendition(720), rendition(720, { label: '720 HD' })] })).toContain('Each quality needs its own picture height');
    expect(await errorsOf({ renditions: [rendition(720), rendition(360, { label: '720P' })] })).toContain('Each quality needs its own name');
    expect(await errorsOf({ renditions: [rendition(720, { url: 'http://example.com/a.mp4' })] })).toContain('The link must be an https link');
    expect(await errorsOf({ renditions: [1, 2, 3, 4, 5, 6, 7].map((step) => rendition(step * 150)) })).toContain('Add at most 6 qualities');
    expect(await errorsOf({ size_bytes: -1 })).toHaveLength(1);
    expect(await errorsOf({ size_bytes: 1.5 })).toContain('The size is a whole number of bytes');
    expect(await errorsOf({ size_bytes: 2_000_000_000_000 })).toHaveLength(1);
  });

  it('is written by the seats that write videos only', async () => {
    const error = await refusal(() => Mutation.createTutorial({}, { input: input({ pair_key: 'CALLS' }) }, as('CRM_MANAGER')));
    expect(error.extensions.code).toBe('FORBIDDEN');
  });
});

/** The same two recordings of one video, a Hindi-only video and a plain one, with the numbers each recording has. */
async function pairs(make: (title: string, over: Record<string, unknown>) => Promise<unknown>) {
  await make('Calls', { language: 'en', pair_key: 'CALLS', sort_order: 1, view_count: 3, like_count: 2, comment_count: 1 });
  await make('Calls (Hindi)', { language: 'hi', pair_key: 'CALLS', sort_order: 2, view_count: 1, like_count: 1, comment_count: 2 });
  await make('Only Hindi', { language: 'hi', pair_key: 'SOLO', sort_order: 3, view_count: 5 });
  await make('Plain', { language: 'en', sort_order: 4 });
}

describe('one row per video: the member feed', () => {
  const feed = (args: Record<string, unknown> = {}) => Query.tutorials({}, args, as('USER'));
  const make = (title: string, over: Record<string, unknown>) => tutorial({ title, ...over });

  it('lists every recording unless asked for one row per video', async () => {
    await pairs(make);
    expect((await feed()).rows.map((row) => row.title).sort()).toEqual(['Calls', 'Calls (Hindi)', 'Only Hindi', 'Plain']);
    expect((await feed({ unique: false })).total).toBe(4);
  });

  it('lists a video once, in English unless told otherwise, with the numbers of both recordings added', async () => {
    await pairs(make);
    const page = await feed({ unique: true });
    expect(page.rows.map((row) => row.title)).toEqual(['Calls', 'Only Hindi', 'Plain']);
    expect(page).toMatchObject({ total: 3, has_more: false });
    expect(page.rows[0]).toMatchObject({ view_count: 4, like_count: 3, comment_count: 3 });
    // A video with one recording shows it, in whatever language it is.
    expect(page.rows[1]).toMatchObject({ language: 'hi', view_count: 5 });
  });

  it('prefers the language asked for and still adds both recordings', async () => {
    await pairs(make);
    const page = await feed({ unique: true, language: 'hi' });
    expect(page.rows.map((row) => row.title)).toEqual(['Calls (Hindi)', 'Only Hindi', 'Plain']);
    expect(page.rows[0]).toMatchObject({ language: 'hi', view_count: 4, like_count: 3, comment_count: 3 });
  });

  it('pages over the videos, so a page never shows half a pair', async () => {
    await pairs(make);
    const first = await feed({ unique: true, page_size: 1 });
    expect(first).toMatchObject({ total: 3, has_more: true });
    expect(first.rows.map((row) => row.title)).toEqual(['Calls']);
    expect((await feed({ unique: true, page: 2, page_size: 1 })).rows.map((row) => row.title)).toEqual(['Only Hindi']);
    expect((await feed({ unique: true, page: 3, page_size: 1 })).has_more).toBe(false);
  });

  it('never changes the numbers stored on a recording', async () => {
    await pairs(make);
    await feed({ unique: true });
    const rows = (await feed()).rows;
    expect(rows.find((row) => row.title === 'Calls')).toMatchObject({ view_count: 3, like_count: 2, comment_count: 1 });
  });
});

describe('one row per video: the Learning console', () => {
  const make = (title: string, over: Record<string, unknown>) => portalVideo('crm', title, over);
  const list = (args: Record<string, unknown> = {}) => Query.staffLearnings({}, args, as('CRM_MANAGER'));

  it('lists a video once, with the numbers of both recordings added, in the language asked for', async () => {
    await pairs(make);
    expect((await list()).total).toBe(4);
    const english = await list({ unique: true });
    expect(english.rows.map((row) => row.title)).toEqual(['Calls', 'Only Hindi', 'Plain']);
    expect(english.rows[0]).toMatchObject({ view_count: 4, like_count: 3, comment_count: 3 });
    expect(english.total).toBe(3);
    const hindi = await list({ unique: true, language: 'hi' });
    expect(hindi.rows.map((row) => row.title)).toEqual(['Calls (Hindi)', 'Only Hindi', 'Plain']);
  });

  it('counts a portal’s videos, recordings, seconds and bytes, a pair once', async () => {
    await make('Calls', { language: 'en', pair_key: 'CALLS', duration_sec: 100, size_bytes: 1000 });
    await make('Calls (Hindi)', { language: 'hi', pair_key: 'CALLS', duration_sec: 120, size_bytes: 2000 });
    await make('Plain', { duration_sec: 50, size_bytes: 500 });
    const portals = await Query.staffLearningPortals({}, {}, as('CRM_MANAGER'));
    expect(portals).toEqual([{ portal: 'crm', label: 'CRM', count: 2, row_count: 3, total_seconds: 150, total_bytes: 1500 }]);
  });
});

describe('the settings the Learning console reads', () => {
  it('lets the Learning manager read them, as well as Support and Super Admin', async () => {
    for (const roles of [['LEARNING_MANAGER'], ['SUPPORT_MANAGER'], ['SUPER_ADMIN']]) {
      expect(await Query.tutorialSettings({}, {}, makeContext({ id: newId(), roles }))).toHaveProperty('effective_max_video_mb');
    }
  });

  it('refuses another console’s staff, a member and a visitor', async () => {
    for (const ctx of [as('CRM_MANAGER'), as('USER')]) {
      expect((await refusal(() => Query.tutorialSettings({}, {}, ctx))).extensions.code).toBe('FORBIDDEN');
    }
    expect((await refusal(() => Query.tutorialSettings({}, {}, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });
});
