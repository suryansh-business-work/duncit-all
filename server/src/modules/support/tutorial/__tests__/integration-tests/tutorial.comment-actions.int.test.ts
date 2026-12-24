/**
 * What members do with a comment — like it, share it — counted by people and
 * never twice, refused once the comment is gone or Support switches the
 * feature off; the same operations through the GraphQL resolvers; and what a
 * deleted video leaves behind.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { TutorialModel } from '../../tutorial.model';
import { TutorialCommentModel } from '../../tutorialEngagement.model';
import { TutorialCommentLikeModel, TutorialCommentShareModel } from '../../tutorialCommentEngagement.model';
import { tutorialCommentService as comments } from '../../tutorialComment.service';
import { tutorialResolvers } from '../../tutorial.resolver';
import { tutorialService } from '../../tutorial.service';
import { changeSettings, newId, refusal, tutorial } from './tutorial.helpers';
import { buildCommentIndexes, person, stored, textsOf } from './tutorial.comments.helpers';

const { Query, Mutation } = tutorialResolvers;

beforeAll(buildCommentIndexes);
beforeEach(enableSupport);
afterEach(() => jest.restoreAllMocks());

const code = async (run: () => unknown) => (await refusal(run)).extensions.code;
const duplicate = () => Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

describe('liking a comment', () => {
  it('likes and unlikes, counts each person once and shows the viewer their own like', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');

    expect(await comments.toggleLike(ravi, top.id)).toEqual({ comment_id: top.id, tutorial_id: id, liked: true, like_count: 1 });
    expect(await comments.toggleLike(asha, top.id)).toMatchObject({ liked: true, like_count: 2 });
    expect((await comments.list(ravi, id)).rows[0]).toMatchObject({ like_count: 2, liked_by_me: true });
    expect((await comments.list('', id)).rows[0]).toMatchObject({ like_count: 2, liked_by_me: false });

    expect(await comments.toggleLike(ravi, top.id)).toMatchObject({ liked: false, like_count: 1 });
    expect((await comments.list(ravi, id)).rows[0]).toMatchObject({ like_count: 1, liked_by_me: false });
    expect(await TutorialCommentLikeModel.countDocuments({ comment_id: top.id })).toBe(1);
    expect((await stored(top.id)).like_count).toBe(1);
  });

  it('likes a reply on its own, and the top-level comment keeps its count', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    const reply = await comments.add(ravi, id, 'Agree', [], top.id);
    await comments.toggleLike(asha, reply.id);
    expect((await stored(reply.id)).like_count).toBe(1);
    expect((await stored(top.id)).like_count).toBe(0);
  });

  it('counts a like once when a parallel tap inserted the same one first', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentLikeModel, 'create').mockRejectedValueOnce(duplicate() as never);
    expect(await comments.toggleLike(ravi, top.id)).toMatchObject({ liked: true, like_count: 0 });
    expect((await stored(top.id)).like_count).toBe(0);
  });

  it('passes on any other database failure, with nothing counted', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentLikeModel, 'create').mockRejectedValueOnce(new Error('no disk') as never);
    await expect(comments.toggleLike(ravi, top.id)).rejects.toThrow('no disk');
    expect((await stored(top.id)).like_count).toBe(0);
  });

  it('never takes the count below zero when the counter and the like rows disagree', async () => {
    const { id, doc } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    await TutorialCommentLikeModel.create({ comment_id: top.id, tutorial_id: doc._id, user_id: ravi });
    expect(await comments.toggleLike(ravi, top.id)).toMatchObject({ liked: false, like_count: 0 });
    expect((await stored(top.id)).like_count).toBe(0);
  });

  it('reads a comment written before likes existed as having none, and unliking it stays at zero', async () => {
    const { id, doc } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const inserted = await TutorialCommentModel.collection.insertOne({
      tutorial_id: doc._id,
      user_id: new Types.ObjectId(asha),
      text: 'Old comment',
      deleted_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    });
    const oldId = String(inserted.insertedId);
    expect(await comments.toggleLike(ravi, oldId)).toMatchObject({ liked: true, like_count: 1 });
    await TutorialCommentModel.collection.updateOne({ _id: inserted.insertedId }, { $unset: { like_count: '' } });
    expect(await comments.toggleLike(ravi, oldId)).toMatchObject({ liked: false, like_count: 0 });
    expect(await comments.list(ravi, id)).toMatchObject({ total: 1 });
  });

  it('answers a count of zero when the comment vanishes while the like is being counted', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentModel, 'findById').mockReturnValueOnce({ select: () => ({ lean: async () => null }) } as never);
    expect(await comments.toggleLike(ravi, top.id)).toMatchObject({ liked: true, like_count: 0 });
  });

  it('is refused once Support switches comments off, and nothing is stored', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    await changeSettings({ allow_comments: false });
    expect(await code(() => comments.toggleLike(ravi, top.id))).toBe('FORBIDDEN');
    expect(await TutorialCommentLikeModel.countDocuments({})).toBe(0);
  });
});

describe('sharing a comment', () => {
  it('counts a person once a day, and different people each', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');

    expect(await comments.recordShare(ravi, top.id)).toEqual({ tutorial_id: id, count: 1 });
    expect(await comments.recordShare(ravi, top.id)).toEqual({ tutorial_id: id, count: 1 });
    expect(await comments.recordShare(asha, top.id)).toEqual({ tutorial_id: id, count: 2 });
    expect((await comments.list(ravi, id)).rows[0].share_count).toBe(2);
    expect(await TutorialCommentShareModel.countDocuments({ comment_id: top.id })).toBe(2);
  });

  it('counts again the next day: an earlier day does not block today', async () => {
    const { id, doc } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    await TutorialCommentShareModel.create({ comment_id: top.id, tutorial_id: doc._id, user_id: ravi, day: '2020-01-01' });
    expect(await comments.recordShare(ravi, top.id)).toEqual({ tutorial_id: id, count: 1 });
    expect(await TutorialCommentShareModel.countDocuments({ comment_id: top.id, user_id: ravi })).toBe(2);
  });

  it('counts once when a parallel call recorded the same share first', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentShareModel, 'create').mockRejectedValueOnce(duplicate() as never);
    expect(await comments.recordShare(ravi, top.id)).toEqual({ tutorial_id: id, count: 0 });
  });

  it('passes on any other database failure, with nothing counted', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentShareModel, 'create').mockRejectedValueOnce(new Error('no disk') as never);
    await expect(comments.recordShare(ravi, top.id)).rejects.toThrow('no disk');
    expect((await stored(top.id)).share_count).toBe(0);
  });

  it('is refused once Support switches sharing off, and nothing is stored', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    await changeSettings({ allow_share: false });
    expect(await code(() => comments.recordShare(ravi, top.id))).toBe('FORBIDDEN');
    expect(await TutorialCommentShareModel.countDocuments({})).toBe(0);
  });
});

describe('a comment that cannot be liked or shared', () => {
  it('is unknown, from a video no longer published, gone or removed; a malformed id is a bad input', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const gone = await comments.add(asha, id, 'Soon gone');
    await comments.deleteMine(asha, gone.id);
    const kept = await comments.add(asha, id, 'Has an answer');
    await comments.add(ravi, id, 'Answer', [], kept.id);
    await comments.deleteMine(asha, kept.id);
    const hidden = await tutorial({ title: 'Hidden' });
    const underHidden = await comments.add(asha, hidden.id, 'Soon unpublished');
    await TutorialModel.updateOne({ _id: hidden.id }, { $set: { status: 'DRAFT' } });

    const acts = [(target: string) => comments.toggleLike(ravi, target), (target: string) => comments.recordShare(ravi, target)];
    for (const act of acts) {
      for (const target of [newId(), gone.id, kept.id, underHidden.id]) {
        expect(await code(() => act(target))).toBe('NOT_FOUND');
      }
      expect(await code(() => act('nope'))).toBe('BAD_USER_INPUT');
    }
    expect(await TutorialCommentLikeModel.countDocuments({})).toBe(0);
    expect(await TutorialCommentShareModel.countDocuments({})).toBe(0);
  });
});

describe('the comment operations through GraphQL', () => {
  it('a signed-in member comments, replies, edits, likes and shares, and an older app still reads the flat list', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const ravi = await person('Ravi');
    const ctx = (who: string) => makeContext({ id: who, roles: ['USER'] });

    const top = await Mutation.addTutorialComment({}, { tutorial_id: id, text: ' Great video ' }, ctx(asha));
    expect(top).toMatchObject({ text: 'Great video', depth: 0, parent_id: null, mine: true });
    const reply = await Mutation.addTutorialComment({}, { tutorial_id: id, text: 'Agree', parent_id: top.id }, ctx(ravi));
    expect(reply).toMatchObject({ depth: 1, parent_id: top.id });

    expect(await Mutation.editTutorialComment({}, { comment_id: reply.id, text: 'Fully agree' }, ctx(ravi))).toMatchObject({ text: 'Fully agree', edited: true });
    expect(await Mutation.toggleTutorialCommentLike({}, { comment_id: top.id }, ctx(ravi))).toMatchObject({ liked: true, like_count: 1 });
    expect(await Mutation.recordTutorialCommentShare({}, { comment_id: top.id }, ctx(ravi))).toEqual({ tutorial_id: id, count: 1 });

    const older = await Query.tutorialComments({}, { tutorial_id: id }, ctx(ravi));
    expect(older.rows.map((row) => row.id)).toEqual([top.id]);
    expect(older.rows[0]).toMatchObject({ reply_count: 1, like_count: 1, share_count: 1, liked_by_me: true });
    const replies = await Query.tutorialComments({}, { tutorial_id: id, parent_id: top.id, sort: 'OLDEST', page_size: 5 }, makeContext());
    expect(textsOf(replies)).toEqual(['Fully agree']);

    expect(await Mutation.deleteMyTutorialComment({}, { comment_id: reply.id }, ctx(ravi))).toBe(true);
    expect((await Query.tutorialComments({}, { tutorial_id: id, parent_id: top.id }, ctx(ravi))).total).toBe(0);
  });

  it('refuses everybody who is not signed in, whatever they try', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Great video');
    const anon = makeContext();
    const runs = [
      () => Mutation.addTutorialComment({}, { tutorial_id: id, text: 'Hi' }, anon),
      () => Mutation.editTutorialComment({}, { comment_id: top.id, text: 'Edited' }, anon),
      () => Mutation.toggleTutorialCommentLike({}, { comment_id: top.id }, anon),
      () => Mutation.recordTutorialCommentShare({}, { comment_id: top.id }, anon),
      () => Mutation.deleteMyTutorialComment({}, { comment_id: top.id }, anon),
      () => Mutation.removeTutorialComment({}, { comment_id: top.id }, anon),
    ];
    for (const run of runs) expect(await code(run)).toBe('UNAUTHENTICATED');
    expect(await stored(top.id)).toMatchObject({ text: 'Great video', like_count: 0, share_count: 0, deleted_at: null });
  });
});

describe('deleting a learning', () => {
  it('removes its comments and what members did with them, and only its own', async () => {
    const { id } = await tutorial();
    const other = await tutorial({ title: 'Another video' });
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    await comments.add(ravi, id, 'Agree', [], top.id);
    await comments.toggleLike(ravi, top.id);
    await comments.recordShare(ravi, top.id);
    const kept = await comments.add(asha, other.id, 'Over there');
    await comments.toggleLike(ravi, kept.id);
    await comments.recordShare(ravi, kept.id);

    expect(await tutorialService.remove(id)).toBe(true);
    expect(await TutorialCommentModel.countDocuments({ tutorial_id: id })).toBe(0);
    expect(await TutorialCommentLikeModel.countDocuments({ tutorial_id: id })).toBe(0);
    expect(await TutorialCommentShareModel.countDocuments({ tutorial_id: id })).toBe(0);
    expect(await TutorialCommentModel.countDocuments({ tutorial_id: other.id })).toBe(1);
    expect(await TutorialCommentLikeModel.countDocuments({ tutorial_id: other.id })).toBe(1);
    expect(await TutorialCommentShareModel.countDocuments({ tutorial_id: other.id })).toBe(1);
  });
});
