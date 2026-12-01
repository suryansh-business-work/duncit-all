import type { FoundFollower } from '../followers/follower.types';
import type { SocialAccountHandle, SocialAppCredentials } from '../social.types';
import { bearer, socialJson, withQuery } from './http';
import { graphGet } from './meta';
import { X_API, X_SERVICE } from './x';
import { YOUTUBE_SERVICE } from './youtube';

/**
 * Who follows an account, from the networks that say so. X lists an account's
 * followers (its user token with follows.read; X charges for each one), and
 * YouTube the channel's public subscribers. Instagram lists nobody: it only
 * answers whether a person who wrote to the account follows it. Facebook,
 * Threads and LinkedIn answer neither.
 */
export interface FollowerList {
  found: FoundFollower[];
  /** Whether the network says this is everyone; only then is somebody missing from it taken to have left. */
  complete: boolean;
}

interface XFollower {
  id: string;
  name?: string;
  username?: string;
  profile_image_url?: string;
  verified?: boolean;
  public_metrics?: { followers_count?: number };
  receives_your_dm?: boolean;
}

interface XFollowerPage {
  data?: XFollower[];
  meta?: { next_token?: string };
}

const X_PAGE = 1000;
/** However long the list, one reading asks for at most this many pages. */
const X_MAX_PAGES = 25;

const xFollower = (user: XFollower): FoundFollower => ({
  external_id: user.id,
  username: user.username ?? '',
  name: user.name ?? '',
  avatar_url: user.profile_image_url ?? '',
  followers_count: user.public_metrics?.followers_count ?? null,
  verified: user.verified ?? false,
  receives_dm: user.receives_your_dm ?? null,
  // X never says when somebody followed.
  followed_at: null,
});

/** The account's followers, up to `limit`. Each page is asked for with the token of the one before. */
export async function xFollowers(account: SocialAccountHandle, limit: number, read: readonly FoundFollower[] = [], token = '', pagesLeft = X_MAX_PAGES): Promise<FollowerList> {
  if (pagesLeft === 0 || read.length >= limit) return { found: [...read], complete: false };
  const url = withQuery(`${X_API}/users/${encodeURIComponent(account.external_id)}/followers`, {
    max_results: Math.min(X_PAGE, limit - read.length),
    'user.fields': 'name,username,profile_image_url,verified,public_metrics,receives_your_dm',
    pagination_token: token,
  });
  const res = await socialJson<XFollowerPage>(X_SERVICE, url, { headers: bearer(account.access_token) });
  const found = [...read, ...(res.data ?? []).map(xFollower)];
  const next = res.meta?.next_token ?? '';
  return next ? xFollowers(account, limit, found, next, pagesLeft - 1) : { found, complete: true };
}

const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';
const YOUTUBE_PAGE = 50;
const YOUTUBE_MAX_PAGES = 100;

interface YouTubeSubscriberPage {
  items?: { snippet?: { publishedAt?: string }; subscriberSnippet?: { title?: string; channelId?: string; thumbnails?: { default?: { url?: string } } } }[];
  nextPageToken?: string;
}

function subscribersOf(page: YouTubeSubscriberPage): FoundFollower[] {
  return (page.items ?? []).flatMap(({ snippet, subscriberSnippet: person }) => {
    if (!person?.channelId) return [];
    return [
      {
        external_id: person.channelId,
        username: '',
        name: person.title ?? '',
        avatar_url: person.thumbnails?.default?.url ?? '',
        followers_count: null,
        verified: false,
        receives_dm: null,
        followed_at: snippet?.publishedAt ? new Date(snippet.publishedAt) : null,
      },
    ];
  });
}

/** The channel's subscribers YouTube lists. It may leave some out, so this is never everyone. */
export async function youtubeSubscribers(account: SocialAccountHandle, read: readonly FoundFollower[] = [], token = '', pagesLeft = YOUTUBE_MAX_PAGES): Promise<FollowerList> {
  const url = withQuery(`${YOUTUBE_API}/subscriptions`, { part: 'snippet,subscriberSnippet', mySubscribers: 'true', maxResults: YOUTUBE_PAGE, pageToken: token });
  const res = await socialJson<YouTubeSubscriberPage>(YOUTUBE_SERVICE, url, { headers: bearer(account.access_token) });
  const found = [...read, ...subscribersOf(res)];
  return res.nextPageToken && pagesLeft > 1 ? youtubeSubscribers(account, found, res.nextPageToken, pagesLeft - 1) : { found, complete: false };
}

interface InstagramPerson {
  name?: string;
  username?: string;
  profile_pic?: string;
  follower_count?: number;
  is_verified_user?: boolean;
  is_user_follow_business?: boolean;
}

/** A person who wrote to the account, and whether they follow it; `follows` is null when Instagram does not say. */
export async function instagramFollow(
  account: SocialAccountHandle,
  personId: string,
  creds: SocialAppCredentials
): Promise<{ person: FoundFollower; follows: boolean | null }> {
  const p = await graphGet<InstagramPerson>(creds.version, `/${encodeURIComponent(personId)}`, account.access_token, {
    fields: 'name,username,profile_pic,follower_count,is_verified_user,is_user_follow_business',
  });
  return {
    person: {
      external_id: personId,
      username: p.username ?? '',
      name: p.name ?? '',
      avatar_url: p.profile_pic ?? '',
      followers_count: p.follower_count ?? null,
      verified: p.is_verified_user ?? false,
      receives_dm: null,
      followed_at: null,
    },
    follows: p.is_user_follow_business ?? null,
  };
}
