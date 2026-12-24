import { displayFrom, type UserDisplay } from '@modules/access/user/user.display';
import type { ITutorialComment } from './tutorialEngagement.model';

const count = (value: number | null | undefined) => Math.max(0, value ?? 0);

/**
 * A comment as GraphQL returns it. A removed one (by its author or a moderator,
 * and kept only because it has replies) says nothing about itself: no text, no
 * author, no likes — the replies under it keep their place. A row written
 * before replies existed has none of the new fields and reads as a top-level
 * comment with no likes.
 */
export function toCommentPub(
  doc: ITutorialComment,
  viewerId: string,
  likedIds: ReadonlySet<string>,
  displays: Map<string, UserDisplay>
) {
  const id = String(doc._id);
  const removed = Boolean(doc.removed_at);
  const author = displayFrom(displays, doc.user_id);
  const mine = !removed && viewerId !== '' && String(doc.user_id) === viewerId;
  return {
    id,
    tutorial_id: String(doc.tutorial_id),
    author_id: removed ? '' : String(doc.user_id),
    text: removed ? '' : doc.text,
    is_mine: mine,
    mine,
    parent_id: doc.parent_id ? String(doc.parent_id) : null,
    depth: count(doc.depth),
    reply_count: count(doc.reply_count),
    like_count: removed ? 0 : count(doc.like_count),
    share_count: removed ? 0 : count(doc.share_count),
    liked_by_me: !removed && likedIds.has(id),
    edited: !removed && Boolean(doc.edited_at),
    removed,
    author_name: removed ? '' : author.name,
    author_avatar: removed || !author.photo ? null : author.photo,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

export type TutorialCommentPub = ReturnType<typeof toCommentPub>;
