import type { FetchedComment, FetchedPost, SocialAccountHandle, SocialProvider, SocialReader } from '../social.types';
import { SocialApiError, count } from './http';
import { refreshInstagramToken } from './instagram.auth';
import { FACEBOOK_GRAPH, INSTAGRAM_GRAPH, INSTAGRAM_SERVICE, graphGet, graphTime, isFacebookLogin } from './meta';

export { INSTAGRAM_SERVICE } from './meta';
export { INSTAGRAM_SCOPES, refreshInstagramToken } from './instagram.auth';

/**
 * An Instagram professional account. Which Graph host answers for it depends
 * on how it was connected: through Facebook Login for Business (Unified login,
 * every connect today) or the Facebook app before that, its token is honoured
 * on graph.facebook.com; through the retired Instagram Login, only
 * graph.instagram.com honours it.
 */
export const usesFacebookGraph = (account: { provider: SocialProvider; meta?: Record<string, unknown> | null }): boolean =>
  account.provider === 'FACEBOOK' || isFacebookLogin(account.meta);

export const graphBase = (account: SocialAccountHandle): string => (usesFacebookGraph(account) ? FACEBOOK_GRAPH : INSTAGRAM_GRAPH);

const PROFILE_FIELDS = 'username,name,profile_picture_url,followers_count,follows_count,media_count,biography,website';

interface InstagramProfile {
  username?: string;
  name?: string;
  profile_picture_url?: string;
  followers_count?: number;
  follows_count?: number;
  media_count?: number;
  biography?: string;
  website?: string;
}

/** A count Instagram gave, or null when it left it out: never a zero it did not say. */
const given = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

interface InstagramMedia {
  id: string;
  caption?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

interface InstagramComment {
  id: string;
  text?: string;
  username?: string;
  timestamp?: string;
  like_count?: number;
}

export const instagramReader: SocialReader = {
  /** Only a token from Instagram Login renews; one from Facebook Login cannot be renewed without a person. */
  async refresh(account) {
    if (usesFacebookGraph(account)) {
      throw new SocialApiError(INSTAGRAM_SERVICE, 401, 'the Facebook Login token has expired — reconnect this account', true);
    }
    return refreshInstagramToken(account.access_token);
  },

  async profile(account, creds) {
    const base = graphBase(account);
    // Instagram Login reads the signed-in account as `me`; a Page token names it by id.
    const path = base === INSTAGRAM_GRAPH ? '/me' : `/${account.external_id}`;
    const profile = await graphGet<InstagramProfile>(creds.version, path, account.access_token, { fields: PROFILE_FIELDS }, base);
    const username = profile.username ?? account.handle;
    return {
      name: profile.name || username,
      handle: username,
      avatar_url: profile.profile_picture_url ?? '',
      followers: count(profile.followers_count),
      bio: profile.biography ?? '',
      website: profile.website?.trim() ?? '',
      following: given(profile.follows_count),
      media_count: given(profile.media_count),
    };
  },

  async posts(account, creds): Promise<FetchedPost[]> {
    const res = await graphGet<{ data?: InstagramMedia[] }>(
      creds.version,
      `/${account.external_id}/media`,
      account.access_token,
      {
        fields: 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',
        limit: '50',
      },
      graphBase(account)
    );
    return (res.data ?? []).map((media) => ({
      external_id: media.id,
      text: media.caption ?? '',
      // A video's media_url is the file itself; its thumbnail is what a table can show.
      media_url: (media.media_type === 'VIDEO' ? media.thumbnail_url : media.media_url) ?? '',
      permalink: media.permalink ?? '',
      published_at: graphTime(media.timestamp),
      likes: count(media.like_count),
      comments: count(media.comments_count),
      shares: 0,
      views: null,
    }));
  },

  async comments(account, post, creds): Promise<FetchedComment[]> {
    const res = await graphGet<{ data?: InstagramComment[] }>(
      creds.version,
      `/${post.external_id}/comments`,
      account.access_token,
      { fields: 'id,text,username,timestamp,like_count', limit: '50' },
      graphBase(account)
    );
    return (res.data ?? []).map((comment) => ({
      external_id: comment.id,
      author_name: comment.username ?? '',
      author_handle: comment.username ?? '',
      text: comment.text ?? '',
      permalink: post.permalink,
      published_at: graphTime(comment.timestamp),
      likes: count(comment.like_count),
    }));
  },
};
