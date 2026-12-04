import { useCallback, useEffect, useMemo } from 'react';
import { isStoryLive } from '@duncit/utils';

import { useStatusStore, type StatusFeed } from '@/stores/status.store';
import { useRefreshRegistration } from '@/components/PullToRefresh';

export type StatusPost = StatusFeed['stories'][number];
/** What a slide is built from: My Status asks for neither the club nor the author. */
type SlidePost = Omit<StatusPost, 'club_id' | 'author'>;

export interface StatusSlide {
  id: string;
  imageUrl?: string | null;
  mediaType: string;
  caption?: string | null;
  /** Absent on a sponsored slide, which is an ad rather than a posted story. */
  createdAt?: string;
  /** When the status auto-expires (drives the "X remaining" countdown). */
  expiresAt?: string | null;
  /** Has the viewer already opened this slide — greys the ring (Bug 2). */
  seenByMe: boolean;
  /**
   * May this viewer delete this slide? Server-owned (`Post.can_delete`):
   * the author, or an admin of the club it was posted to. Absent on rails
   * that do not ask for it, and on a sponsored slide.
   */
  canDelete?: boolean;
  /** Has the viewer liked this story, and the running like count (Bug 5). */
  likedByMe: boolean;
  likesCount: number;
  /** Duncit's own status only — where its "See more" leads (an in-app path or
   * an https URL). Absent on member, club and sponsored slides. */
  linkUrl?: string | null;
  /** Duncit's own status only — the campaign it belongs to, when one shows it. */
  campaignId?: string;
}

export interface StatusGroup {
  authorId: string;
  name: string;
  photo?: string | null;
  /** All of the author's active stories, oldest → newest, shown as add-on slides. */
  slides: StatusSlide[];
  /** Newest slide — drives the rail tile thumbnail. */
  cover: StatusSlide;
}

const oldestFirst = (a: { created_at: string }, b: { created_at: string }) =>
  new Date(a.created_at).getTime() - new Date(b.created_at).getTime();

const toSlide = (post: SlidePost): StatusSlide => ({
  id: post.id,
  imageUrl: post.image_url,
  mediaType: post.media_type ?? 'IMAGE',
  caption: post.caption,
  createdAt: post.created_at,
  expiresAt: post.expires_at,
  seenByMe: post.seen_by_me ?? false,
  likedByMe: post.liked_by_me ?? false,
  likesCount: post.likes_count ?? 0,
});

/** Build one group per author, keeping every story as a chronological slide. */
function groupByAuthor<P extends SlidePost>(
  posts: P[],
  meta?: (post: P) => { name: string; photo?: string | null },
): StatusGroup[] {
  const byAuthor = new Map<string, P[]>();
  posts.forEach((post) => {
    const list = byAuthor.get(post.author_id) ?? [];
    list.push(post);
    byAuthor.set(post.author_id, list);
  });
  return [...byAuthor.entries()].flatMap(([authorId, list]) => {
    const head = list[0];
    const slides = list.slice().sort(oldestFirst).map(toSlide);
    const cover = slides.at(-1);
    /* istanbul ignore next -- defensive: a map entry always has at least one post */
    if (!head || !cover) return [];
    const info = meta?.(head) ?? { name: 'User', photo: null };
    return [{ authorId, name: info.name, photo: info.photo, slides, cover }];
  });
}

/** Loads the status feed and returns others' stories (grouped) + my own group. */
export function useStatus() {
  const data = useStatusStore((s) => s.data);
  const isLoading = useStatusStore((s) => s.isLoading);
  const fetch = useStatusStore((s) => s.fetch);

  useEffect(() => {
    fetch();
  }, [fetch]);

  // A story past its 24h window never renders, even when the zustand cache was
  // filled before the boundary — the server filter is authoritative, this
  // keeps a long-open session honest (mirrors mWeb's isStoryLive guard).
  const live = useMemo(
    () => (data?.stories ?? []).filter((post) => isStoryLive(post.expires_at)),
    [data?.stories],
  );

  const statuses = useMemo(
    () =>
      // Club-attached stories belong to their club's ring, not the author's.
      groupByAuthor(
        live.filter((post) => !post.club_id),
        (post) => ({
          name: post.author?.full_name ?? 'User',
          photo: post.author?.profile_photo,
        }),
      ),
    [live],
  );

  /** Live stories attached to a club, keyed by club id — the club rings. */
  const clubStories = useMemo(() => live.filter((post) => !!post.club_id), [live]);

  const mine = useMemo(
    () =>
      groupByAuthor((data?.myStories ?? []).filter((p) => isStoryLive(p.expires_at)))[0] ?? null,
    [data?.myStories],
  );

  // Stable, for the same reason `useSupport.reload` is — see the note there.
  const refetch = useCallback(() => fetch(true), [fetch]);

  useRefreshRegistration(refetch);

  return { statuses, clubStories, mine, isLoading, refetch };
}
