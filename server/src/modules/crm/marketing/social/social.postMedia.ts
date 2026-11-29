import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { cacheGet, cacheSet } from '@config/redis';
import { logs } from '@observability/log';
import { SocialAccountModel, SocialPostModel, type SocialPostDoc } from './social.model';
import { READERS } from './providers';
import { SocialApiError } from './providers/http';
import { readPostMedia, type PostMediaItem } from './providers/meta.media';
import { socialCredentials } from './social.credentials';
import { pubPost, type AccountFacts } from './social.service';
import { freshHandle, type AccountWithTokens } from './social.sync';
import type { SocialPlatform } from './social.types';

/**
 * Where a post's pictures and videos are now — the links read live from the
 * network, because the one saved at sync time expires within days (Meta signs
 * its CDN links with an `oe=` expiry).
 *
 * Each post answers on its own: one that cannot be read comes back with its
 * error code and the others still answer. When the network cannot be read but
 * the saved link has not expired yet, that link is handed back marked STORED,
 * so a lapsed token still shows the cover picture. Fresh lists are cached in
 * Redis for a few minutes (never past the links' own expiry); no token ever
 * leaves this file.
 */

export const MAX_MEDIA_POSTS = 20;
export const MEDIA_PLATFORMS: ReadonlySet<string> = new Set<SocialPlatform>(['FACEBOOK', 'INSTAGRAM']);

const CACHE_TTL_SECONDS = 10 * 60;
/** A link expiring within this margin is treated as already gone. */
const EXPIRY_MARGIN_MS = 10 * 60_000;
/** Posts read side by side — each is one or two Graph calls. */
const PARALLEL_POSTS = 4;

export type PostMediaSource = 'META_API' | 'STORED';

export type PostMediaErrorCode =
  | 'NOT_FOUND'
  | 'PLATFORM_NOT_SUPPORTED'
  | 'ACCOUNT_NOT_CONNECTED'
  | 'APP_NOT_CONFIGURED'
  | 'META_TOKEN_EXPIRED'
  | 'META_API_ERROR'
  | 'META_UNREACHABLE'
  | 'MEDIA_READ_FAILED'
  | 'NO_MEDIA';

export interface SocialPostMediaResult {
  post_id: string;
  post: ReturnType<typeof pubPost> | null;
  items: PostMediaItem[];
  source: PostMediaSource | null;
  stored_url_expired: boolean;
  error_code: PostMediaErrorCode | null;
  error: string | null;
  warning: string | null;
}

class PostMediaError extends Error {
  constructor(
    readonly code: PostMediaErrorCode,
    message: string
  ) {
    super(message);
  }
}

const cacheKey = (postId: string) => `social:post-media:v1:${postId}`;

/** When a Meta CDN link stops working (its `oe` parameter, hex seconds), or null when it does not say. */
export function cdnExpiresAt(url: string): number | null {
  try {
    const oe = new URL(url).searchParams.get('oe');
    const seconds = oe ? Number.parseInt(oe, 16) : Number.NaN;
    return Number.isFinite(seconds) ? seconds * 1000 : null;
  } catch {
    return null;
  }
}

export function isCdnUrlExpiring(url: string, now = Date.now(), marginMs = EXPIRY_MARGIN_MS): boolean {
  const at = url ? cdnExpiresAt(url) : null;
  return at !== null && at - marginMs <= now;
}

const itemExpiring = (item: PostMediaItem) => isCdnUrlExpiring(item.image_url) || isCdnUrlExpiring(item.video_url);

/** Any failure as the code and words a marketer (or an AI) can act on. Meta's own words never carry a token. */
function asMediaError(error: unknown, platform: string): PostMediaError {
  if (error instanceof PostMediaError) return error;
  if (error instanceof SocialApiError) {
    if (error.expired) {
      return new PostMediaError('META_TOKEN_EXPIRED', `The ${platform} connection has expired — reconnect the account under Marketing › Social › Accounts.`);
    }
    return new PostMediaError('META_API_ERROR', error.message);
  }
  if (error instanceof GraphQLError && error.extensions?.code === 'BAD_GATEWAY') {
    return new PostMediaError('META_UNREACHABLE', error.message);
  }
  // Anything else is ours to fix, not the marketer's: logged in full, and only this post fails.
  logs.server.error('social-media', 'postMedia', { error, platform, msg: 'unexpected failure reading post media' });
  return new PostMediaError('MEDIA_READ_FAILED', 'The media could not be read. The error has been logged for the Duncit team.');
}

async function liveItems(post: { external_id: string }, account: AccountWithTokens): Promise<PostMediaItem[]> {
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) {
    throw new PostMediaError('APP_NOT_CONFIGURED', 'This network’s app is not set up yet — add it under Marketing › Settings › Integrations.');
  }
  const handle = await freshHandle(account, READERS[account.platform], creds);
  return readPostMedia(handle, post.external_id, creds);
}

interface Resolved {
  items: PostMediaItem[];
  source: PostMediaSource;
  warning: string | null;
}

async function resolveItems(doc: SocialPostDoc, account: AccountWithTokens, refresh: boolean): Promise<Resolved> {
  const postId = String(doc._id);
  if (!refresh) {
    const cached = await cacheGet<PostMediaItem[]>(cacheKey(postId));
    if (cached?.length && !cached.some(itemExpiring)) return { items: cached, source: 'META_API', warning: null };
  }
  try {
    const items = await liveItems(doc, account);
    if (items.length > 0) await cacheSet(cacheKey(postId), items, CACHE_TTL_SECONDS);
    return { items, source: 'META_API', warning: null };
  } catch (error) {
    const mapped = asMediaError(error, account.platform);
    logs.server.warn('social-media', 'resolvePostMedia', { error, post_id: postId, code: mapped.code, msg: 'could not read the post media live' });
    const stored = String(doc.media_url ?? '');
    if (!stored || isCdnUrlExpiring(stored)) throw mapped;
    const item: PostMediaItem = { index: 0, type: 'IMAGE', image_url: stored, video_url: '', width: null, height: null, duration_seconds: null };
    return { items: [item], source: 'STORED', warning: `${mapped.message} Showing the picture saved at the last sync.` };
  }
}

const failed = (postId: string, post: SocialPostMediaResult['post'], storedExpired: boolean, error: PostMediaError): SocialPostMediaResult => ({
  post_id: postId,
  post,
  items: [],
  source: null,
  stored_url_expired: storedExpired,
  error_code: error.code,
  error: error.message,
  warning: null,
});

async function mediaOfPost(
  postId: string,
  doc: SocialPostDoc | undefined,
  accounts: Map<string, AccountWithTokens>,
  refresh: boolean
): Promise<SocialPostMediaResult> {
  if (!doc) return failed(postId, null, false, new PostMediaError('NOT_FOUND', 'There is no social post with this id.'));
  const account = accounts.get(String(doc.account_id));
  const facts = new Map<string, AccountFacts>(account ? [[String(account._id), { name: account.name ?? '', followers: account.followers ?? 0 }]] : []);
  const post = pubPost(doc, facts);
  const storedExpired = isCdnUrlExpiring(String(doc.media_url ?? ''), Date.now(), 0);
  if (!MEDIA_PLATFORMS.has(doc.platform)) {
    return failed(postId, post, storedExpired, new PostMediaError('PLATFORM_NOT_SUPPORTED', `Media can be read for Facebook and Instagram posts; this one is on ${doc.platform}.`));
  }
  if (!account) {
    return failed(postId, post, storedExpired, new PostMediaError('ACCOUNT_NOT_CONNECTED', 'The account this post belongs to is no longer connected.'));
  }
  try {
    const { items, source, warning } = await resolveItems(doc, account, refresh);
    if (items.length === 0) return failed(postId, post, storedExpired, new PostMediaError('NO_MEDIA', 'This post has no picture or video.'));
    return { post_id: postId, post, items, source, stored_url_expired: storedExpired, error_code: null, error: null, warning };
  } catch (error) {
    return failed(postId, post, storedExpired, asMediaError(error, account.platform));
  }
}

/** The pictures and videos of up to 20 posts, in the order asked (each id once). */
export async function socialPostsMedia(ids: readonly string[], refresh = false): Promise<SocialPostMediaResult[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0 || unique.length > MAX_MEDIA_POSTS) {
    throw new GraphQLError(`Ask for between 1 and ${MAX_MEDIA_POSTS} posts.`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const posts = await SocialPostModel.find({ _id: { $in: unique.filter((id) => isValidObjectId(id)) } }).lean<SocialPostDoc[]>();
  const byId = new Map(posts.map((post) => [String(post._id), post]));
  const accountIds = [...new Set(posts.map((post) => String(post.account_id)).filter((id) => isValidObjectId(id)))];
  const accounts = await SocialAccountModel.find({ _id: { $in: accountIds } })
    .select('+access_token +refresh_token')
    .lean<AccountWithTokens[]>();
  const accountById = new Map(accounts.map((account) => [String(account._id), account]));
  const results: SocialPostMediaResult[] = [];
  for (let start = 0; start < unique.length; start += PARALLEL_POSTS) {
    const chunk = unique.slice(start, start + PARALLEL_POSTS);
    results.push(...(await Promise.all(chunk.map((id) => mediaOfPost(id, byId.get(id), accountById, refresh)))));
  }
  return results;
}
