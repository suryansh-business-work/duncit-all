/**
 * What Ask AI can read, and what it knows a person has watched, against a real
 * database: the subtitle index of the staff Learnings, and the one place that
 * says which videos a person has seen.
 */
import { tutorial } from '../../../__tests__/integration-tests/tutorial.helpers';
import { LearningProgressModel } from '../../../learningProgress.model';
import { TutorialActivityModel, TutorialViewModel } from '../../../tutorialEngagement.model';
import { askIndex, forgetAskIndex } from '../../learningAsk.index';
import { watchedTutorialIds } from '../../learningAsk.progress';
import { lesson, newId, track, watched } from './learningAsk.helpers';

const ADD = 'Open the CRM and press the Add Lead button to add a lead.';
const HINDI = 'सीआरएम खोलें और लीड जोड़ें बटन दबाएं';

beforeEach(() => forgetAskIndex());

describe('askIndex', () => {
  it('lists the published staff videos that have subtitles, one entry per video, by portal and playlist', async () => {
    const english = await lesson({ title: 'Pair English', language: 'en', pair_key: 'pair-1' }, { en: [ADD, 'Then save the lead.'], hi: [HINDI] });
    const hindi = await lesson({ title: 'Pair Hindi', language: 'hi', pair_key: 'pair-1' }, { hi: [HINDI], en: [ADD] });
    await lesson({ title: 'Lesson Beta', playlist: 'Notes' }, { en: [ADD] });
    await lesson({ title: 'Lesson Gamma', portal: 'finance', playlist: 'Refunds' }, { en: [ADD] });

    const index = await askIndex();

    expect(index.map((video) => [video.portal, video.playlist, video.rows.map((row) => row.title).sort((a, b) => a.localeCompare(b))])).toEqual([
      ['crm', 'Basics', ['Pair English', 'Pair Hindi']],
      ['crm', 'Notes', ['Lesson Beta']],
      ['finance', 'Refunds', ['Lesson Gamma']],
    ]);
    const pair = index[0];
    expect(pair.key).toBe('pair-1');
    expect(pair.rows.map((row) => row.id).sort((a, b) => a.localeCompare(b))).toEqual([english.id, hindi.id].sort((a, b) => a.localeCompare(b)));
    const row = pair.rows.find((item) => item.id === english.id);
    expect(Object.keys(row?.windows ?? {}).sort((a, b) => a.localeCompare(b))).toEqual(['en', 'hi']);
    expect(row?.language).toBe('en');
    // The title and description come first, then a window for each subtitle line, from its own second.
    expect(row?.windows.en?.map((window) => window.start_sec)).toEqual([0, 0, 60]);
    expect(row?.windows.en?.[0].text).toBe('Pair English. How to join');
    expect(row?.windows.en?.[1].text.startsWith(ADD)).toBe(true);
    expect(row?.windows.en?.[2].text.startsWith('Then save the lead.')).toBe(true);
  });

  it('leaves out what nobody may ask about: member videos, drafts, other places, and videos without usable subtitles', async () => {
    const member = await tutorial({ title: 'Member video' });
    await track(member.id, 'en', [ADD]);
    await lesson({ title: 'Draft', status: 'DRAFT' }, { en: [ADD] });
    const elsewhere = await tutorial({ title: 'Elsewhere', audience: 'STAFF', portal: 'mweb', status: 'PUBLISHED' });
    await track(elsewhere.id, 'en', [ADD]);
    await lesson({ title: 'No subtitles' });
    const pending = await lesson({ title: 'Pending' });
    await track(pending.id, 'en', [ADD], { status: 'PENDING' });
    const stale = await lesson({ title: 'Stale' });
    await track(stale.id, 'en', [ADD], { video_url: 'https://cdn.example/older-upload.mp4' });
    const blank = await lesson({ title: 'Blank' });
    await track(blank.id, 'en', [], { cues: [{ start_ms: 0, end_ms: 1000, text: '   ' }] });
    await lesson({ title: 'Kept' }, { en: [ADD] });

    expect((await askIndex()).map((video) => video.rows.map((row) => row.title))).toEqual([['Kept']]);
  });

  it('puts only the title in a video’s first window when it has no description', async () => {
    await lesson({ title: 'Refund handling', description: '' }, { en: [ADD] });
    const [video] = await askIndex();
    expect(video.rows[0].windows.en?.[0]).toEqual({ start_sec: 0, text: 'Refund handling' });
  });

  it('is empty when there is nothing to read', async () => {
    expect(await askIndex()).toEqual([]);
  });

  it('is read once and reused until it is forgotten', async () => {
    await lesson({ title: 'First' }, { en: [ADD] });
    const first = await askIndex();
    await lesson({ title: 'Second' }, { en: [ADD] });
    expect(await askIndex()).toBe(first);
    expect(first).toHaveLength(1);
    forgetAskIndex();
    expect((await askIndex()).flatMap((video) => video.rows.map((row) => row.title)).sort((a, b) => a.localeCompare(b))).toEqual(['First', 'Second']);
  });
});

describe('watchedTutorialIds', () => {
  const mark = (userId: string, tutorialId: string, completed: boolean) =>
    TutorialViewModel.create({ user_id: userId, tutorial_id: tutorialId, watched_at: new Date(), completed });
  const play = (userId: string, tutorialId: string, kind: 'PLAY' | 'SHARE') =>
    TutorialActivityModel.create({ user_id: userId, tutorial_id: tutorialId, kind, day: '2026-12-24' });

  it('says how far the person got in each recording, from the watch tracker and the watched marks, and never from a bare play', async () => {
    const me = newId();
    const [finished, started, untouched, marked, markedDone, played, shared] = Array.from({ length: 7 }, () => newId());
    await watched(me, finished, true);
    await watched(me, started, false);
    await LearningProgressModel.create({ user_id: me, tutorial_id: untouched, watched_sec: 0, completed: false });
    await mark(me, marked, false);
    await mark(me, markedDone, true);
    await play(me, played, 'PLAY');
    await play(me, shared, 'SHARE');

    const levels = await watchedTutorialIds(me);

    expect(Object.fromEntries(levels)).toEqual({
      [finished]: 'completed',
      [started]: 'watched',
      [marked]: 'watched',
      [markedDone]: 'completed',
    });
    expect(levels.has(played)).toBe(false);
  });

  it('keeps the furthest answer when a recording is in more than one place', async () => {
    const me = newId();
    const [a, b, c] = Array.from({ length: 3 }, () => newId());
    await watched(me, a, false);
    await mark(me, a, true);
    await watched(me, b, true);
    await mark(me, b, false);
    await watched(me, c, false);
    await mark(me, c, false);

    const levels = await watchedTutorialIds(me);

    expect(levels.get(a)).toBe('completed');
    expect(levels.get(b)).toBe('completed');
    expect(levels.get(c)).toBe('watched');
  });

  it('is only about this person, and empty for someone with no history or an id that names nobody', async () => {
    const me = newId();
    const someoneElse = newId();
    const video = newId();
    await watched(someoneElse, video, true);
    await mark(someoneElse, video, true);
    await play(someoneElse, video, 'PLAY');
    expect((await watchedTutorialIds(me)).size).toBe(0);
    expect((await watchedTutorialIds('not-an-id')).size).toBe(0);
  });
});
