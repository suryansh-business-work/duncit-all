import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import { TutorialModel, type ITutorial, type TutorialLanguage } from './tutorial.model';
import {
  TutorialCommentModel,
  TutorialLikeModel,
  TutorialRatingModel,
  TutorialSaveModel,
  TutorialViewModel,
  type ITutorialComment,
} from './tutorialEngagement.model';
import { countDown, countOf, countUp, requirePublished } from './tutorial.access';
import { clampPaging, isDuplicateKey, toObjectId, toTutorialPub, type ViewerFlags } from './tutorial.mappers';
import { tutorialSettingsService } from './tutorialSettings.service';
import { TUTORIAL_COMMENT_MAX } from './tutorial.validator';
import { PUBLIC_AUDIENCE } from './tutorial.audience';

const FEED_PAGE_SIZE = 10;
const FEED_MAX_PAGE_SIZE = 30;
const COMMENT_PAGE_SIZE = 20;
const COMMENT_MAX_PAGE_SIZE = 50;
const APP_VIDEOS_PAGE_SIZE = 20;
const APP_VIDEOS_MAX_PAGE_SIZE = 50;

export interface TutorialFeedArgs {
  search?: string | null;
  topic?: string | null;
  language?: TutorialLanguage | null;
  /** Only the learnings listed under this duncit.com/apps id. */
  app?: string | null;
  /** Only what this member saved. */
  saved?: boolean | null;
  /** Only what this member has not watched yet. */
  unwatched?: boolean | null;
  /** A tutorial a shared link names: it comes first, whichever page it is on. */
  focus?: string | null;
  page?: number | null;
  page_size?: number | null;
}

interface EngagementRow {
  tutorial_id: Types.ObjectId;
}

const idSet = (rows: readonly EngagementRow[]) => new Set(rows.map((row) => String(row.tutorial_id)));

/** Everything this member did with the tutorials of one page — one `$in` read per kind. */
export async function viewerFlags(userId: Types.ObjectId, ids: Types.ObjectId[]): Promise<ViewerFlags> {
  const filter = { user_id: userId, tutorial_id: { $in: ids } };
  const [likes, views, saves, ratings] = await Promise.all([
    TutorialLikeModel.find(filter).select('tutorial_id').lean<EngagementRow[]>(),
    TutorialViewModel.find(filter).select('tutorial_id').lean<EngagementRow[]>(),
    TutorialSaveModel.find(filter).select('tutorial_id').lean<EngagementRow[]>(),
    TutorialRatingModel.find(filter).select('tutorial_id helpful').lean<(EngagementRow & { helpful: boolean })[]>(),
  ]);
  return {
    liked: idSet(likes),
    watched: idSet(views),
    saved: idSet(saves),
    ratings: new Map(ratings.map((row) => [String(row.tutorial_id), row.helpful])),
  };
}

/** The `_id` condition behind "Saved" and "Not watched yet", or null when neither is on. */
async function idCondition(viewer: Types.ObjectId, args: TutorialFeedArgs): Promise<Record<string, unknown> | null> {
  const condition: Record<string, unknown> = {};
  if (args.saved) condition.$in = await TutorialSaveModel.distinct('tutorial_id', { user_id: viewer });
  if (args.unwatched) condition.$nin = await TutorialViewModel.distinct('tutorial_id', { user_id: viewer });
  return Object.keys(condition).length > 0 ? condition : null;
}

/** The page with the shared link's tutorial first; unknown or unpublished, the page as it is. */
async function withFocus(docs: ITutorial[], focus: string | null | undefined): Promise<ITutorial[]> {
  if (!focus || !Types.ObjectId.isValid(focus)) return docs;
  const listed = docs.find((doc) => String(doc._id) === focus);
  const focused = listed ?? (await TutorialModel.findOne({ _id: focus, status: 'PUBLISHED', ...PUBLIC_AUDIENCE }));
  if (!focused) return docs;
  return [focused, ...docs.filter((doc) => String(doc._id) !== focus)];
}

const toCommentPub = (doc: ITutorialComment, viewerId: string) => ({
  id: String(doc._id),
  tutorial_id: String(doc.tutorial_id),
  author_id: String(doc.user_id),
  text: doc.text,
  is_mine: String(doc.user_id) === viewerId,
  created_at: doc.created_at.toISOString(),
});

/** Member side: the feed, likes, comments and "watched". */
export const tutorialEngagementService = {
  async feed(viewerId: string, args: TutorialFeedArgs) {
    const { page, pageSize, skip } = clampPaging(args.page, args.page_size, FEED_PAGE_SIZE, FEED_MAX_PAGE_SIZE);
    const viewer = toObjectId(viewerId, 'user');
    // Members never see a staff-only video: those play in the Learning console alone.
    const filter: Record<string, unknown> = { status: 'PUBLISHED', ...PUBLIC_AUDIENCE };
    const ids = await idCondition(viewer, args);
    if (ids) filter._id = ids;
    if (args.topic?.trim()) filter.topic = args.topic.trim();
    if (args.app?.trim()) filter.apps = args.app.trim();
    const conditions: Record<string, unknown>[] = [];
    // Spoken in it, or with a version that is.
    if (args.language) conditions.push({ $or: [{ language: args.language }, { 'audio_versions.language': args.language }] });
    const search = args.search?.trim();
    if (search) {
      const regex = escapedSearchRegex(search);
      conditions.push({ $or: [{ title: regex }, { description: regex }] });
    }
    if (conditions.length > 0) filter.$and = conditions;
    const [docs, total] = await Promise.all([
      TutorialModel.find(filter).sort({ sort_order: 1, created_at: -1, _id: 1 }).skip(skip).limit(pageSize),
      TutorialModel.countDocuments(filter),
    ]);
    // A focused tutorial leads page 1 only; the clients drop the copy a later page repeats.
    const listed = page === 1 ? await withFocus(docs, args.focus) : docs;
    const flags = await viewerFlags(viewer, listed.map((doc) => doc._id as Types.ObjectId));
    return {
      rows: listed.map((doc) => toTutorialPub(doc, flags)),
      total,
      page,
      page_size: pageSize,
      has_more: skip + docs.length < total,
    };
  },

  /**
   * One app's published learnings for duncit.com/apps/<id>, in curated order,
   * with how often they were watched. Nobody needs to be signed in: a visitor's
   * flags are all off, a signed-in member's are their own.
   */
  async appVideos(viewerId: string | null, appId: string, pageArg?: number | null, pageSizeArg?: number | null) {
    const { pageSize, skip } = clampPaging(pageArg, pageSizeArg, APP_VIDEOS_PAGE_SIZE, APP_VIDEOS_MAX_PAGE_SIZE);
    const filter = { status: 'PUBLISHED', apps: appId, ...PUBLIC_AUDIENCE };
    const [docs, total, [views]] = await Promise.all([
      TutorialModel.find(filter).sort({ sort_order: 1, created_at: -1, _id: 1 }).skip(skip).limit(pageSize),
      TutorialModel.countDocuments(filter),
      TutorialModel.aggregate<{ views: number }>([{ $match: filter }, { $group: { _id: null, views: { $sum: '$view_count' } } }]),
    ]);
    const flags = viewerId ? await viewerFlags(toObjectId(viewerId, 'user'), docs.map((doc) => doc._id as Types.ObjectId)) : undefined;
    return { rows: docs.map((doc) => toTutorialPub(doc, flags)), total, total_views: views?.views ?? 0 };
  },

  /**
   * Unlike if a like row exists, otherwise like. The counter moves only by the
   * row this call actually removed or inserted, so a double tap or a retry can
   * never drift it.
   */
  async toggleLike(viewerId: string, tutorialId: string, roles: readonly string[] = []) {
    const _id = await requirePublished(tutorialId, roles);
    const user_id = toObjectId(viewerId, 'user');
    const removed = await TutorialLikeModel.deleteOne({ tutorial_id: _id, user_id });
    if (removed.deletedCount > 0) {
      await countDown(_id, 'like_count');
      return { tutorial_id: String(_id), liked: false, like_count: await countOf(_id, 'like_count') };
    }
    try {
      await TutorialLikeModel.create({ tutorial_id: _id, user_id });
      await countUp(_id, 'like_count');
    } catch (error) {
      // A parallel tap inserted the same like first: it is liked, and that tap counted it.
      if (!isDuplicateKey(error)) throw error;
    }
    return { tutorial_id: String(_id), liked: true, like_count: await countOf(_id, 'like_count') };
  },

  /**
   * Idempotent: the first call per member inserts the view and counts it; later
   * calls count nothing. `manual` is the menu's "Mark as watched": it counts, but
   * as a view that was not played through — until the member does play it.
   */
  async markWatched(viewerId: string, tutorialId: string, manual = false, roles: readonly string[] = []) {
    const _id = await requirePublished(tutorialId, roles);
    const user_id = toObjectId(viewerId, 'user');
    try {
      const result = await TutorialViewModel.updateOne(
        { tutorial_id: _id, user_id },
        manual
          ? { $setOnInsert: { watched_at: new Date(), completed: false } }
          : { $setOnInsert: { watched_at: new Date() }, $set: { completed: true } },
        { upsert: true }
      );
      if (result.upsertedCount > 0) await countUp(_id, 'view_count');
    } catch (error) {
      // Two upserts raced on the unique pair: the other one inserted and counted it.
      if (!isDuplicateKey(error)) throw error;
    }
    return { tutorial_id: String(_id), watched: true, view_count: await countOf(_id, 'view_count') };
  },

  async comments(
    viewerId: string,
    tutorialId: string,
    pageArg?: number | null,
    pageSizeArg?: number | null,
    roles: readonly string[] = []
  ) {
    const _id = await requirePublished(tutorialId, roles);
    const { page, pageSize, skip } = clampPaging(pageArg, pageSizeArg, COMMENT_PAGE_SIZE, COMMENT_MAX_PAGE_SIZE);
    const filter = { tutorial_id: _id, deleted_at: null };
    const [docs, total] = await Promise.all([
      TutorialCommentModel.find(filter).sort({ created_at: -1, _id: -1 }).skip(skip).limit(pageSize),
      TutorialCommentModel.countDocuments(filter),
    ]);
    return {
      rows: docs.map((doc) => toCommentPub(doc, viewerId)),
      total,
      page,
      page_size: pageSize,
      has_more: skip + docs.length < total,
    };
  },

  async addComment(viewerId: string, tutorialId: string, rawText: string, roles: readonly string[] = []) {
    const text = (rawText ?? '').trim();
    if (!text) throw new GraphQLError('Write a comment first', { extensions: { code: 'BAD_USER_INPUT' } });
    if (text.length > TUTORIAL_COMMENT_MAX) {
      throw new GraphQLError(`Keep comments under ${TUTORIAL_COMMENT_MAX} characters`, {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    await tutorialSettingsService.assertAllowed('allow_comments');
    const _id = await requirePublished(tutorialId, roles);
    const doc = await TutorialCommentModel.create({ tutorial_id: _id, user_id: toObjectId(viewerId, 'user'), text });
    await countUp(_id, 'comment_count');
    return toCommentPub(doc, viewerId);
  },

  /** Soft-deletes the member's own live comment; the count drops only when one was stamped. */
  async deleteMyComment(viewerId: string, commentId: string) {
    const _id = toObjectId(commentId, 'comment_id');
    const doc = await TutorialCommentModel.findOneAndUpdate(
      { _id, user_id: toObjectId(viewerId, 'user'), deleted_at: null },
      { $set: { deleted_at: new Date() } },
      { new: true }
    );
    if (!doc) return false;
    await countDown(doc.tutorial_id, 'comment_count');
    return true;
  },
};
