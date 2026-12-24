/** How the thread under a video is ordered; the server's `TutorialCommentSort`. */
export type LearningCommentSort = 'TOP' | 'NEWEST' | 'OLDEST';

/** The branch key of the top-level comments; every other branch is keyed by its parent comment's id. */
export const TOP_LEVEL = '';

/** Top-level comments per request. */
export const COMMENT_PAGE_SIZE = 20;

/** Replies per request, under one comment. */
export const REPLY_PAGE_SIZE = 10;

/** The deepest a reply sits: 0 top level, 1 reply, 2 reply to a reply. */
export const MAX_COMMENT_DEPTH = 2;

/**
 * One comment as `tutorialComments` and the comment mutations return it.
 * Typed here until @duncit/gql-types is regenerated from the server that adds the fields.
 */
export interface LearningCommentItem {
  id: string;
  tutorial_id: string;
  parent_id: string | null;
  depth: number;
  /** "" once removed. */
  text: string;
  reply_count: number;
  like_count: number;
  share_count: number;
  liked_by_me: boolean;
  mine: boolean;
  edited: boolean;
  removed: boolean;
  author_name: string;
  author_avatar: string | null;
  created_at: string;
  updated_at: string;
}

export interface LearningCommentPage {
  rows: LearningCommentItem[];
  total: number;
  page: number;
  page_size: number;
  has_more: boolean;
}

export interface LearningCommentsData {
  tutorialComments: LearningCommentPage;
}

export interface AddLearningCommentData {
  addTutorialComment: LearningCommentItem;
}

export interface EditLearningCommentData {
  editTutorialComment: LearningCommentItem;
}

export interface ToggleCommentLikeData {
  toggleTutorialCommentLike: { comment_id: string; liked: boolean; like_count: number };
}

export interface RecordCommentShareData {
  recordTutorialCommentShare: { tutorial_id: string; count: number };
}

/** The loader the thread and the "find this comment" search both use: one page of one branch. */
export type LoadBranchPage = (parentKey: string, page: number) => Promise<LearningCommentPage>;
