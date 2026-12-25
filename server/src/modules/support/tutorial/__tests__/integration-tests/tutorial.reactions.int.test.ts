/**
 * What members do with a Learnings video — save, rate, play, share, download —
 * counted by people, not taps, and refused once Support switches it off.
 */
import { inSequence } from '@utils/in-sequence';
import { TutorialActivityModel, TutorialRatingModel, TutorialSaveModel, TutorialViewModel } from '../../tutorialEngagement.model';
import { TutorialModel } from '../../tutorial.model';
import { tutorialEngagementService } from '../../tutorialEngagement.service';
import { tutorialReactionService } from '../../tutorialReaction.service';
import { tutorialService } from '../../tutorial.service';
import { changeSettings, counters, newId, refusal, tutorial } from './tutorial.helpers';

beforeAll(async () => {
  await Promise.all([
    TutorialSaveModel.createIndexes(),
    TutorialRatingModel.createIndexes(),
    TutorialActivityModel.createIndexes(),
    TutorialViewModel.createIndexes(),
  ]);
});

describe('save', () => {
  it('saves, then unsaves, moving the count with the row', async () => {
    const { id } = await tutorial();
    const member = newId();
    expect(await tutorialReactionService.toggleSave(member, id)).toEqual({ tutorial_id: id, saved: true, save_count: 1 });
    expect(await tutorialReactionService.toggleSave(newId(), id)).toMatchObject({ saved: true, save_count: 2 });
    expect(await tutorialReactionService.toggleSave(member, id)).toEqual({ tutorial_id: id, saved: false, save_count: 1 });
  });

  it('counts two simultaneous taps of one member once', async () => {
    const { id } = await tutorial();
    const member = newId();
    await Promise.all([tutorialReactionService.toggleSave(member, id), tutorialReactionService.toggleSave(member, id)]);
    const rows = await TutorialSaveModel.countDocuments({ tutorial_id: id });
    expect((await counters(id)).save_count).toBe(rows);
  });

  it('is refused on a draft, an unknown id and while switched off', async () => {
    const draft = await tutorial({ status: 'DRAFT' });
    expect((await refusal(() => tutorialReactionService.toggleSave(newId(), draft.id))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => tutorialReactionService.toggleSave(newId(), 'nope'))).extensions.code).toBe('BAD_USER_INPUT');
    const { id } = await tutorial();
    await changeSettings({ allow_save: false });
    expect((await refusal(() => tutorialReactionService.toggleSave(newId(), id))).extensions.code).toBe('FORBIDDEN');
    expect(await TutorialSaveModel.countDocuments({})).toBe(0);
  });
});

describe('like and comment', () => {
  it('likes, then unlikes, moving the count with the row', async () => {
    const { id } = await tutorial();
    const member = newId();
    expect(await tutorialEngagementService.toggleLike(member, id)).toEqual({ tutorial_id: id, liked: true, like_count: 1 });
    expect(await tutorialEngagementService.toggleLike(newId(), id)).toMatchObject({ liked: true, like_count: 2 });
    expect(await tutorialEngagementService.toggleLike(member, id)).toEqual({ tutorial_id: id, liked: false, like_count: 1 });
  });

  it('lowers the count once when a member deletes their own comment, and never for somebody else', async () => {
    const { id } = await tutorial();
    const member = newId();
    const comment = await tutorialEngagementService.addComment(member, id, '  Clear, thanks  ');
    expect(comment).toMatchObject({ text: 'Clear, thanks', is_mine: true });
    expect((await counters(id)).comment_count).toBe(1);
    expect(await tutorialEngagementService.deleteMyComment(newId(), comment.id)).toBe(false);
    expect((await counters(id)).comment_count).toBe(1);
    expect(await tutorialEngagementService.deleteMyComment(member, comment.id)).toBe(true);
    expect(await tutorialEngagementService.deleteMyComment(member, comment.id)).toBe(false);
    expect((await counters(id)).comment_count).toBe(0);
  });
});

describe('when the database refuses the write', () => {
  afterEach(() => jest.restoreAllMocks());

  it('says so and counts nothing, for a save and for a play', async () => {
    const { id } = await tutorial();
    jest.spyOn(TutorialSaveModel, 'create').mockRejectedValueOnce(new Error('no disk'));
    await expect(tutorialReactionService.toggleSave(newId(), id)).rejects.toThrow('no disk');
    jest.spyOn(TutorialActivityModel, 'create').mockRejectedValueOnce(new Error('no disk'));
    await expect(tutorialReactionService.recordPlay(newId(), id)).rejects.toThrow('no disk');
    expect(await counters(id)).toMatchObject({ save_count: 0, play_count: 0 });
  });
});

describe('was this helpful?', () => {
  it('moves one answer between the two counts and takes it back', async () => {
    const { id } = await tutorial();
    const member = newId();
    const rate = (helpful: boolean | null) => tutorialReactionService.rate(member, id, helpful);
    expect(await rate(true)).toEqual({ tutorial_id: id, helpful: true, helpful_count: 1, not_helpful_count: 0 });
    expect(await rate(true)).toMatchObject({ helpful_count: 1, not_helpful_count: 0 });
    expect(await rate(false)).toMatchObject({ helpful: false, helpful_count: 0, not_helpful_count: 1 });
    expect(await rate(null)).toEqual({ tutorial_id: id, helpful: null, helpful_count: 0, not_helpful_count: 0 });
    expect(await rate(null)).toMatchObject({ helpful_count: 0, not_helpful_count: 0 });
    expect(await TutorialRatingModel.countDocuments({})).toBe(0);
  });

  it('is refused while switched off', async () => {
    const { id } = await tutorial();
    await changeSettings({ allow_rating: false });
    expect((await refusal(() => tutorialReactionService.rate(newId(), id, true))).extensions.code).toBe('FORBIDDEN');
  });
});

describe('play, share and download', () => {
  it('counts each member once a day, however often the call is repeated', async () => {
    const { id } = await tutorial();
    const member = newId();
    await tutorialReactionService.recordPlay(member, id);
    expect(await tutorialReactionService.recordPlay(member, id)).toEqual({ tutorial_id: id, count: 1 });
    expect(await tutorialReactionService.recordPlay(newId(), id)).toEqual({ tutorial_id: id, count: 2 });
    await Promise.all([tutorialReactionService.recordShare(member, id), tutorialReactionService.recordShare(member, id)]);
    expect(await counters(id)).toMatchObject({ play_count: 2, share_count: 1, download_count: 0 });
  });

  it('refuses a share while sharing is off, and a play of a draft', async () => {
    const { id } = await tutorial();
    await changeSettings({ allow_share: false });
    expect((await refusal(() => tutorialReactionService.recordShare(newId(), id))).extensions.code).toBe('FORBIDDEN');
    const draft = await tutorial({ status: 'DRAFT' });
    expect((await refusal(() => tutorialReactionService.recordPlay(newId(), draft.id))).extensions.code).toBe('NOT_FOUND');
  });

  it('hands out a download link only once Support allows downloads', async () => {
    const { id } = await tutorial({ title: 'Join a pod: पहला कदम!' });
    const member = newId();
    expect((await refusal(() => tutorialReactionService.download(member, id))).extensions.code).toBe('DOWNLOADS_OFF');
    await changeSettings({ allow_download: true });
    const file = await tutorialReactionService.download(member, id);
    expect(new URL(file.url).searchParams.get('ik-attachment')).toBe('true');
    expect(file.file_name).toMatch(/^Join-a-pod-.*\.mp4$/);
    await tutorialReactionService.download(member, id);
    expect((await counters(id)).download_count).toBe(1);
  });
});

describe('watched', () => {
  it('counts a manual mark as a view that was not played through, until it is', async () => {
    const { id } = await tutorial();
    const member = newId();
    expect(await tutorialEngagementService.markWatched(member, id, true)).toMatchObject({ watched: true, view_count: 1 });
    expect((await TutorialViewModel.findOne({ tutorial_id: id }))?.completed).toBe(false);
    expect(await tutorialEngagementService.markWatched(member, id)).toMatchObject({ view_count: 1 });
    expect((await TutorialViewModel.findOne({ tutorial_id: id }))?.completed).toBe(true);
    // Marking it again never undoes a real play-through.
    await tutorialEngagementService.markWatched(member, id, true);
    expect((await TutorialViewModel.findOne({ tutorial_id: id }))?.completed).toBe(true);
  });
});

describe('comments', () => {
  it('are refused while switched off', async () => {
    const { id } = await tutorial();
    await changeSettings({ allow_comments: false });
    expect((await refusal(() => tutorialEngagementService.addComment(newId(), id, 'Hi'))).extensions.code).toBe('FORBIDDEN');
    await changeSettings({ allow_comments: true });
    const comment = await tutorialEngagementService.addComment(newId(), id, 'Hi');
    expect(comment.text).toBe('Hi');
    expect((await counters(id)).comment_count).toBe(1);
  });
});

describe('the feed', () => {
  it('carries this member\'s save and answer, and nobody else\'s', async () => {
    const { id } = await tutorial();
    const member = newId();
    await tutorialReactionService.toggleSave(member, id);
    await tutorialReactionService.rate(member, id, false);
    const [mine] = (await tutorialEngagementService.feed(member, {})).rows;
    expect(mine).toMatchObject({ saved_by_me: true, helpful_by_me: false, save_count: 1, not_helpful_count: 1 });
    const [theirs] = (await tutorialEngagementService.feed(newId(), {})).rows;
    expect(theirs).toMatchObject({ saved_by_me: false, helpful_by_me: null });
  });

  it('narrows to what the member saved, or has not watched yet', async () => {
    const first = await tutorial({ title: 'One', sort_order: 1 });
    const second = await tutorial({ title: 'Two', sort_order: 2 });
    const member = newId();
    await tutorialReactionService.toggleSave(member, second.id);
    await tutorialEngagementService.markWatched(member, second.id);
    const titles = async (args: Parameters<typeof tutorialEngagementService.feed>[1]) =>
      (await tutorialEngagementService.feed(member, args)).rows.map((row) => row.title);
    expect(await titles({ saved: true })).toEqual(['Two']);
    expect(await titles({ unwatched: true })).toEqual(['One']);
    expect(await titles({ saved: true, unwatched: true })).toEqual([]);
    expect(await titles({})).toEqual(['One', 'Two']);
    expect(first.id).not.toBe(second.id);
  });

  it('leads page 1 with the shared video even when it is on a later page', async () => {
    await inSequence([0, 1, 2, 3], (order) => tutorial({ title: `T${order}`, sort_order: order }));
    const last = await TutorialModel.findOne({ title: 'T3' });
    const focus = String(last?._id);
    const page1 = await tutorialEngagementService.feed(newId(), { focus, page_size: 2 });
    expect(page1.rows.map((row) => row.title)).toEqual(['T3', 'T0', 'T1']);
    const page2 = await tutorialEngagementService.feed(newId(), { focus, page: 2, page_size: 2 });
    expect(page2.rows.map((row) => row.title)).toEqual(['T2', 'T3']);
    const unknown = await tutorialEngagementService.feed(newId(), { focus: newId(), page_size: 2 });
    expect(unknown.rows.map((row) => row.title)).toEqual(['T0', 'T1']);
    const draft = await tutorial({ title: 'Draft', status: 'DRAFT' });
    const hidden = await tutorialEngagementService.feed(newId(), { focus: draft.id, page_size: 2 });
    expect(hidden.rows.map((row) => row.title)).toEqual(['T0', 'T1']);
    const bad = await tutorialEngagementService.feed(newId(), { focus: 'not-an-id', page_size: 2 });
    expect(bad.rows).toHaveLength(2);
  });
});

describe('deleting a learning', () => {
  it('removes everything members did with it', async () => {
    const { id } = await tutorial();
    const member = newId();
    await tutorialReactionService.toggleSave(member, id);
    await tutorialReactionService.rate(member, id, true);
    await tutorialReactionService.recordPlay(member, id);
    expect(await tutorialService.remove(id)).toBe(true);
    expect(await TutorialSaveModel.countDocuments({})).toBe(0);
    expect(await TutorialRatingModel.countDocuments({})).toBe(0);
    expect(await TutorialActivityModel.countDocuments({})).toBe(0);
    expect(await tutorialService.remove(id)).toBe(false);
  });
});

describe('publish and unpublish', () => {
  it('changes the status and nothing else', async () => {
    const { id } = await tutorial({ title: 'Keep me' });
    expect(await tutorialService.setStatus(id, 'DRAFT')).toMatchObject({ status: 'DRAFT', title: 'Keep me' });
    expect((await refusal(() => tutorialService.setStatus(newId(), 'DRAFT'))).extensions.code).toBe('NOT_FOUND');
  });
});
