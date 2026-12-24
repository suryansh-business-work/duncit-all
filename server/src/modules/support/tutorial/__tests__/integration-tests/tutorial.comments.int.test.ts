/**
 * Threaded comments under a Learning video: replies two levels deep (a reply to
 * a reply sits beside it and starts with the name it answers), the order a page
 * comes in, editing, and who may read and write at all.
 */
import { Types } from 'mongoose';
import { TutorialCommentModel } from '../../tutorialEngagement.model';
import { tutorialCommentService as comments } from '../../tutorialComment.service';
import { TUTORIAL_COMMENT_MAX } from '../../tutorial.validator';
import { changeSettings, counters, newId, refusal, tutorial } from './tutorial.helpers';
import { buildCommentIndexes, idsOf, person, stored, textsOf } from './tutorial.comments.helpers';

beforeAll(buildCommentIndexes);
afterEach(() => jest.restoreAllMocks());

const code = async (run: () => unknown) => (await refusal(run)).extensions.code;

describe('replies', () => {
  it('nest two deep, and a reply to a reply sits beside it starting with the name it answers', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha', 'Rao', 'https://cdn.example/asha.jpg');
    const ravi = await person('Ravi');
    const meena = await person('Meena');

    const top = await comments.add(asha, id, 'Great video');
    expect(top).toMatchObject({
      depth: 0,
      parent_id: null,
      reply_count: 0,
      like_count: 0,
      mine: true,
      is_mine: true,
      edited: false,
      removed: false,
      liked_by_me: false,
      author_name: 'Asha Rao',
      author_avatar: 'https://cdn.example/asha.jpg',
    });
    const reply = await comments.add(ravi, id, 'Agree', [], top.id);
    expect(reply).toMatchObject({ depth: 1, parent_id: top.id, text: 'Agree', author_name: 'Ravi', author_avatar: null, mine: true });
    const deeper = await comments.add(meena, id, 'Same here', [], reply.id);
    expect(deeper).toMatchObject({ depth: 2, parent_id: reply.id, text: 'Same here' });
    const beside = await comments.add(asha, id, 'Thanks all', [], deeper.id);
    expect(beside).toMatchObject({ depth: 2, parent_id: reply.id, text: '@Meena Thanks all' });

    const tops = await comments.list(asha, id);
    expect(tops.rows).toHaveLength(1);
    expect(tops.rows[0]).toMatchObject({ id: top.id, reply_count: 1, mine: true });
    const replies = await comments.list(asha, id, { parent_id: top.id });
    expect(replies.rows[0]).toMatchObject({ id: reply.id, reply_count: 2 });
    const leaves = await comments.list(asha, id, { parent_id: reply.id, sort: 'OLDEST' });
    expect(textsOf(leaves)).toEqual(['Same here', '@Meena Thanks all']);
    expect((await counters(id)).comment_count).toBe(4);
  });

  it('does not repeat the name a reply to a reply already starts with', async () => {
    const { id } = await tutorial();
    const [asha, meena] = [await person('Asha'), await person('Meena')];
    const top = await comments.add(asha, id, 'Great video');
    const reply = await comments.add(meena, id, 'Agree', [], top.id);
    const deeper = await comments.add(asha, id, 'Same here', [], reply.id);
    expect((await comments.add(meena, id, '@Asha thanks', [], deeper.id)).text).toBe('@Asha thanks');
  });

  it('adds no name when the person answered has none', async () => {
    const { id } = await tutorial();
    const [asha, nameless] = [await person('Asha'), await person('')];
    const top = await comments.add(asha, id, 'Great video');
    const reply = await comments.add(asha, id, 'Agree', [], top.id);
    const deeper = await comments.add(nameless, id, 'Same here', [], reply.id);
    expect((await comments.add(asha, id, 'Thanks', [], deeper.id)).text).toBe('Thanks');
  });

  it('is refused when the name would push a reply to a reply over the limit', async () => {
    const { id } = await tutorial();
    const [asha, meena] = [await person('Asha'), await person('Meena')];
    const top = await comments.add(asha, id, 'Great video');
    const reply = await comments.add(asha, id, 'Agree', [], top.id);
    const deeper = await comments.add(meena, id, 'Same here', [], reply.id);
    const error = await refusal(() => comments.add(asha, id, 'a'.repeat(TUTORIAL_COMMENT_MAX), [], deeper.id));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(error.message).toBe(`Keep comments under ${TUTORIAL_COMMENT_MAX} characters`);
    expect(await TutorialCommentModel.countDocuments({ tutorial_id: id })).toBe(3);
  });

  it('cannot answer a comment that is unknown, from another video, gone, removed or has no parent to sit under', async () => {
    const { id, doc } = await tutorial();
    const other = await tutorial({ title: 'Another video' });
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const elsewhere = await comments.add(asha, other.id, 'Over there');
    const gone = await comments.add(asha, id, 'Soon gone');
    await comments.deleteMine(asha, gone.id);
    const kept = await comments.add(asha, id, 'Has an answer');
    await comments.add(ravi, id, 'Answer', [], kept.id);
    await comments.deleteMine(asha, kept.id);
    const orphan = await TutorialCommentModel.create({ tutorial_id: doc._id, user_id: asha, text: 'No parent', depth: 2 });

    for (const parent of [newId(), elsewhere.id, gone.id, kept.id, String(orphan._id)]) {
      expect(await code(() => comments.add(ravi, id, 'Reply', [], parent))).toBe('NOT_FOUND');
    }
    expect(await code(() => comments.add(ravi, id, 'Reply', [], 'nope'))).toBe('BAD_USER_INPUT');
    expect(await TutorialCommentModel.countDocuments({ tutorial_id: id, text: 'Reply' })).toBe(0);
  });

  it('is refused, with nothing counted, when the parent was taken down while the reply was being written', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentModel, 'updateOne').mockResolvedValueOnce({ matchedCount: 0 } as never);
    expect(await code(() => comments.add(asha, id, 'Too late', [], top.id))).toBe('NOT_FOUND');
    expect(await TutorialCommentModel.countDocuments({ text: 'Too late' })).toBe(0);
    expect((await counters(id)).comment_count).toBe(1);
  });

  it('gives the parent its reply back, and counts nothing, when the database refuses the write', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Great video');
    jest.spyOn(TutorialCommentModel, 'create').mockRejectedValueOnce(new Error('no disk'));
    await expect(comments.add(asha, id, 'Lost reply', [], top.id)).rejects.toThrow('no disk');
    expect((await stored(top.id)).reply_count).toBe(0);
    jest.spyOn(TutorialCommentModel, 'create').mockRejectedValueOnce(new Error('no disk'));
    await expect(comments.add(asha, id, 'Lost comment')).rejects.toThrow('no disk');
    expect((await counters(id)).comment_count).toBe(1);
  });
});

describe('what a comment may say', () => {
  it('is trimmed, 1 to 1000 characters and plain text', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    expect((await comments.add(asha, id, '  Clear, thanks  ')).text).toBe('Clear, thanks');
    expect((await comments.add(asha, id, 'a'.repeat(TUTORIAL_COMMENT_MAX))).text).toHaveLength(TUTORIAL_COMMENT_MAX);
    for (const text of ['', '   ', 'a'.repeat(TUTORIAL_COMMENT_MAX + 1), '<b>bold</b>']) {
      const error = await refusal(() => comments.add(asha, id, text));
      expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', errors: [error.message] });
    }
    expect(await TutorialCommentModel.countDocuments({ tutorial_id: id })).toBe(2);
  });

  it('is refused for an unknown person or video, a draft, and while Support has switched comments off', async () => {
    const { id } = await tutorial();
    const draft = await tutorial({ status: 'DRAFT' });
    const asha = await person('Asha');
    expect(await code(() => comments.add(asha, 'nope', 'Hi'))).toBe('BAD_USER_INPUT');
    expect(await code(() => comments.add('nope', id, 'Hi'))).toBe('BAD_USER_INPUT');
    expect(await code(() => comments.add(asha, draft.id, 'Hi'))).toBe('NOT_FOUND');
    await changeSettings({ allow_comments: false });
    expect(await code(() => comments.add(asha, id, 'Hi'))).toBe('FORBIDDEN');
    expect(await TutorialCommentModel.countDocuments({})).toBe(0);
  });
});

describe('who may read and write', () => {
  const crm = ['CRM_MANAGER'];

  it('keeps a staff-only video’s thread to the staff of its portal', async () => {
    const { id } = await tutorial({ audience: 'STAFF', portal: 'crm' });
    const staff = await person('Asha');
    const top = await comments.add(staff, id, 'Clear', crm);
    expect(await comments.add(staff, id, 'Thanks', crm, top.id)).toMatchObject({ depth: 1 });
    expect(textsOf(await comments.list(staff, id, {}, crm))).toEqual(['Clear']);

    for (const roles of [[], ['USER'], ['FINANCE_MANAGER']]) {
      expect(await code(() => comments.list(staff, id, {}, roles))).toBe('NOT_FOUND');
      expect(await code(() => comments.add(staff, id, 'Hi', roles))).toBe('NOT_FOUND');
      expect(await code(() => comments.edit(staff, top.id, 'Edited', roles))).toBe('NOT_FOUND');
      expect(await code(() => comments.toggleLike(staff, top.id, roles))).toBe('NOT_FOUND');
      expect(await code(() => comments.recordShare(staff, top.id, roles))).toBe('NOT_FOUND');
    }
    expect((await stored(top.id)).text).toBe('Clear');
  });

  it('is open to every viewer of a member video, signed in or not, but no visitor owns or likes anything', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Great video');
    await comments.toggleLike(asha, top.id);
    const visitor = await comments.list('', id);
    expect(visitor.rows[0]).toMatchObject({ id: top.id, mine: false, is_mine: false, liked_by_me: false, like_count: 1 });
  });
});

describe('a page of comments', () => {
  it('comes most liked first, newest first (the default) or oldest first, and pages', async () => {
    const { id } = await tutorial();
    const [asha, ravi, meena] = [await person('Asha'), await person('Ravi'), await person('Meena')];
    const first = await comments.add(asha, id, 'first');
    const second = await comments.add(ravi, id, 'second');
    await comments.add(meena, id, 'third');
    await comments.toggleLike(asha, second.id);
    await comments.toggleLike(ravi, second.id);
    await comments.toggleLike(asha, first.id);

    expect(textsOf(await comments.list(asha, id, { sort: 'TOP' }))).toEqual(['second', 'first', 'third']);
    expect(textsOf(await comments.list(asha, id))).toEqual(['third', 'second', 'first']);
    expect(textsOf(await comments.list(asha, id, { sort: 'NEWEST' }))).toEqual(['third', 'second', 'first']);
    expect(textsOf(await comments.list(asha, id, { sort: 'OLDEST' }))).toEqual(['first', 'second', 'third']);

    const page1 = await comments.list(asha, id, { sort: 'OLDEST', page: 1, page_size: 2 });
    expect(textsOf(page1)).toEqual(['first', 'second']);
    expect(page1).toMatchObject({ total: 3, page: 1, page_size: 2, has_more: true });
    const page2 = await comments.list(asha, id, { sort: 'OLDEST', page: 2, page_size: 2 });
    expect(textsOf(page2)).toEqual(['third']);
    expect(page2).toMatchObject({ has_more: false });
    expect(idsOf(await comments.list(asha, id, { page: 0, page_size: 500 }))).toHaveLength(3);
  });

  it('marks what the viewer wrote and liked, and counts likes', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const mine = await comments.add(asha, id, 'mine');
    await comments.add(ravi, id, 'theirs');
    await comments.toggleLike(asha, mine.id);
    const rows = (await comments.list(asha, id, { sort: 'OLDEST' })).rows;
    expect(rows.map((row) => [row.text, row.mine, row.liked_by_me, row.like_count])).toEqual([
      ['mine', true, true, 1],
      ['theirs', false, false, 0],
    ]);
  });

  it('answers an empty page for a video nobody commented on, signed in or not', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    expect(await comments.list(asha, id)).toMatchObject({ rows: [], total: 0, has_more: false });
    expect(await comments.list('', id)).toMatchObject({ rows: [], total: 0 });
  });

  it('lists the replies of a removed comment that kept them, and refuses a parent that is unknown, elsewhere or gone', async () => {
    const { id } = await tutorial();
    const other = await tutorial({ title: 'Another video' });
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const kept = await comments.add(asha, id, 'Has an answer');
    await comments.add(ravi, id, 'Answer', [], kept.id);
    await comments.deleteMine(asha, kept.id);
    const gone = await comments.add(asha, id, 'Soon gone');
    await comments.deleteMine(asha, gone.id);
    const elsewhere = await comments.add(asha, other.id, 'Over there');

    expect(textsOf(await comments.list(ravi, id, { parent_id: kept.id }))).toEqual(['Answer']);
    for (const parent of [newId(), gone.id, elsewhere.id]) {
      expect(await code(() => comments.list(ravi, id, { parent_id: parent }))).toBe('NOT_FOUND');
    }
    expect(await code(() => comments.list(ravi, id, { parent_id: 'nope' }))).toBe('BAD_USER_INPUT');
  });

  it('shows a comment written before replies existed as a top-level one with nothing counted, and lets people answer and like it', async () => {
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

    expect((await comments.list(ravi, id)).rows[0]).toMatchObject({
      id: oldId,
      text: 'Old comment',
      depth: 0,
      parent_id: null,
      reply_count: 0,
      like_count: 0,
      share_count: 0,
      edited: false,
      removed: false,
    });
    expect(await comments.toggleLike(ravi, oldId)).toMatchObject({ liked: true, like_count: 1 });
    expect(await comments.add(ravi, id, 'Answer', [], oldId)).toMatchObject({ depth: 1, parent_id: oldId });
    expect((await comments.list(ravi, id)).rows[0]).toMatchObject({ reply_count: 1, like_count: 1 });
  });
});

describe('editing', () => {
  it('rewrites the author’s own comment, flagging it as edited', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Typo hree');
    const edited = await comments.edit(asha, top.id, '  Typo here  ');
    expect(edited).toMatchObject({ id: top.id, text: 'Typo here', edited: true, mine: true });
    expect((await comments.list(asha, id)).rows[0]).toMatchObject({ text: 'Typo here', edited: true });
    expect((await counters(id)).comment_count).toBe(1);
  });

  it('is not flagged as edited when the text did not change', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Fine as it is');
    const same = await comments.edit(asha, top.id, ' Fine as it is ');
    expect(same).toMatchObject({ text: 'Fine as it is', edited: false });
    expect((await stored(top.id)).edited_at).toBeNull();
  });

  it('is the author’s alone, and only for a comment on show', async () => {
    const { id } = await tutorial();
    const [asha, ravi] = [await person('Asha'), await person('Ravi')];
    const top = await comments.add(asha, id, 'Original');
    expect(await code(() => comments.edit(ravi, top.id, 'Hijacked'))).toBe('FORBIDDEN');
    expect((await stored(top.id)).text).toBe('Original');

    const kept = await comments.add(asha, id, 'Has an answer');
    await comments.add(ravi, id, 'Answer', [], kept.id);
    await comments.deleteMine(asha, kept.id);
    const gone = await comments.add(asha, id, 'Soon gone');
    await comments.deleteMine(asha, gone.id);
    for (const target of [kept.id, gone.id, newId()]) {
      expect(await code(() => comments.edit(asha, target, 'Back again'))).toBe('NOT_FOUND');
    }
    expect(await code(() => comments.edit(asha, 'nope', 'Hi'))).toBe('BAD_USER_INPUT');
  });

  it('keeps the same rules for the new text, and honours the comments switch', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Original');
    for (const text of ['', 'a'.repeat(TUTORIAL_COMMENT_MAX + 1), '<i>x</i>']) {
      expect((await refusal(() => comments.edit(asha, top.id, text))).extensions.code).toBe('BAD_USER_INPUT');
    }
    await changeSettings({ allow_comments: false });
    expect(await code(() => comments.edit(asha, top.id, 'Changed'))).toBe('FORBIDDEN');
    expect((await stored(top.id)).text).toBe('Original');
  });

  it('is refused when the comment was taken down while the edit was being saved', async () => {
    const { id } = await tutorial();
    const asha = await person('Asha');
    const top = await comments.add(asha, id, 'Original');
    jest.spyOn(TutorialCommentModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    expect(await code(() => comments.edit(asha, top.id, 'Too late'))).toBe('NOT_FOUND');
  });
});
