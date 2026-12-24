import { differenceInDays, differenceInHours, differenceInMinutes } from 'date-fns';
import { MAX_COMMENT_DEPTH, TOP_LEVEL, type LearningCommentItem, type LoadBranchPage } from './types';

/** The link a shared comment opens: the video's watch page, scrolled to the comment. */
export const commentShareLink = (origin: string, tutorialId: string, commentId: string) =>
  `${origin}/watch/${encodeURIComponent(tutorialId)}?c=${encodeURIComponent(commentId)}`;

/**
 * What a reply box starts with: nothing for a reply to a top-level comment or
 * to a reply, and "@name " for a reply to a reply — the server files it as a
 * sibling at the same depth, so the name is what says who it answers.
 */
export const replyDraft = (comment: Pick<LearningCommentItem, 'depth' | 'author_name'>) =>
  comment.depth >= MAX_COMMENT_DEPTH ? `@${comment.author_name} ` : '';

/** The first letter of a name, for an avatar with no photo. */
export const initialOf = (name: string) => name.trim().charAt(0).toUpperCase();

export interface CommentAge {
  key: 'timeNow' | 'timeMinutes' | 'timeHours' | 'timeDays';
  count: number;
}

/** How long ago, as a translation key and a count: just now, minutes, hours, then days. */
export function commentAge(now: Date, then: Date): CommentAge {
  const minutes = differenceInMinutes(now, then);
  if (minutes < 1) return { key: 'timeNow', count: 0 };
  if (minutes < 60) return { key: 'timeMinutes', count: minutes };
  const hours = differenceInHours(now, then);
  if (hours < 24) return { key: 'timeHours', count: hours };
  return { key: 'timeDays', count: differenceInDays(now, then) };
}

/** The same comment with its like flipped and counted at once, before the server answers. */
export const withLikeFlipped = (comment: LearningCommentItem): LearningCommentItem => ({
  ...comment,
  liked_by_me: !comment.liked_by_me,
  like_count: Math.max(0, comment.like_count + (comment.liked_by_me ? -1 : 1)),
});

/** A removed comment as the thread shows it: no text, no edit mark. */
export const asRemoved = (comment: LearningCommentItem): LearningCommentItem => ({ ...comment, removed: true, text: '', edited: false });

/** Most pages the search for a linked comment reads, per branch. */
const PAGES_PER_BRANCH = { top: 5, replies: 3 } as const;
/** Most requests the search for a linked comment may send in all. */
const SEARCH_BUDGET = 25;

/**
 * Finds the branches a linked comment sits under, breadth first: the top level
 * first, then the replies of each comment that has any. Resolves to the keys
 * to open (the top level's `''` first, then each parent), or null when the
 * comment is not within the budget — or does not exist.
 */
export async function locateComment(targetId: string, load: LoadBranchPage): Promise<string[] | null> {
  let calls = 0;
  const queue: { key: string; path: string[] }[] = [{ key: TOP_LEVEL, path: [TOP_LEVEL] }];
  let next = queue.shift();
  while (next) {
    const { key, path } = next;
    const maxPages = key === TOP_LEVEL ? PAGES_PER_BRANCH.top : PAGES_PER_BRANCH.replies;
    for (let page = 1; page <= maxPages && calls < SEARCH_BUDGET; page += 1) {
      calls += 1;
      const found = await load(key, page);
      if (found.rows.some((row) => row.id === targetId)) return path;
      for (const row of found.rows) {
        if (row.reply_count > 0) queue.push({ key: row.id, path: [...path, row.id] });
      }
      if (!found.has_more) break;
    }
    next = queue.shift();
  }
  return null;
}
