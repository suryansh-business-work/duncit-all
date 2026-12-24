/**
 * Taking a comment down: by its author or by a moderator, once however many
 * times it is asked for. A comment nobody answered is gone; one with replies
 * stays as "removed" so the thread keeps its shape, and goes when its last
 * reply does. The video's comment count follows every one of these.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { logs } from '@observability/log';
import { TutorialModel } from '../../tutorial.model';
import { TutorialCommentModel } from '../../tutorialEngagement.model';
import { tutorialCommentService as comments } from '../../tutorialComment.service';
import { tutorialResolvers } from '../../tutorial.resolver';
import { TUTORIAL_COMMENT_REASON_MAX } from '../../tutorial.validator';
import { counters, newId, refusal, tutorial } from './tutorial.helpers';
import { buildCommentIndexes, idsOf, person, stored, textsOf } from './tutorial.comments.helpers';

const { Mutation } = tutorialResolvers;

beforeAll(buildCommentIndexes);
beforeEach(async () => {
  await enableSupport();
  jest.spyOn(logs.server, 'info').mockImplementation(() => undefined as never);
});
afterEach(() => jest.restoreAllMocks());

const code = async (run: () => unknown) => (await refusal(run)).extensions.code;
const moderator = (role: string) => makeContext({ id: newId(), roles: [role] });
const remove = (ctx: ReturnType<typeof makeContext>, comment_id: string, reason?: string) =>
  Mutation.removeTutorialComment({}, { comment_id, reason }, ctx);

/** What the comment sections show: every comment still readable, counted level by level the way a member pages through them. */
async function shown(viewer: string, id: string, parent?: string): Promise<number> {
  const page = await comments.list(viewer, id, { parent_id: parent, page_size: 50 });
  let total = 0;
  for (const row of page.rows) total += (row.removed ? 0 : 1) + (row.reply_count > 0 ? await shown(viewer, id, row.id) : 0);
  return total;
}

describe('an author takes their own comment down', () => {
  it('and it is gone, counted off the video once, whoever asks again', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    expect((await counters(id)).comment_count).toBe(1);

    expect(await comments.deleteMine(ravi, top.id)).toBe(false);
    expect(await comments.deleteMine(asha, top.id)).toBe(true);
    expect(await comments.deleteMine(asha, top.id)).toBe(false);
    expect(await comments.deleteMine(asha, newId())).toBe(false);
    expect(await code(() => comments.deleteMine(asha, 'nope'))).toBe('BAD_USER_INPUT');

    expect((await counters(id)).comment_count).toBe(0);
    expect(idsOf(await comments.list(asha, id))).toEqual([]);
    expect(await stored(top.id)).toMatchObject({ removed_by: expect.anything(), removed_reason: '' });
    expect((await stored(top.id)).deleted_at).toBeInstanceOf(Date);
  });

  it('and a reply leaves its parent’s reply count, which stays on show', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Great video');
    const reply = await comments.add(ravi, id, 'Agree', [], top.id);
    expect(await comments.deleteMine(ravi, reply.id)).toBe(true);
    expect(await stored(top.id)).toMatchObject({ reply_count: 0, deleted_at: null, removed_at: null });
    expect((await comments.list(asha, id)).rows[0]).toMatchObject({ id: top.id, reply_count: 0, removed: false });
    expect((await counters(id)).comment_count).toBe(1);
  });

  it('even one written before replies existed, which has no counters of its own', async () => {
    const { id, doc } = await tutorial();
    const asha = await person('Asha');
    const inserted = await TutorialCommentModel.collection.insertOne({
      tutorial_id: doc._id,
      user_id: new Types.ObjectId(asha),
      text: 'Old comment',
      deleted_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    });
    await TutorialModel.updateOne({ _id: id }, { $set: { comment_count: 1 } });

    expect(await comments.deleteMine(asha, String(inserted.insertedId))).toBe(true);
    expect((await stored(String(inserted.insertedId))).deleted_at).toBeInstanceOf(Date);
    expect((await counters(id)).comment_count).toBe(0);
    expect(idsOf(await comments.list(asha, id))).toEqual([]);
  });
});

describe('a comment with replies', () => {
  it('stays as "removed" with nothing of its own showing, and its replies keep their place', async () => {
    const { id } = await tutorial();
    const [asha, ravi, meena] = [await person('Asha'), await person('Ravi'), await person('Meena')];
    const top = await comments.add(asha, id, 'Great video');
    await comments.add(ravi, id, 'Agree', [], top.id);
    await comments.add(meena, id, 'Same here', [], top.id);
    await comments.toggleLike(ravi, top.id);
    await comments.recordShare(ravi, top.id);

    expect(await comments.deleteMine(asha, top.id)).toBe(true);
    expect((await comments.list(ravi, id)).rows[0]).toMatchObject({
      id: top.id,
      removed: true,
      text: '',
      author_id: '',
      author_name: '',
      author_avatar: null,
      like_count: 0,
      share_count: 0,
      liked_by_me: false,
      mine: false,
      reply_count: 2,
    });
    expect(textsOf(await comments.list(ravi, id, { parent_id: top.id, sort: 'OLDEST' }))).toEqual(['Agree', 'Same here']);
    expect(await stored(top.id)).toMatchObject({ deleted_at: null, text: 'Great video' });
    expect((await stored(top.id)).removed_at).toBeInstanceOf(Date);
    expect((await counters(id)).comment_count).toBe(2);

    expect(await comments.deleteMine(asha, top.id)).toBe(false);
    expect((await counters(id)).comment_count).toBe(2);
    expect(await code(() => comments.toggleLike(ravi, top.id))).toBe('NOT_FOUND');
    expect(await code(() => comments.edit(asha, top.id, 'Edited'))).toBe('NOT_FOUND');
    expect(await code(() => comments.add(ravi, id, 'Too late', [], top.id))).toBe('NOT_FOUND');
  });

  it('goes for good when its last reply goes, the whole thread up from the deepest reply', async () => {
    const { id } = await tutorial();
    const [asha, ravi, meena] = [await person('Asha'), await person('Ravi'), await person('Meena')];
    const top = await comments.add(asha, id, 'Top');
    const reply = await comments.add(ravi, id, 'Reply', [], top.id);
    const deeper = await comments.add(meena, id, 'Deeper', [], reply.id);

    await comments.deleteMine(asha, top.id);
    await comments.deleteMine(ravi, reply.id);
    expect((await counters(id)).comment_count).toBe(1);
    expect((await stored(top.id)).deleted_at).toBeNull();
    expect((await stored(reply.id)).deleted_at).toBeNull();

    expect(await comments.deleteMine(meena, deeper.id)).toBe(true);
    for (const comment of [top, reply, deeper]) expect((await stored(comment.id)).deleted_at).toBeInstanceOf(Date);
    expect((await counters(id)).comment_count).toBe(0);
    expect((await comments.list(asha, id)).total).toBe(0);
  });

  it('stays while another reply is still under it', async () => {
    const { id } = await tutorial();
    const [asha, ravi, meena] = [await person('Asha'), await person('Ravi'), await person('Meena')];
    const top = await comments.add(asha, id, 'Top');
    const first = await comments.add(ravi, id, 'First', [], top.id);
    await comments.add(meena, id, 'Second', [], top.id);
    await comments.deleteMine(asha, top.id);

    expect(await comments.deleteMine(ravi, first.id)).toBe(true);
    expect(await stored(top.id)).toMatchObject({ reply_count: 1, deleted_at: null });
    expect(textsOf(await comments.list(asha, id, { parent_id: top.id }))).toEqual(['Second']);
    expect((await counters(id)).comment_count).toBe(1);
    expect(await shown(asha, id)).toBe(1);
  });

  it('leaves a parent whose reply count already reads zero as it is', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Top');
    const reply = await comments.add(ravi, id, 'Reply', [], top.id);
    await TutorialCommentModel.updateOne({ _id: top.id }, { $set: { reply_count: 0 } });

    expect(await comments.deleteMine(ravi, reply.id)).toBe(true);
    expect(await stored(top.id)).toMatchObject({ reply_count: 0, deleted_at: null, removed_at: null });
  });

  it('does not take a parent that is already gone down a second time', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Top');
    const reply = await comments.add(ravi, id, 'Reply', [], top.id);
    await comments.deleteMine(asha, top.id);
    const taken = new Date('2026-01-02T03:04:05.000Z');
    await TutorialCommentModel.updateOne({ _id: top.id }, { $set: { deleted_at: taken } });

    expect(await comments.deleteMine(ravi, reply.id)).toBe(true);
    const parent = await stored(top.id);
    expect(parent.reply_count).toBe(0);
    expect(parent.deleted_at?.toISOString()).toBe(taken.toISOString());
  });
});

describe('a moderator takes a comment down', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'SUPPORT_MANAGER', 'WEBSITE_MANAGER'])(
    '%s removes anyone’s comment, with the reason kept and logged, once',
    async (role) => {
      const info = jest.mocked(logs.server.info);
      const { id } = await tutorial();
      const asha = await person('Asha');
      const top = await comments.add(asha, id, 'Spammy link');
      const ctx = moderator(role);
      const actor = ctx.user?.id;

      expect(await remove(ctx, top.id, '  Spam  ')).toBe(true);
      const row = await stored(top.id);
      expect(row.removed_reason).toBe('Spam');
      expect(String(row.removed_by)).toBe(actor);
      expect(row.deleted_at).toBeInstanceOf(Date);
      expect((await counters(id)).comment_count).toBe(0);
      expect(info).toHaveBeenCalledWith('tutorialComment.service', 'moderate', { comment_id: top.id, actor_id: actor, reason: 'Spam' });

      expect(await remove(ctx, top.id, 'Again')).toBe(false);
      expect(await comments.deleteMine(asha, top.id)).toBe(false);
      expect(info.mock.calls.filter(([scope]) => scope === 'tutorialComment.service')).toHaveLength(1);
      expect((await stored(top.id)).removed_reason).toBe('Spam');
    }
  );

  it('keeps a removed comment’s replies, and no reason is needed', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Rude comment');
    await comments.add(ravi, id, 'Polite answer', [], top.id);

    expect(await remove(moderator('SUPPORT_MANAGER'), top.id)).toBe(true);
    expect(await stored(top.id)).toMatchObject({ removed_reason: '', deleted_at: null });
    expect((await stored(top.id)).removed_at).toBeInstanceOf(Date);
    expect((await comments.list(ravi, id)).rows[0]).toMatchObject({ removed: true, text: '', reply_count: 1 });
    expect(textsOf(await comments.list(ravi, id, { parent_id: top.id }))).toEqual(['Polite answer']);
    expect((await counters(id)).comment_count).toBe(1);
  });

  it('is refused a reason over the limit, and takes one of exactly the limit', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Comment');
    const ctx = moderator('SUPER_ADMIN');

    const error = await refusal(() => remove(ctx, top.id, 'x'.repeat(TUTORIAL_COMMENT_REASON_MAX + 1)));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', errors: [`Keep the reason under ${TUTORIAL_COMMENT_REASON_MAX} characters`] });
    expect(await stored(top.id)).toMatchObject({ deleted_at: null, removed_at: null });
    expect((await counters(id)).comment_count).toBe(1);

    expect(await remove(ctx, top.id, 'x'.repeat(TUTORIAL_COMMENT_REASON_MAX))).toBe(true);
    expect((await stored(top.id)).removed_reason).toHaveLength(TUTORIAL_COMMENT_REASON_MAX);
  });

  it('reaches a staff-only video’s comments for the Learning console, and no member video’s', async () => {
    const staffVideo = await tutorial({ audience: 'STAFF', portal: 'crm' });
    const memberVideo = await tutorial({ title: 'For members' });
    const asha = await person('Asha');
    const unclear = await comments.add(asha, staffVideo.id, 'Unclear', ['CRM_MANAGER']);
    const hello = await comments.add(asha, memberVideo.id, 'Hello');
    const learning = moderator('LEARNING_MANAGER');

    expect(await code(() => remove(learning, hello.id, 'Off topic'))).toBe('FORBIDDEN');
    expect(await stored(hello.id)).toMatchObject({ deleted_at: null, removed_at: null });
    expect((await counters(memberVideo.id)).comment_count).toBe(1);

    expect(await remove(learning, unclear.id, 'Off topic')).toBe(true);
    expect((await stored(unclear.id)).removed_reason).toBe('Off topic');
    expect((await counters(staffVideo.id)).comment_count).toBe(0);
  });

  it('is not open to members or other staff seats, and tells a stranger nothing about an id', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Comment');

    for (const role of ['USER', 'FINANCE_MANAGER', 'CRM_MANAGER']) {
      expect(await code(() => remove(moderator(role), top.id))).toBe('FORBIDDEN');
      expect(await code(() => remove(moderator(role), newId()))).toBe('FORBIDDEN');
    }
    expect(await stored(top.id)).toMatchObject({ deleted_at: null, removed_at: null });
    expect((await counters(id)).comment_count).toBe(1);
  });

  it('is told when the comment is unknown or the id is malformed', async () => {
    const ctx = moderator('SUPER_ADMIN');
    expect(await code(() => remove(ctx, newId()))).toBe('NOT_FOUND');
    expect(await code(() => remove(ctx, 'nope'))).toBe('BAD_USER_INPUT');
  });
});

describe('the video’s comment count', () => {
  it('equals the comments on show through adding, replying, taking down and removing, and each only once', async () => {
    const { id } = await tutorial();
    const [asha, ravi, meena] = [await person('Asha'), await person('Ravi'), await person('Meena')];
    const onShow = () => TutorialCommentModel.countDocuments({ tutorial_id: id, deleted_at: null, removed_at: null });
    const agree = async (expected: number) => {
      expect((await counters(id)).comment_count).toBe(expected);
      expect(await onShow()).toBe(expected);
      expect(await shown(asha, id)).toBe(expected);
    };

    const first = await comments.add(asha, id, 'First');
    await agree(1);
    const reply = await comments.add(ravi, id, 'Reply', [], first.id);
    await agree(2);
    const deeper = await comments.add(meena, id, 'Deeper', [], reply.id);
    await agree(3);
    const second = await comments.add(ravi, id, 'Second');
    await agree(4);
    const beside = await comments.add(asha, id, 'Beside', [], deeper.id);
    expect(beside).toMatchObject({ depth: 2, parent_id: reply.id });
    await agree(5);

    expect(await comments.deleteMine(asha, first.id)).toBe(true);
    await agree(4);
    expect(await comments.deleteMine(asha, first.id)).toBe(false);
    await agree(4);

    expect(await comments.moderate(newId(), second.id, 'Off topic')).toBe(true);
    await agree(3);
    expect(await comments.moderate(newId(), second.id, 'Off topic')).toBe(false);
    await agree(3);

    expect(await comments.deleteMine(asha, beside.id)).toBe(true);
    await agree(2);
    expect(await comments.deleteMine(meena, deeper.id)).toBe(true);
    await agree(1);
    expect(await comments.deleteMine(ravi, reply.id)).toBe(true);
    await agree(0);
    expect(await TutorialCommentModel.countDocuments({ tutorial_id: id, deleted_at: null })).toBe(0);
  });
});
