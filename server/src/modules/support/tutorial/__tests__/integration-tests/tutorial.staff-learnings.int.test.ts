/**
 * The Learning console: staff-only Learnings by portal, who may watch and write
 * them, and the rules a staff video's portal, playlist and chapters follow.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { TutorialTopicModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { VIDEO, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
  await TutorialTopicModel.updateOne({ key: 'joining' }, { $setOnInsert: { key: 'joining', label: 'Joining pods' } }, { upsert: true });
});

/** Four published CRM and finance videos, a draft and a member video. */
async function library() {
  const basicsTwo = await tutorial({ title: 'Basics two', audience: 'STAFF', portal: 'crm', playlist: 'Basics', sort_order: 2 });
  const basicsOne = await tutorial({ title: 'Basics one', audience: 'STAFF', portal: 'crm', playlist: 'Basics', sort_order: 1 });
  const advanced = await tutorial({ title: 'Lead scoring', audience: 'STAFF', portal: 'crm', playlist: 'Advanced' });
  const money = await tutorial({ title: 'Refunds', audience: 'STAFF', portal: 'finance' });
  await tutorial({ title: 'Draft one', audience: 'STAFF', portal: 'crm', status: 'DRAFT' });
  await tutorial({ title: 'Join a pod' });
  return { basicsTwo, basicsOne, advanced, money };
}

const titles = (page: { rows: { title: string }[] }) => page.rows.map((row) => row.title);

describe('staffLearnings', () => {
  it('gives a portal’s staff its published staff videos, by playlist and curated order', async () => {
    await library();
    const page = await Query.staffLearnings({}, {}, as('CRM_MANAGER'));
    expect(titles(page)).toEqual(['Lead scoring', 'Basics one', 'Basics two']);
    expect(page).toMatchObject({ total: 3, page: 1, has_more: false });
    expect(page.rows[0]).toMatchObject({ audience: 'STAFF', portal: 'crm', playlist: 'Advanced' });
  });

  it('gives a super admin and a Learning manager every portal, ordered by portal', async () => {
    await library();
    expect(titles(await Query.staffLearnings({}, {}, as('SUPER_ADMIN')))).toEqual(['Lead scoring', 'Basics one', 'Basics two', 'Refunds']);
    expect(titles(await Query.staffLearnings({}, { portal: 'finance' }, as('LEARNING_MANAGER')))).toEqual(['Refunds']);
  });

  it('narrows to one portal, by search over title, description and playlist, and pages', async () => {
    await library();
    const crm = as('CRM_MANAGER');
    expect(titles(await Query.staffLearnings({}, { portal: ' CRM ' }, crm))).toHaveLength(3);
    expect(titles(await Query.staffLearnings({}, { search: 'advanced' }, crm))).toEqual(['Lead scoring']);
    expect(titles(await Query.staffLearnings({}, { search: '  ' }, crm))).toHaveLength(3);
    const first = await Query.staffLearnings({}, { page_size: 2 }, crm);
    expect(first).toMatchObject({ total: 3, page_size: 2, has_more: true });
    const second = await Query.staffLearnings({}, { page: 2, page_size: 2 }, crm);
    expect(titles(second)).toEqual(['Basics two']);
    expect(second.has_more).toBe(false);
  });

  it('marks what the viewer did with each video', async () => {
    const { advanced } = await library();
    const crm = as('CRM_MANAGER');
    await Mutation.toggleTutorialLike({}, { tutorial_id: advanced.id }, crm);
    await Mutation.markTutorialWatched({}, { tutorial_id: advanced.id }, crm);
    const [first] = (await Query.staffLearnings({}, {}, crm)).rows;
    expect(first).toMatchObject({ title: 'Lead scoring', liked_by_me: true, watched_by_me: true, like_count: 1, view_count: 1 });
  });

  it('refuses a portal the person does not work in', async () => {
    await library();
    expect((await refusal(() => Query.staffLearnings({}, { portal: 'finance' }, as('CRM_MANAGER')))).extensions.code).toBe('FORBIDDEN');
    expect((await refusal(() => Query.staffLearnings({}, { portal: 'mweb' }, as('CRM_MANAGER')))).extensions.code).toBe('FORBIDDEN');
  });

  it('refuses a member, a partner and a visitor', async () => {
    await library();
    for (const ctx of [as('USER'), as('VENUE_OWNER', 'HOST'), as('ECOMM_MANAGER')]) {
      expect((await refusal(() => Query.staffLearnings({}, {}, ctx))).extensions.code).toBe('FORBIDDEN');
    }
    expect((await refusal(() => Query.staffLearnings({}, {}, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });
});

describe('staffLearningPortals', () => {
  it('counts the published staff videos of each portal the person may watch', async () => {
    await library();
    expect(await Query.staffLearningPortals({}, {}, as('CRM_MANAGER'))).toEqual([{ portal: 'crm', label: 'CRM', count: 3, row_count: 3, total_seconds: 0, total_bytes: 0 }]);
    const all = await Query.staffLearningPortals({}, {}, as('SUPER_ADMIN'));
    expect(all.map(({ portal, count }) => [portal, count])).toEqual([
      ['crm', 3],
      ['finance', 1],
      ['support', 0],
      ['marketing', 0],
      ['onboarding', 0],
      ['admin', 0],
      ['partners', 0],
    ]);
    expect(all.find((row) => row.portal === 'partners')?.label).toBe('Partners App');
  });

  it('refuses anyone who is not staff', async () => {
    expect((await refusal(() => Query.staffLearningPortals({}, {}, as('USER')))).extensions.code).toBe('FORBIDDEN');
    expect((await refusal(() => Query.staffLearningPortals({}, {}, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });
});

const input = (over: Record<string, unknown> = {}) => ({ title: 'Log a call', topic: 'joining', language: 'en', video_url: VIDEO, ...over });
const staffInput = (over: Record<string, unknown> = {}) => input({ audience: 'STAFF', portal: 'crm', ...over });

describe('writing staff-only videos', () => {
  it('lets the Learning manager create, edit, publish and delete a staff-only video', async () => {
    const learning = as('LEARNING_MANAGER');
    const created = await Mutation.createTutorial(
      {},
      { input: staffInput({ playlist: ' Basics ', duration_sec: 90, chapters: [{ start_sec: 0, title: ' Intro ' }, { start_sec: 30, title: 'Calls' }] }) },
      learning
    );
    expect(created).toMatchObject({
      audience: 'STAFF',
      portal: 'crm',
      playlist: 'Basics',
      chapters: [
        { start_sec: 0, title: 'Intro' },
        { start_sec: 30, title: 'Calls' },
      ],
    });
    const edited = await Mutation.updateTutorial({}, { tutorial_id: created.id, input: input({ title: 'Log a call well' }) }, learning);
    expect(edited).toMatchObject({ title: 'Log a call well', audience: 'STAFF', portal: 'crm', playlist: 'Basics' });
    expect(await Mutation.setTutorialStatus({}, { tutorial_id: created.id, status: 'PUBLISHED' }, learning)).toMatchObject({ status: 'PUBLISHED' });
    expect(await Mutation.deleteTutorial({}, { tutorial_id: created.id }, learning)).toBe(true);
  });

  it('never lets the Learning manager write a member video or turn a staff one into one', async () => {
    const learning = as('LEARNING_MANAGER');
    const forbidden = async (run: () => unknown) => (await refusal(run)).extensions.code;
    expect(await forbidden(() => Mutation.createTutorial({}, { input: input() }, learning))).toBe('FORBIDDEN');
    expect(await forbidden(() => Mutation.createTutorial({}, { input: input({ audience: 'PUBLIC' }) }, learning))).toBe('FORBIDDEN');
    const member = await tutorial();
    expect(await forbidden(() => Mutation.updateTutorial({}, { tutorial_id: member.id, input: staffInput() }, learning))).toBe('FORBIDDEN');
    expect(await forbidden(() => Mutation.setTutorialStatus({}, { tutorial_id: member.id, status: 'DRAFT' }, learning))).toBe('FORBIDDEN');
    expect(await forbidden(() => Mutation.deleteTutorial({}, { tutorial_id: member.id }, learning))).toBe('FORBIDDEN');
    const staff = await tutorial({ audience: 'STAFF', portal: 'crm' });
    expect(await forbidden(() => Mutation.updateTutorial({}, { tutorial_id: staff.id, input: input({ audience: 'PUBLIC' }) }, learning))).toBe(
      'FORBIDDEN'
    );
    expect(await forbidden(() => Mutation.createTutorial({}, { input: staffInput() }, as('CRM_MANAGER')))).toBe('FORBIDDEN');
  });

  it('answers an unknown or malformed id as the service does', async () => {
    const learning = as('LEARNING_MANAGER');
    expect(await Mutation.deleteTutorial({}, { tutorial_id: newId() }, learning)).toBe(false);
    expect((await refusal(() => Mutation.deleteTutorial({}, { tutorial_id: 'nope' }, learning))).extensions.code).toBe('BAD_USER_INPUT');
  });

  it('lets Support move a video between members and staff, the portal following', async () => {
    const support = as('SUPPORT_MANAGER');
    const created = await Mutation.createTutorial({}, { input: staffInput({ portal: 'Finance', playlist: 'Money' }) }, support);
    expect(created).toMatchObject({ audience: 'STAFF', portal: 'finance' });
    const opened = await Mutation.updateTutorial({}, { tutorial_id: created.id, input: input({ audience: 'PUBLIC', playlist: '', chapters: [] }) }, support);
    // Left unsent the portal stays (a member video may be filed under one, the Partners training); sent empty it is cleared.
    expect(opened).toMatchObject({ audience: 'PUBLIC', portal: 'finance', playlist: null, chapters: [] });
    const cleared = await Mutation.updateTutorial({}, { tutorial_id: created.id, input: input({ audience: 'PUBLIC', portal: '' }) }, support);
    expect(cleared.portal).toBeNull();
  });
});

describe('the rules of a staff video', () => {
  const errorsOf = async (over: Record<string, unknown>) => {
    const error = await refusal(() => Mutation.createTutorial({}, { input: input(over) }, as('SUPPORT_MANAGER')));
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    return error.extensions.errors as string[];
  };

  it('needs a portal from the list for a staff video, and a member video may be filed under one too', async () => {
    expect(await errorsOf({ audience: 'STAFF' })).toContain('Pick the portal this staff video is for');
    expect(await errorsOf({ audience: 'STAFF', portal: '' })).toContain('Pick the portal this staff video is for');
    expect(await errorsOf({ audience: 'STAFF', portal: 'mweb' })).toContain('Pick the portal from the list');
    expect(await errorsOf({ audience: 'PUBLIC', portal: 'mweb' })).toContain('Pick the portal from the list');
    expect((await errorsOf({ audience: 'EVERYONE' })).some((message) => message.includes('PUBLIC, STAFF'))).toBe(true);
  });

  it('keeps a playlist to 120 characters', async () => {
    expect((await errorsOf({ audience: 'STAFF', portal: 'crm', playlist: 'x'.repeat(121) })).some((message) => message.includes('120'))).toBe(true);
    const saved = await Mutation.createTutorial({}, { input: staffInput({ playlist: 'x'.repeat(120) }) }, as('SUPPORT_MANAGER'));
    expect(saved.playlist).toHaveLength(120);
  });

  it('keeps chapters in order, at most 30, each named and starting before the video ends', async () => {
    const chapter = (start_sec: number, title = `Part ${start_sec}`) => ({ start_sec, title });
    expect(await errorsOf({ chapters: [chapter(30), chapter(10)] })).toContain('Put the chapters in order, each starting after the one before');
    expect(await errorsOf({ chapters: [chapter(10), chapter(10)] })).toContain('Put the chapters in order, each starting after the one before');
    const many = Array.from({ length: 31 }, (_, index) => chapter(index * 10));
    expect(await errorsOf({ duration_sec: 900, chapters: many })).toContain('Add at most 30 chapters');
    expect(await errorsOf({ duration_sec: 60, chapters: [chapter(0), chapter(60)] })).toEqual(['Each chapter must start before the video ends']);
    expect(await errorsOf({ chapters: [chapter(0, ' ')] })).toContain('Give the chapter a title');
    // A chapter with no start is refused for that alone, not also for the video's length.
    const unstarted = await errorsOf({ duration_sec: 60, chapters: [{ title: 'Intro' }] });
    expect(unstarted).toContain('Say where the chapter starts');
    expect(unstarted).not.toContain('Each chapter must start before the video ends');
  });

  it('accepts 30 chapters, and any start while the video’s length is not read', async () => {
    const support = as('SUPPORT_MANAGER');
    const thirty = Array.from({ length: 30 }, (_, index) => ({ start_sec: index * 10, title: `Part ${index}` }));
    expect((await Mutation.createTutorial({}, { input: input({ duration_sec: 900, chapters: thirty }) }, support)).chapters).toHaveLength(30);
    const unread = await Mutation.createTutorial({}, { input: input({ chapters: [{ start_sec: 500, title: 'Late' }] }) }, support);
    expect(unread.chapters).toEqual([{ start_sec: 500, title: 'Late' }]);
  });
});
