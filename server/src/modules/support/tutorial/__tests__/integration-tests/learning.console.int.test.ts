/**
 * The Learning console's lists, playlists, links and downloads: one playlist per
 * name whatever the language, one row per whole video, and the server deciding
 * who may watch, pair and save.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { backfillLearningMedia } from '../../learning.backfill';
import { learningResolvers } from '../../learning.resolver';
import { LearningProgressModel } from '../../learningProgress.model';
import { TutorialModel, TutorialTopicModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { tutorialReactionService } from '../../tutorialReaction.service';
import { portalVideo, progressOf } from './learning.helpers';
import { VIDEO, changeSettings, counters, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const Learning = learningResolvers.Query;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const idOf = (ctx: ReturnType<typeof as>) => {
  if (!ctx.user) throw new Error('no signed-in person');
  return ctx.user.id;
};

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
  await TutorialTopicModel.updateOne({ key: 'joining' }, { $setOnInsert: { key: 'joining', label: 'Joining pods' } }, { upsert: true });
});

const SURVEYS = 'H: External surveys';
const SURVEYS_HI = 'H: एक्सटर्नल सर्वे';

/** A paired video, a Hindi-only one in the Hindi playlist, and one filed nowhere. */
async function library() {
  const en = await portalVideo('crm', 'Survey insights', { playlist: SURVEYS, sort_order: 1, pair_key: 'S-1' });
  const hi = await portalVideo('crm', 'सर्वे इनसाइट्स', { playlist: SURVEYS_HI, sort_order: 1, pair_key: 'S-1', language: 'hi' });
  const only = await portalVideo('crm', 'बंद करना', { playlist: SURVEYS_HI, sort_order: 2, language: 'hi' });
  const loose = await portalVideo('crm', 'Loose end', { playlist: '', sort_order: 3 });
  return { en, hi, only, loose };
}

const staffList = (ctx: ReturnType<typeof as>, args: Record<string, unknown>) => Query.staffLearnings({}, args, ctx);
const titles = (page: { rows: { title: string }[] }) => page.rows.map((row) => row.title);

describe('staffLearnings by video and playlist', () => {
  it('lists a video that lacks the preferred language under the preferred playlist name, marked as one language', async () => {
    await library();
    const page = await staffList(as('CRM_MANAGER'), { unique: true, language: 'en' });
    expect(page.rows.map((row) => [row.title, row.playlist, row.only_language])).toEqual([
      ['Loose end', null, 'en'],
      ['Survey insights', SURVEYS, null],
      ['बंद करना', SURVEYS, 'hi'],
    ]);
  });

  it('answers a search that only the Hindi words match with the preferred recording of the whole video', async () => {
    const { en } = await library();
    const page = await staffList(as('CRM_MANAGER'), { unique: true, search: 'इनसाइट्स', page_size: 1 });
    expect(page.total).toBe(1);
    expect(page.rows[0]).toMatchObject({ id: en.id, only_language: null });
    expect((await staffList(as('CRM_MANAGER'), { unique: true, search: 'nothing here' })).rows).toEqual([]);
  });

  it('narrows to a playlist by either language’s slug, the old form included, and to the unfiled videos', async () => {
    await library();
    const ctx = as('CRM_MANAGER');
    const both = ['Survey insights', 'बंद करना'];
    expect(titles(await staffList(ctx, { unique: true, playlist_slug: 'h-external-surveys' }))).toEqual(both);
    expect(titles(await staffList(ctx, { unique: true, playlist_slug: 'h-एक्सटर्नल-सर्वे' }))).toEqual(both);
    expect(titles(await staffList(ctx, { unique: true, playlist_slug: 'h-एक-सटर-नल-सर-व' }))).toEqual(both);
    expect(titles(await staffList(ctx, { unique: true, playlist_slug: 'unfiled' }))).toEqual(['Loose end']);
    expect(titles(await staffList(ctx, { unique: true, playlist_slug: 'h-external-surveys', search: 'insights' }))).toEqual(['Survey insights']);
  });

  it('keeps a flat list to the rows filed under the playlist, search included', async () => {
    await library();
    const ctx = as('CRM_MANAGER');
    const flat = await staffList(ctx, { playlist_slug: 'h-external-surveys' });
    expect(flat.rows.map((row) => [row.title, row.only_language])).toEqual([['Survey insights', null]]);
    expect(titles(await staffList(ctx, { playlist_slug: 'h-external-surveys', search: 'loose' }))).toEqual([]);
  });
});

describe('staffLearningPlaylists', () => {
  it('counts each playlist once, in play order, with the person’s own progress', async () => {
    const { hi, only } = await library();
    const ctx = as('CRM_MANAGER');
    await progressOf(idOf(ctx), hi.id, { completed: true });
    await progressOf(idOf(ctx), only.id, { watched_sec: 20 });
    const cards = await Learning.staffLearningPlaylists({}, { portal: ' CRM ' }, ctx);
    expect(cards).toMatchObject([
      { playlist: null, slug: 'unfiled', videos_total: 1, videos_completed: 0, videos_started: 0, total_seconds: 100 },
      { playlist: SURVEYS, slug: 'h-external-surveys', videos_total: 2, videos_completed: 1, videos_started: 1, total_seconds: 200 },
    ]);
    const hindi = await Learning.staffLearningPlaylists({}, { portal: 'crm', language: 'hi' }, ctx);
    expect(hindi.map((card) => card.playlist)).toEqual([null, SURVEYS_HI]);
    expect(hindi[1].lead_id).toBe(hi.id);
  });

  it('refuses a member, a portal the person does not work in and an empty portal', async () => {
    for (const [ctx, portal] of [[as('USER'), 'crm'], [as('CRM_MANAGER'), 'finance'], [as('CRM_MANAGER'), ' ']] as const) {
      expect((await refusal(() => Learning.staffLearningPlaylists({}, { portal }, ctx))).extensions.code).toBe('FORBIDDEN');
    }
  });
});

describe('staffLearningLink', () => {
  it('opens the preferred recording of the video, else the one asked for', async () => {
    const { en, hi, only, loose } = await library();
    const ctx = as('CRM_MANAGER');
    const link = (tutorial_id: string, language?: 'en' | 'hi') => Learning.staffLearningLink({}, { tutorial_id, language }, ctx);
    expect(await link(hi.id)).toEqual({ portal: 'crm', playlist: SURVEYS, slug: 'h-external-surveys', tutorial_id: en.id });
    expect(await link(only.id)).toMatchObject({ playlist: SURVEYS, tutorial_id: only.id });
    expect(await link(en.id, 'hi')).toMatchObject({ playlist: SURVEYS_HI, tutorial_id: hi.id });
    expect(await link(loose.id)).toMatchObject({ playlist: null, slug: 'unfiled' });
  });

  it('is null for a video that does not exist or belongs to another portal', async () => {
    const other = await portalVideo('finance', 'Ledger');
    const ctx = as('CRM_MANAGER');
    expect(await Learning.staffLearningLink({}, { tutorial_id: other.id }, ctx)).toBeNull();
    expect(await Learning.staffLearningLink({}, { tutorial_id: newId() }, ctx)).toBeNull();
  });
});

describe('myLearningDashboard in the chosen language', () => {
  it('names each playlist once, in that language, with that recording leading', async () => {
    await library();
    const ctx = as('CRM_MANAGER');
    const english = await Learning.myLearningDashboard({}, {}, ctx);
    expect(english.playlists.map((row) => [row.playlist, row.videos_total])).toEqual([[SURVEYS, 2]]);
    const hindi = await Learning.myLearningDashboard({}, { days: 7, language: 'hi' }, ctx);
    expect(hindi.playlists.map((row) => [row.playlist, row.videos_total])).toEqual([[SURVEYS_HI, 2]]);
    expect(hindi.daily).toHaveLength(7);
  });
});

describe('learningVideo', () => {
  it('gives a writer one library row, and null for what they cannot see', async () => {
    const { en } = await library();
    const member = await tutorial();
    const manager = as('LEARNING_MANAGER');
    expect(await Learning.learningVideo({}, { tutorial_id: en.id }, manager)).toMatchObject({ id: en.id, editable: true, completions: 0 });
    expect(await Learning.learningVideo({}, { tutorial_id: member.id }, manager)).toBeNull();
    expect(await Learning.learningVideo({}, { tutorial_id: member.id }, as('SUPPORT_MANAGER'))).toMatchObject({ id: member.id });
    expect((await refusal(() => Learning.learningVideo({}, { tutorial_id: en.id }, as('CRM_MANAGER')))).extensions.code).toBe('FORBIDDEN');
  });
});

const input = (over: Record<string, unknown> = {}) => ({
  title: 'Log a call',
  topic: 'joining',
  language: 'hi',
  video_url: VIDEO,
  audience: 'STAFF',
  portal: 'crm',
  ...over,
});
const manager = () => as('LEARNING_MANAGER');
const refusedPair = async (over: Record<string, unknown>) => {
  const error = await refusal(() => Mutation.createTutorial({}, { input: input(over) }, manager()));
  expect(error.extensions.code).toBe('BAD_USER_INPUT');
  return error.message;
};

describe('pairing two languages from the editor', () => {
  it('gives both recordings one key: the other’s, else this one’s, else one made from the other’s id', async () => {
    const keyed = await portalVideo('crm', 'Keyed', { pair_key: 'CRM-009' });
    expect(await Mutation.createTutorial({}, { input: input({ pair_with: keyed.id }) }, manager())).toMatchObject({ pair_key: 'CRM-009' });

    const typed = await portalVideo('crm', 'Typed');
    await Mutation.createTutorial({}, { input: input({ pair_with: typed.id, pair_key: 'crm-010' }) }, manager());
    expect((await counters(typed.id)).pair_key).toBe('CRM-010');

    const bare = await portalVideo('crm', 'Bare');
    const made = await Mutation.createTutorial({}, { input: input({ pair_with: bare.id }) }, manager());
    expect(made.pair_key).toBe(`PAIR-${bare.id.toUpperCase()}`);
    expect((await counters(bare.id)).pair_key).toBe(made.pair_key);
    // An edit that keeps the portal and names the same partner keeps the pair.
    const again = await Mutation.updateTutorial({}, { tutorial_id: made.id, input: input({ pair_with: bare.id, portal: undefined, audience: undefined }) }, manager());
    expect(again.pair_key).toBe(made.pair_key);
  });

  it('refuses the same language, another portal, a third recording, itself and a video that is gone', async () => {
    const same = await portalVideo('crm', 'Same', { language: 'hi' });
    const elsewhere = await portalVideo('finance', 'Elsewhere');
    const taken = await portalVideo('crm', 'Taken', { pair_key: 'CRM-011' });
    await portalVideo('crm', 'Partner', { pair_key: 'CRM-011', language: 'hi' });
    expect(await refusedPair({ pair_with: same.id })).toContain('other language');
    expect(await refusedPair({ pair_with: elsewhere.id })).toContain('same portal');
    expect(await refusedPair({ pair_with: taken.id })).toContain('already paired');
    expect(await refusedPair({ pair_with: newId() })).toContain('no longer exists');
    const own = await Mutation.createTutorial({}, { input: input({ pair_with: '' }) }, manager());
    const self = await refusal(() => Mutation.updateTutorial({}, { tutorial_id: own.id, input: input({ pair_with: own.id }) }, manager()));
    expect(self.extensions.field).toBe('pair_with');
    const bad = await refusal(() => Mutation.createTutorial({}, { input: input({ pair_with: 'nope' }) }, manager()));
    expect(bad.extensions.errors).toEqual(['Pick the other language video from the list']);
    expect(await TutorialModel.countDocuments({ title: 'Log a call' })).toBe(1);
  });

  it('pairs two member videos filed under no portal, and never lets the Learning manager touch one', async () => {
    const member = await tutorial();
    const staff = await refusal(() => Mutation.createTutorial({}, { input: input({ pair_with: member.id }) }, manager()));
    expect(staff.extensions.code).toBe('FORBIDDEN');
    expect((await counters(member.id)).pair_key).toBeFalsy();
    const open = input({ audience: 'PUBLIC', portal: undefined, pair_with: member.id });
    expect(await Mutation.createTutorial({}, { input: open }, as('SUPPORT_MANAGER'))).toMatchObject({ pair_key: `PAIR-${member.id.toUpperCase()}` });
  });
});

describe('the size of an upload', () => {
  it('fills a size nobody sent from what the upload recorded, on create and on edit', async () => {
    const before = await Mutation.createTutorial({}, { input: input() }, manager());
    expect(before.size_bytes).toBe(0);
    await MediaFileModel.create({ store: 'IMAGEKIT', url: VIDEO, file_id: 'f1', size_bytes: 4096, width: 1080, height: 1920 });
    expect(await Mutation.updateTutorial({}, { tutorial_id: before.id, input: input() }, manager())).toMatchObject({ size_bytes: 4096 });
    expect(await Mutation.createTutorial({}, { input: input({ video_url: `${VIDEO}?v=2`, size_bytes: 0 }) }, manager())).toMatchObject({ size_bytes: 4096 });
    expect(await Mutation.createTutorial({}, { input: input({ size_bytes: 7 }) }, manager())).toMatchObject({ size_bytes: 7 });
  });
});

describe('downloading', () => {
  const download = (id: string, ...roles: string[]) => tutorialReactionService.download(newId(), id, roles);
  const codeOf = async (run: () => unknown) => (await refusal(run)).extensions.code;

  it('tells apart downloads switched off, not published and no such video', async () => {
    const live = await tutorial();
    const draft = await tutorial({ status: 'DRAFT' });
    expect(await codeOf(() => download(live.id))).toBe('DOWNLOADS_OFF');
    expect(await codeOf(() => download(draft.id))).toBe('NOT_FOUND');
    expect(await codeOf(() => download(newId()))).toBe('NOT_FOUND');
  });

  it('lets whoever may write the video save it while downloads are off, a draft too, uncounted', async () => {
    const draft = await tutorial({ status: 'DRAFT', audience: 'STAFF', portal: 'crm' });
    expect(await download(draft.id, 'LEARNING_MANAGER')).toMatchObject({ tutorial_id: draft.id });
    expect((await counters(draft.id)).download_count).toBe(0);
    const member = await tutorial();
    expect(await download(member.id, 'SUPPORT_MANAGER')).toMatchObject({ tutorial_id: member.id });
    expect(await codeOf(() => download(member.id, 'LEARNING_MANAGER'))).toBe('DOWNLOADS_OFF');
    expect((await counters(member.id)).download_count).toBe(1);
  });

  it('says so when the stored link is not a file that can be saved', async () => {
    await changeSettings({ allow_download: true });
    for (const video_url of ['/media/a.mp4', 'https://']) {
      const { id } = await tutorial({ video_url });
      expect(await codeOf(() => download(id))).toBe('FILE_NOT_DOWNLOADABLE');
    }
  });
});

describe('the media backfill', () => {
  const file = (code: string, language: string) => `https://server.duncit.test/media/x-${code}.${language}.mp4`;

  it('reports on a dry run, writes once, and never replaces what is there', async () => {
    const en = await portalVideo('crm', 'One', { video_url: `${file('CRM-001', 'en')}?v=1` });
    const hi = await portalVideo('crm', 'Ek', { language: 'hi', video_url: file('CRM-001', 'hi') });
    const kept = await portalVideo('crm', 'Kept', { video_url: file('CRM-002', 'en'), size_bytes: 5 });
    const member = await tutorial({ video_url: file('CRM-003', 'en') });
    await MediaFileModel.create({ store: 'IMAGEKIT', url: file('CRM-001', 'en'), file_id: 'a', size_bytes: 111 });

    const dry = await backfillLearningMedia({ dryRun: true });
    expect(dry).toMatchObject({ written: 0, pairs: [{ code: 'CRM-001', portal: 'crm' }] });
    expect((await counters(en.id)).pair_key).toBeFalsy();

    expect((await backfillLearningMedia({ dryRun: false })).written).toBe(3);
    expect(await counters(en.id)).toMatchObject({ pair_key: 'CRM-001', size_bytes: 111 });
    expect((await counters(hi.id)).pair_key).toBe('CRM-001');
    expect((await counters(kept.id)).size_bytes).toBe(5);
    expect((await counters(member.id)).pair_key).toBeFalsy();

    const again = await backfillLearningMedia({ dryRun: false });
    expect(again).toMatchObject({ written: 0, pairs: [], already_paired: 1 });
  });
});

describe('rows saved before these fields existed', () => {
  it('are listed, counted and planned as unfiled, first in order and with nothing watched', async () => {
    const old = await portalVideo('crm', 'Old row');
    await portalVideo('crm', 'Newer', { playlist: '', sort_order: 1 });
    const ctx = as('CRM_MANAGER');
    await progressOf(idOf(ctx), old.id, { position_sec: 5 });
    await TutorialModel.collection.updateOne({ _id: old.doc._id }, { $unset: { sort_order: '', playlist: '', size_bytes: '', thumbnail_url: '' } });
    await LearningProgressModel.collection.updateOne({}, { $unset: { watched_sec: '' } });

    const page = await staffList(ctx, { unique: true });
    expect(page.rows.find((row) => row.id === old.id)).toMatchObject({ playlist: null, size_bytes: 0 });
    const cards = await Learning.staffLearningPlaylists({}, { portal: 'crm' }, ctx);
    expect(cards).toMatchObject([{ slug: 'unfiled', videos_total: 2, videos_started: 0, lead_id: old.id }]);
    const stranger = await Learning.staffLearningPlaylists({}, { portal: 'crm' }, as('CRM_MANAGER'));
    expect(stranger).toMatchObject([{ videos_completed: 0, videos_started: 0 }]);
    const plan = await backfillLearningMedia({ dryRun: true });
    expect(plan.unsure.find((row) => row.id === old.id)).toMatchObject({ playlist: null, sort_order: 0, reason: 'No code in the file name' });
  });
});
