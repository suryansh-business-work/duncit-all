import type { SocialAccountHandle, SocialAppCredentials } from '../social.types';
import { FACEBOOK_GRAPH, graphGet } from './meta';
import { isGraphId } from './meta.media';

/**
 * Instagram Hashtag Search: public posts that carry a hashtag. Only the
 * Facebook Graph answers it, so the account must be one connected through
 * Facebook; a hashtag is first turned into its id (ig_hashtag_search), then
 * its top or most recent posts are read. Meta allows 30 different hashtags per
 * account in any 7 days — the caller keeps that count.
 */
export const HASHTAG_EDGES = ['TOP', 'RECENT'] as const;
export type HashtagEdge = (typeof HASHTAG_EDGES)[number];

/** Meta's page size for a hashtag's posts. */
export const HASHTAG_PAGE = 25;

const FIELDS = 'id,caption,media_type,permalink,timestamp,like_count,comments_count';

export interface HashtagPost {
  id: string;
  caption: string;
  media_type: string;
  permalink: string;
  /** null when Instagram does not say. */
  posted_at: Date | null;
  /** null when the owner hides it — never 0 for "not given". */
  likes: number | null;
  comments: number | null;
}

interface RawPost {
  id?: string;
  caption?: string;
  media_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

const when = (value: string | undefined): Date | null => {
  const at = value ? new Date(value) : null;
  return at && !Number.isNaN(at.getTime()) ? at : null;
};

const countOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** The hashtag's id on Instagram, or null when Instagram knows no such hashtag. */
export async function findHashtagId(account: SocialAccountHandle, creds: SocialAppCredentials, hashtag: string): Promise<string | null> {
  const out = await graphGet<{ data?: Array<{ id?: string }> }>(
    creds.version,
    '/ig_hashtag_search',
    account.access_token,
    { user_id: account.external_id, q: hashtag },
    FACEBOOK_GRAPH
  );
  const id = out.data?.[0]?.id ?? '';
  return isGraphId(id) ? id : null;
}

/** The hashtag's top posts, or its posts of the last 24 hours (RECENT). */
export async function hashtagPosts(account: SocialAccountHandle, creds: SocialAppCredentials, hashtagId: string, edge: HashtagEdge): Promise<HashtagPost[]> {
  const path = `/${hashtagId}/${edge === 'RECENT' ? 'recent_media' : 'top_media'}`;
  const out = await graphGet<{ data?: RawPost[] }>(
    creds.version,
    path,
    account.access_token,
    { user_id: account.external_id, fields: FIELDS, limit: String(HASHTAG_PAGE) },
    FACEBOOK_GRAPH
  );
  return (out.data ?? []).flatMap((post) => {
    const id = post.id ?? '';
    if (!isGraphId(id)) return [];
    return [
      {
        id,
        caption: post.caption ?? '',
        media_type: post.media_type ?? '',
        permalink: post.permalink ?? '',
        posted_at: when(post.timestamp),
        likes: countOf(post.like_count),
        comments: countOf(post.comments_count),
      },
    ];
  });
}
