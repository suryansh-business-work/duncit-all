/**
 * A video in English and in Hindi is one video to learn: finishing either
 * recording finishes it, and a person who watched one has watched the video.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { learningResolvers } from '../../learning.resolver';
import { TutorialModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { LearningProgressModel } from '../../learningProgress.model';
import { portalVideo, progressOf } from './learning.helpers';
import { newId, tutorial } from './tutorial.helpers';

const { Tutorial } = learningResolvers;
const { Query, Mutation } = tutorialResolvers;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const idOf = (ctx: ReturnType<typeof as>) => {
  if (!ctx.user) throw new Error('no signed-in person');
  return ctx.user.id;
};
const HOUR = 3_600_000;
const EARLIER = new Date(Date.UTC(2026, 11, 20, 4, 0, 0));
const parentOf = (video: { id: string }, language: string, pair_key: string | null = 'CALLS') => ({ id: video.id, language, pair_key });

beforeEach(enableSupport);
afterEach(() => jest.restoreAllMocks());

/** One CRM video of 100 seconds in English and in Hindi. */
async function pair(key = 'CALLS', title = 'Calls') {
  const en = await portalVideo('crm', title, { language: 'en', pair_key: key });
  const hi = await portalVideo('crm', `${title} in Hindi`, { language: 'hi', pair_key: key });
  return { en, hi };
}

describe('Tutorial.my_progress across the two languages', () => {
  it('shows a video finished in Hindi as finished on the English recording too', async () => {
    const { en, hi } = await pair();
    const ctx = as('CRM_MANAGER');
    await progressOf(idOf(ctx), hi.id, { completed: true, position_sec: 98, watch_seconds: 120 });
    for (const [video, language] of [[en, 'en'], [hi, 'hi']] as const) {
      expect(await Tutorial.my_progress(parentOf(video, language), {}, ctx)).toMatchObject({ completed: true, watched_pct: 100, position_sec: 98, watch_seconds: 120 });
    }
  });

  it('adds the time on both, takes the furthest share, and resumes where the recording that is open stopped', async () => {
    const { en, hi } = await pair();
    const ctx = as('CRM_MANAGER');
    const me = idOf(ctx);
    await progressOf(me, en.id, { watched_sec: 30, position_sec: 30, watch_seconds: 40, last_watched_at: EARLIER });
    await progressOf(me, hi.id, { watched_sec: 60, position_sec: 55, watch_seconds: 70, last_watched_at: new Date(EARLIER.getTime() + HOUR) });
    const english = await Tutorial.my_progress(parentOf(en, 'en'), {}, ctx);
    expect(english).toMatchObject({ completed: false, watched_pct: 60, position_sec: 30, watch_seconds: 110, last_watched_at: new Date(EARLIER.getTime() + HOUR).toISOString() });
    expect(await Tutorial.my_progress(parentOf(hi, 'hi'), {}, ctx)).toMatchObject({ watched_pct: 60, position_sec: 55, watch_seconds: 110 });
  });

  it('resumes a recording not yet opened where the other one stopped', async () => {
    const { en, hi } = await pair();
    const ctx = as('CRM_MANAGER');
    await progressOf(idOf(ctx), hi.id, { watched_sec: 50, position_sec: 50, watch_seconds: 50 });
    expect(await Tutorial.my_progress(parentOf(en, 'en'), {}, ctx)).toMatchObject({ completed: false, watched_pct: 50, position_sec: 50 });
  });

  it('leaves out a recording that is not published, another person’s progress and a video of another key', async () => {
    const { en, hi } = await pair();
    const other = await portalVideo('crm', 'Notes', { pair_key: 'NOTES' });
    const ctx = as('CRM_MANAGER');
    await TutorialModel.updateOne({ _id: hi.id }, { $set: { status: 'DRAFT' } });
    await progressOf(idOf(ctx), hi.id, { completed: true });
    await progressOf(newId(), en.id, { completed: true });
    await progressOf(idOf(ctx), other.id, { completed: true });
    expect(await Tutorial.my_progress(parentOf(en, 'en'), {}, ctx)).toBeNull();
  });

  it('reads a page of pairs and single videos with one query for the videos and one for the progress', async () => {
    const { en } = await pair();
    const solo = await portalVideo('crm', 'Solo');
    const ctx = as('CRM_MANAGER');
    await progressOf(idOf(ctx), en.id, { watched_sec: 10, position_sec: 10 });
    await progressOf(idOf(ctx), solo.id, { watched_sec: 20, position_sec: 20 });
    const videos = jest.spyOn(TutorialModel, 'find');
    const progress = jest.spyOn(LearningProgressModel, 'find');
    const [paired, single] = await Promise.all([Tutorial.my_progress(parentOf(en, 'en'), {}, ctx), Tutorial.my_progress(parentOf(solo, 'en', null), {}, ctx)]);
    expect(paired).toMatchObject({ watched_pct: 10 });
    expect(single).toMatchObject({ watched_pct: 20 });
    expect(videos).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenCalledTimes(1);
  });
});

describe('watched_by_me on a list with one row per video', () => {
  it('is true on the English row when the person watched the Hindi recording, in the Learning console', async () => {
    const { en, hi } = await pair();
    const ctx = as('CRM_MANAGER');
    await Mutation.markTutorialWatched({}, { tutorial_id: hi.id }, ctx);
    const unique = await Query.staffLearnings({}, { unique: true }, ctx);
    expect(unique.rows.map((row) => [row.title, row.watched_by_me])).toEqual([['Calls', true]]);
    const both = await Query.staffLearnings({}, {}, ctx);
    expect(Object.fromEntries(both.rows.map((row) => [row.id, row.watched_by_me]))).toEqual({ [en.id]: false, [hi.id]: true });
  });

  it('is true in the member feed too, and stays false for a person who watched nothing', async () => {
    const english = await tutorial({ title: 'Join', language: 'en', pair_key: 'JOIN' });
    const hindi = await tutorial({ title: 'Join in Hindi', language: 'hi', pair_key: 'JOIN' });
    await tutorial({ title: 'Plain' });
    const watcher = as('USER');
    await Mutation.markTutorialWatched({}, { tutorial_id: hindi.id }, watcher);
    const mine = await Query.tutorials({}, { unique: true }, watcher);
    expect(Object.fromEntries(mine.rows.map((row) => [row.title, row.watched_by_me]))).toEqual({ Join: true, Plain: false });
    expect(mine.rows.find((row) => row.title === 'Join')?.id).toBe(english.id);
    const other = await Query.tutorials({}, { unique: true }, as('USER'));
    expect(other.rows.every((row) => row.watched_by_me === false)).toBe(true);
  });

  it('adds one query for the playlist names and one for the sibling recordings to a page of pairs, however many pairs it holds', async () => {
    await pair('ONE', 'One');
    await pair('TWO', 'Two');
    await pair('THREE', 'Three');
    const ctx = as('CRM_MANAGER');
    const videos = jest.spyOn(TutorialModel, 'find');
    await Query.staffLearnings({}, { unique: true }, ctx);
    const unique = videos.mock.calls.length;
    videos.mockClear();
    await Query.staffLearnings({}, {}, ctx);
    expect(unique - videos.mock.calls.length).toBe(2);
  });
});
