/**
 * A comment as GraphQL returns it: what a live one shows, what a removed one
 * keeps back, and how a row written before replies existed reads.
 */
import { Types } from 'mongoose';
import type { UserDisplay } from '@modules/access/user/user.display';
import { toCommentPub } from '../../tutorialComment.mapper';
import { TutorialCommentModel } from '../../tutorialEngagement.model';

const author = new Types.ObjectId();
const viewer = new Types.ObjectId();
const tutorial = new Types.ObjectId();
const parent = new Types.ObjectId();
const CREATED = new Date('2026-12-20T10:00:00.000Z');
const UPDATED = new Date('2026-12-21T11:30:00.000Z');

const comment = (over: Record<string, unknown> = {}) =>
  new TutorialCommentModel({
    tutorial_id: tutorial,
    user_id: author,
    text: 'Very clear',
    created_at: CREATED,
    updated_at: UPDATED,
    ...over,
  });

const named = new Map<string, UserDisplay>([[String(author), { name: 'Asha Rao', photo: 'https://cdn.example/asha.jpg' }]]);
const NO_LIKES: ReadonlySet<string> = new Set();

describe('a live comment', () => {
  it('shows its text, author, counts and times', () => {
    const doc = comment({ like_count: 3, share_count: 2, reply_count: 4 });
    expect(toCommentPub(doc, String(viewer), NO_LIKES, named)).toEqual({
      id: String(doc._id),
      tutorial_id: String(tutorial),
      author_id: String(author),
      text: 'Very clear',
      is_mine: false,
      mine: false,
      parent_id: null,
      depth: 0,
      reply_count: 4,
      like_count: 3,
      share_count: 2,
      liked_by_me: false,
      edited: false,
      removed: false,
      author_name: 'Asha Rao',
      author_avatar: 'https://cdn.example/asha.jpg',
      created_at: '2026-12-20T10:00:00.000Z',
      updated_at: '2026-12-21T11:30:00.000Z',
    });
  });

  it('is the viewer’s own when they wrote it, and liked when they did', () => {
    const doc = comment();
    const row = toCommentPub(doc, String(author), new Set([String(doc._id)]), named);
    expect(row).toMatchObject({ mine: true, is_mine: true, liked_by_me: true });
  });

  it('is nobody’s own for a visitor who is not signed in', () => {
    expect(toCommentPub(comment(), '', NO_LIKES, named)).toMatchObject({ mine: false, is_mine: false, liked_by_me: false });
  });

  it('says it was edited once an edit time is stored, and names the comment it answers', () => {
    const row = toCommentPub(comment({ edited_at: UPDATED, parent_id: parent, depth: 1 }), String(viewer), NO_LIKES, named);
    expect(row).toMatchObject({ edited: true, parent_id: String(parent), depth: 1 });
  });

  it('has no avatar and no name for an author who has neither', () => {
    const blank = new Map<string, UserDisplay>([[String(author), { name: '', photo: '' }]]);
    expect(toCommentPub(comment(), String(viewer), NO_LIKES, blank)).toMatchObject({ author_name: '', author_avatar: null });
    expect(toCommentPub(comment(), String(viewer), NO_LIKES, new Map())).toMatchObject({ author_name: '', author_avatar: null });
  });
});

describe('a row written before replies existed', () => {
  it('reads as a top-level comment with no replies, likes or shares', () => {
    const old = {
      ...comment().toObject(),
      parent_id: undefined,
      depth: undefined,
      reply_count: undefined,
      like_count: undefined,
      share_count: undefined,
      edited_at: undefined,
      removed_at: undefined,
    };
    expect(toCommentPub(old as never, String(viewer), NO_LIKES, named)).toMatchObject({
      depth: 0,
      parent_id: null,
      reply_count: 0,
      like_count: 0,
      share_count: 0,
      edited: false,
      removed: false,
    });
  });

  it('never shows a negative count', () => {
    const lean = { ...comment().toObject(), reply_count: -2, like_count: -1, share_count: -5, depth: -1 };
    expect(toCommentPub(lean as never, String(viewer), NO_LIKES, named)).toMatchObject({ reply_count: 0, like_count: 0, share_count: 0, depth: 0 });
  });
});

describe('a removed comment', () => {
  const removed = () => comment({ removed_at: UPDATED, edited_at: UPDATED, like_count: 5, share_count: 1, reply_count: 2, depth: 1, parent_id: parent });

  it('keeps back its text, author and likes, and keeps its place and its replies', () => {
    const doc = removed();
    const row = toCommentPub(doc, String(author), new Set([String(doc._id)]), named);
    expect(row).toMatchObject({
      removed: true,
      text: '',
      author_id: '',
      author_name: '',
      author_avatar: null,
      like_count: 0,
      share_count: 0,
      liked_by_me: false,
      edited: false,
      mine: false,
      is_mine: false,
      reply_count: 2,
      depth: 1,
      parent_id: String(parent),
    });
  });
});
