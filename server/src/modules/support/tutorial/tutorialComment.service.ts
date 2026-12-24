import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { appFormat } from '@utils/app-time';
import { userDisplayMap, userDisplayOf } from '@modules/access/user/user.display';
import { TUTORIAL_COMMENT_MAX_DEPTH, TutorialCommentModel, type ITutorialComment } from './tutorialEngagement.model';
import { TutorialCommentLikeModel, TutorialCommentShareModel } from './tutorialCommentEngagement.model';
import { countDown, countUp, requirePublished } from './tutorial.access';
import { clampPaging, isDuplicateKey, notFound, toObjectId } from './tutorial.mappers';
import { tutorialSettingsService } from './tutorialSettings.service';
import {
  COMMENT_MAX_PAGE_SIZE,
  COMMENT_PAGE_SIZE,
  commentText,
  forbidden,
  removalReason,
  sortFor,
  withMention,
  type TutorialCommentSort,
} from './tutorialComment.rules';
import { toCommentPub } from './tutorialComment.mapper';

export interface TutorialCommentsArgs {
  /** Null or left out: the video's top-level comments; else the replies of that comment. */
  parent_id?: string | null;
  sort?: TutorialCommentSort | null;
  page?: number | null;
  page_size?: number | null;
}

/** Which of these comments the viewer liked — one `$in` read; nobody signed in likes nothing. */
async function likedBy(viewerId: string, docs: readonly ITutorialComment[]): Promise<Set<string>> {
  if (!viewerId || docs.length === 0) return new Set();
  const rows = await TutorialCommentLikeModel.find({
    user_id: toObjectId(viewerId, 'user'),
    comment_id: { $in: docs.map((doc) => doc._id) },
  })
    .select('comment_id')
    .lean<{ comment_id: Types.ObjectId }[]>();
  return new Set(rows.map((row) => String(row.comment_id)));
}

/** Comments as GraphQL returns them: one projected read for their authors, one for the viewer's likes. */
async function present(docs: readonly ITutorialComment[], viewerId: string) {
  const [displays, liked] = await Promise.all([
    userDisplayMap(docs.map((doc) => String(doc.user_id))),
    likedBy(viewerId, docs),
  ]);
  return docs.map((doc) => toCommentPub(doc, viewerId, liked, displays));
}

/** A comment still on show (not gone, not removed); NOT_FOUND otherwise. */
async function liveComment(commentId: string): Promise<ITutorialComment> {
  const doc = await TutorialCommentModel.findOne({ _id: toObjectId(commentId, 'comment_id'), deleted_at: null, removed_at: null });
  if (!doc) throw notFound('Comment');
  return doc;
}

/** Where a reply goes and what it says. */
interface Placement {
  /** The comment whose `reply_count` the reply joins. */
  container: Types.ObjectId;
  depth: number;
  text: string;
}

/**
 * Replies nest two levels deep. A reply to a deeper one is stored beside it,
 * under the same parent, and starts with the name of the person it answers.
 * Only a comment still on show can be answered; the parent it hangs on may
 * be a removed one that kept its replies.
 */
async function placeReply(tutorialId: Types.ObjectId, parentId: string, text: string): Promise<Placement> {
  const target = await TutorialCommentModel.findOne({
    _id: toObjectId(parentId, 'parent_id'),
    tutorial_id: tutorialId,
    deleted_at: null,
    removed_at: null,
  });
  if (!target) throw notFound('Comment');
  const { depth } = target;
  if (depth < TUTORIAL_COMMENT_MAX_DEPTH) return { container: target._id as Types.ObjectId, depth: depth + 1, text };
  if (!target.parent_id) throw notFound('Comment');
  const mentioned = withMention(text, (await userDisplayOf(String(target.user_id))).name);
  return { container: target.parent_id, depth: TUTORIAL_COMMENT_MAX_DEPTH, text: commentText(mentioned) };
}

/**
 * A comment that went off the page leaves its parent's reply count, and a
 * removed parent with nobody left under it goes too, up the thread.
 */
async function releaseParent(parentId: Types.ObjectId | null): Promise<void> {
  let next = parentId;
  while (next) {
    const parent = await TutorialCommentModel.findOneAndUpdate({ _id: next, reply_count: { $gt: 0 } }, { $inc: { reply_count: -1 } }, { new: true });
    if (!parent) return;
    const gone = parent.removed_at
      ? await TutorialCommentModel.findOneAndUpdate(
          { _id: parent._id, deleted_at: null, reply_count: { $not: { $gt: 0 } } },
          { $set: { deleted_at: new Date() } },
          { new: true }
        )
      : null;
    next = gone ? gone.parent_id : null;
  }
}

/**
 * Takes one live comment off the page: gone when nobody answered it, "removed"
 * (kept, text hidden) when somebody did. The video's comment count drops only
 * when this call really changed the row, so a retry or a parallel tap counts once.
 */
async function withdraw(_id: Types.ObjectId, by: Types.ObjectId, reason: string, only: Record<string, unknown> = {}): Promise<boolean> {
  const live = { _id, deleted_at: null, removed_at: null, ...only };
  const stamp = { removed_by: by, removed_reason: reason };
  const now = new Date();
  const gone = await TutorialCommentModel.findOneAndUpdate(
    { ...live, reply_count: { $not: { $gt: 0 } } },
    { $set: { ...stamp, deleted_at: now } },
    { new: true }
  );
  const doc = gone ?? (await TutorialCommentModel.findOneAndUpdate(live, { $set: { ...stamp, removed_at: now } }, { new: true }));
  if (!doc) return false;
  await countDown(doc.tutorial_id, 'comment_count');
  if (gone) await releaseParent(gone.parent_id);
  return true;
}

/** The comment's own counter as it stands, never below zero. */
async function counterOf(_id: Types.ObjectId, field: 'like_count' | 'share_count'): Promise<number> {
  const doc = await TutorialCommentModel.findById(_id).select(field).lean<Record<string, number>>();
  return Math.max(0, doc?.[field] ?? 0);
}

/** Member side: threaded comments, their likes and shares, and taking them down. */
export const tutorialCommentService = {
  /** One level of a video's comments: its top-level ones, or the replies of `parent_id`. */
  async list(viewerId: string, tutorialId: string, args: TutorialCommentsArgs = {}, roles: readonly string[] = []) {
    const _id = await requirePublished(tutorialId, roles);
    const { page, pageSize, skip } = clampPaging(args.page, args.page_size, COMMENT_PAGE_SIZE, COMMENT_MAX_PAGE_SIZE);
    let parent: Types.ObjectId | null = null;
    if (args.parent_id) {
      const found = await TutorialCommentModel.findOne({ _id: toObjectId(args.parent_id, 'parent_id'), tutorial_id: _id, deleted_at: null })
        .select('_id')
        .lean<{ _id: Types.ObjectId }>();
      if (!found) throw notFound('Comment');
      parent = found._id;
    }
    const filter = { tutorial_id: _id, parent_id: parent, deleted_at: null };
    const [docs, total] = await Promise.all([
      TutorialCommentModel.find(filter).sort(sortFor(args.sort)).skip(skip).limit(pageSize),
      TutorialCommentModel.countDocuments(filter),
    ]);
    return { rows: await present(docs, viewerId), total, page, page_size: pageSize, has_more: skip + docs.length < total };
  },

  /** A new comment, or a reply when `parentId` names the comment it answers. */
  async add(viewerId: string, tutorialId: string, rawText: string, roles: readonly string[] = [], parentId?: string | null) {
    const typed = commentText(rawText);
    await tutorialSettingsService.assertAllowed('allow_comments');
    const _id = await requirePublished(tutorialId, roles);
    const user_id = toObjectId(viewerId, 'user');
    const place = parentId ? await placeReply(_id, parentId, typed) : null;
    // Joining the parent first means it cannot be taken down between the check and the reply.
    if (place) {
      const joined = await TutorialCommentModel.updateOne({ _id: place.container, deleted_at: null }, { $inc: { reply_count: 1 } });
      if (joined.matchedCount === 0) throw notFound('Comment');
    }
    let doc: ITutorialComment;
    try {
      doc = await TutorialCommentModel.create({
        tutorial_id: _id,
        user_id,
        text: place ? place.text : typed,
        parent_id: place ? place.container : null,
        depth: place ? place.depth : 0,
      });
    } catch (error) {
      if (place) await TutorialCommentModel.updateOne({ _id: place.container, reply_count: { $gt: 0 } }, { $inc: { reply_count: -1 } });
      throw error;
    }
    await countUp(_id, 'comment_count');
    const [row] = await present([doc], viewerId);
    return row;
  },

  /** The author rewrites their own comment; the text is flagged as edited only when it really changed. */
  async edit(viewerId: string, commentId: string, rawText: string, roles: readonly string[] = []) {
    const text = commentText(rawText);
    await tutorialSettingsService.assertAllowed('allow_comments');
    const comment = await liveComment(commentId);
    await requirePublished(String(comment.tutorial_id), roles);
    if (String(comment.user_id) !== viewerId) throw forbidden('Only the author can edit a comment');
    const doc =
      comment.text === text
        ? comment
        : await TutorialCommentModel.findOneAndUpdate(
            { _id: comment._id, user_id: comment.user_id, deleted_at: null, removed_at: null },
            { $set: { text, edited_at: new Date() } },
            { new: true }
          );
    if (!doc) throw notFound('Comment');
    const [row] = await present([doc], viewerId);
    return row;
  },

  /** The author takes their own comment down: gone, or "removed" when it has replies. False when there was nothing of theirs to remove. */
  async deleteMine(viewerId: string, commentId: string) {
    const user_id = toObjectId(viewerId, 'user');
    return withdraw(toObjectId(commentId, 'comment_id'), user_id, '', { user_id });
  },

  /** A moderator takes anyone's comment down, with the reason kept on it. False when it was already down. */
  async moderate(actorId: string, commentId: string, rawReason?: string | null) {
    const reason = removalReason(rawReason);
    const removed = await withdraw(toObjectId(commentId, 'comment_id'), toObjectId(actorId, 'user'), reason);
    if (removed) logs.server.info('tutorialComment.service', 'moderate', { comment_id: commentId, actor_id: actorId, reason });
    return removed;
  },

  /** The video a comment belongs to, so a moderator's reach can be judged by it; NOT_FOUND for an unknown comment. */
  async tutorialIdOf(commentId: string): Promise<string> {
    const doc = await TutorialCommentModel.findById(toObjectId(commentId, 'comment_id')).select('tutorial_id').lean<{ tutorial_id: Types.ObjectId }>();
    if (!doc) throw notFound('Comment');
    return String(doc.tutorial_id);
  },

  /**
   * Unlike if a like row exists, otherwise like. The counter moves only by the
   * row this call really removed or inserted, like a video's like.
   */
  async toggleLike(viewerId: string, commentId: string, roles: readonly string[] = []) {
    await tutorialSettingsService.assertAllowed('allow_comments');
    const comment = await liveComment(commentId);
    await requirePublished(String(comment.tutorial_id), roles);
    const user_id = toObjectId(viewerId, 'user');
    const key = { comment_id: comment._id as Types.ObjectId, user_id };
    const result = (liked: boolean, like_count: number) => ({
      comment_id: String(comment._id),
      tutorial_id: String(comment.tutorial_id),
      liked,
      like_count,
    });
    const removed = await TutorialCommentLikeModel.deleteOne(key);
    if (removed.deletedCount > 0) {
      await TutorialCommentModel.updateOne({ _id: key.comment_id, like_count: { $gt: 0 } }, { $inc: { like_count: -1 } });
      return result(false, await counterOf(key.comment_id, 'like_count'));
    }
    try {
      await TutorialCommentLikeModel.create({ ...key, tutorial_id: comment.tutorial_id });
      await TutorialCommentModel.updateOne({ _id: key.comment_id }, { $inc: { like_count: 1 } });
    } catch (error) {
      // A parallel tap inserted the same like first: it is liked, and that tap counted it.
      if (!isDuplicateKey(error)) throw error;
    }
    return result(true, await counterOf(key.comment_id, 'like_count'));
  },

  /** The member handed a comment's link out. Counted once a day per member and comment. */
  async recordShare(viewerId: string, commentId: string, roles: readonly string[] = []) {
    await tutorialSettingsService.assertAllowed('allow_share');
    const comment = await liveComment(commentId);
    await requirePublished(String(comment.tutorial_id), roles);
    const _id = comment._id as Types.ObjectId;
    try {
      await TutorialCommentShareModel.create({
        comment_id: _id,
        tutorial_id: comment.tutorial_id,
        user_id: toObjectId(viewerId, 'user'),
        day: appFormat(new Date(), 'yyyy-MM-dd'),
      });
      await TutorialCommentModel.updateOne({ _id }, { $inc: { share_count: 1 } });
    } catch (error) {
      // The same member shared it today already, or a parallel call did: counted once.
      if (!isDuplicateKey(error)) throw error;
    }
    return { tutorial_id: String(comment.tutorial_id), count: await counterOf(_id, 'share_count') };
  },
};
