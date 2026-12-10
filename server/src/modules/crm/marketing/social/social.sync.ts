import { logs } from '@observability/log';
import { appFormat } from '@utils/app-time';
import {
  SocialAccountModel,
  SocialAccountSnapshotModel,
  SocialCommentModel,
  SocialPostModel,
  type SocialAccountDoc,
} from './social.model';
import { READERS } from './providers';
import { SocialApiError } from './providers/http';
import { isFacebookLogin } from './providers/meta';
import { socialCredentials } from './social.credentials';
import { openToken, sealToken } from './social.tokens';
import { analyzePendingComments } from './social.ai';
import { syncConversations } from './social.dm.sync';
import { loadSocialSettings } from './social.settings';
import { scorePendingChats } from './social.chat.score';
import { DM_PERMISSION } from './social.window';
import { readRecentViews } from './social.postViews';
import type {
  FetchedComment,
  FetchedPost,
  SocialAccountHandle,
  SocialAppCredentials,
  SocialPlatform,
  SocialReader,
} from './social.types';

/**
 * One account's pass: renew the token if it is about to lapse, then refresh
 * the profile, the latest posts and the comments on the recent ones, and hand
 * any new comment to the AI. Every failure lands on the account row, where the
 * Marketing page shows it, instead of anywhere a marketer cannot see.
 */
const DAY_MS = 86_400_000;
/** Comments are read for posts this recent… */
const COMMENT_WINDOW_DAYS = 30;
/** …and for at most this many of them, newest first — each is one API call. */
const COMMENT_POSTS = 10;
/** A token with a refresh token is renewed minutes before it lapses. */
const REFRESH_MARGIN_MS = 5 * 60_000;
/**
 * Instagram and Threads hand out 60-day tokens that are renewed from the
 * access token itself (no refresh token), any time after they are a day old.
 * A margin of days, not minutes, so a renewal cannot be missed between syncs.
 */
const LONG_LIVED_MARGIN_MS = 7 * DAY_MS;
const RENEWS_FROM_ACCESS_TOKEN = new Set<string>(['INSTAGRAM', 'THREADS']);
/** How long an account waits between scheduled syncs when Settings has not said (Marketing › Social › Settings). */
export const SYNC_EVERY_MS = 3 * 60 * 60_000;

export type AccountWithTokens = SocialAccountDoc & { access_token: string; refresh_token: string };

/** The stored account as a reader sees it — the one place its tokens are opened. */
export const handleOf = (doc: AccountWithTokens): SocialAccountHandle => ({
  provider: doc.provider,
  platform: doc.platform,
  external_id: doc.external_id,
  handle: doc.handle ?? '',
  access_token: openToken(doc.access_token),
  refresh_token: openToken(doc.refresh_token),
  meta: (doc.meta ?? {}) as Record<string, string>,
});

/** The account's handle with a token good for the next few minutes (or weeks, for a long-lived one). */
export async function freshHandle(doc: AccountWithTokens, reader: SocialReader, creds: SocialAppCredentials) {
  const handle = handleOf(doc);
  const expires = doc.token_expires_at ? new Date(doc.token_expires_at).getTime() : 0;
  // A Facebook Login token (Unified login) is not one of them: it cannot be renewed without a person.
  const renewsFromAccessToken = RENEWS_FROM_ACCESS_TOKEN.has(doc.provider) && !isFacebookLogin(handle.meta);
  const margin = renewsFromAccessToken ? LONG_LIVED_MARGIN_MS : REFRESH_MARGIN_MS;
  if (!expires || expires - margin > Date.now()) return handle;
  if (!reader.refresh || (!handle.refresh_token && !renewsFromAccessToken)) {
    throw new SocialApiError(doc.platform, 401, 'the access token has expired — reconnect this account', true);
  }
  const tokens = await reader.refresh(handle, creds);
  await SocialAccountModel.updateOne(
    { _id: doc._id },
    {
      $set: {
        access_token: sealToken(tokens.access_token),
        refresh_token: sealToken(tokens.refresh_token),
        token_expires_at: tokens.expires_at,
      },
    }
  );
  return { ...handle, access_token: tokens.access_token, refresh_token: tokens.refresh_token };
}

/**
 * Upsert the posts and return each one's stored id by its network id. A list
 * without views (Instagram's) leaves the ones its insights gave (social.postViews.ts).
 */
async function savePosts(accountId: string, platform: SocialPlatform, posts: FetchedPost[]): Promise<Map<string, string>> {
  if (posts.length === 0) return new Map();
  await SocialPostModel.bulkWrite(
    posts.map(({ views, ...post }) => ({
      updateOne: {
        filter: { account_id: accountId, external_id: post.external_id },
        update: { $set: { ...post, ...(views === null ? {} : { views }), platform, engagement: post.likes + post.comments + post.shares } },
        upsert: true,
      },
    }))
  );
  const stored = await SocialPostModel.find({ account_id: accountId, external_id: { $in: posts.map((p) => p.external_id) } })
    .select('_id external_id')
    .lean();
  return new Map(stored.map((post) => [post.external_id, String(post._id)]));
}

/**
 * Upsert comments. A new one arrives PENDING (the schema default); an existing
 * one gets its text and likes refreshed and keeps its verdict and review.
 */
async function saveComments(accountId: string, platform: SocialPlatform, postId: string, comments: FetchedComment[]) {
  const usable = comments.filter((comment) => comment.external_id);
  if (usable.length === 0) return;
  await SocialCommentModel.bulkWrite(
    usable.map((comment) => ({
      updateOne: {
        filter: { account_id: accountId, external_id: comment.external_id },
        update: { $set: { ...comment, platform, post_id: postId } },
        upsert: true,
      },
    }))
  );
}

/** Comments for the most recent posts that have any, inside the reader's window. */
async function syncComments(
  reader: SocialReader,
  handle: SocialAccountHandle,
  creds: SocialAppCredentials,
  accountId: string,
  posts: FetchedPost[],
  postIds: Map<string, string>
) {
  const since = Date.now() - (reader.commentWindowDays ?? COMMENT_WINDOW_DAYS) * DAY_MS;
  // `filter` already made a copy, so sorting it in place touches nothing else.
  const recent = posts.filter((post) => post.comments > 0 && post.published_at.getTime() >= since);
  recent.sort((a, b) => b.published_at.getTime() - a.published_at.getTime());
  for (const post of recent.slice(0, COMMENT_POSTS)) {
    const postId = postIds.get(post.external_id);
    if (!postId) continue;
    const comments = await reader.comments(handle, post, creds);
    await saveComments(accountId, handle.platform, postId, comments);
  }
}

/** DMs are read on their own: a missing messaging permission or a Meta refusal is noted on the account, never a failed sync. */
async function syncDms(doc: AccountWithTokens, handle: SocialAccountHandle, creds: SocialAppCredentials): Promise<void> {
  if (!DM_PERMISSION[doc.platform]) return;
  try {
    await syncConversations(doc, handle, creds);
    await SocialAccountModel.updateOne({ _id: doc._id, dm_error: { $ne: '' } }, { $set: { dm_error: '' } });
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    await SocialAccountModel.updateOne({ _id: doc._id }, { $set: { dm_error: message } });
    logs.server.warn('social-accounts', 'syncDms', { error, account_id: String(doc._id), msg: 'direct message sync failed' });
  }
}

async function recordFailure(accountId: string, error: unknown) {
  const expired = error instanceof SocialApiError && error.expired;
  const message = error instanceof Error ? error.message : String(error);
  await SocialAccountModel.updateOne(
    { _id: accountId },
    { $set: { status: expired ? 'EXPIRED' : 'ERROR', last_error: message.slice(0, 500), last_synced_at: new Date() } }
  );
  logs.server.warn('social-accounts', 'sync', { error, account_id: accountId, msg: 'social account sync failed' });
}

/** Sync one account. Never throws: a failure is recorded on the account. */
export async function syncSocialAccount(accountId: string): Promise<void> {
  const doc = await SocialAccountModel.findById(accountId).select('+access_token +refresh_token').lean<AccountWithTokens>();
  if (!doc) return;
  try {
    const creds = await socialCredentials(doc.provider, doc.env_entry_id);
    if (!creds) {
      throw new Error('This network’s app is not set up yet — add it under Marketing › Settings › Integrations.');
    }
    const reader = READERS[doc.platform];
    const handle = await freshHandle(doc, reader, creds);
    const profile = await reader.profile(handle, creds);
    const posts = await reader.posts(handle, creds);
    const postIds = await savePosts(accountId, doc.platform, posts);
    await syncComments(reader, handle, creds, accountId, posts, postIds);
    await readRecentViews(accountId, doc.platform, { handle, scopes: doc.scopes ?? [], creds }, posts);
    await syncDms(doc, handle, creds);
    await Promise.all([
      SocialAccountModel.updateOne(
        { _id: accountId },
        { $set: { ...profile, status: 'CONNECTED', last_error: '', last_synced_at: new Date() } }
      ),
      SocialAccountSnapshotModel.updateOne(
        { account_id: accountId, day: appFormat(new Date(), 'yyyy-MM-dd') },
        { $set: { followers: profile.followers } },
        { upsert: true }
      ),
    ]);
  } catch (error) {
    await recordFailure(accountId, error);
    return;
  }
  const analysis = await analyzePendingComments(accountId).catch((error: unknown) => {
    logs.server.error('social-accounts', 'analyze', { error, account_id: accountId, msg: 'comment analysis failed' });
    return null;
  });
  if (analysis?.error) {
    logs.server.warn('social-accounts', 'analyze', { account_id: accountId, msg: analysis.error });
  }
  await scorePendingChats();
}

/** The scheduler's pass: every account not synced for a while, one at a time. */
export async function syncDueAccounts(): Promise<void> {
  const everyMs = (await loadSocialSettings()).sync_every_hours * 60 * 60_000 || SYNC_EVERY_MS;
  const due = await SocialAccountModel.find({
    status: { $ne: 'EXPIRED' },
    $or: [{ last_synced_at: null }, { last_synced_at: { $lt: new Date(Date.now() - everyMs) } }],
  })
    .select('_id')
    .limit(20)
    .lean();
  for (const account of due) await syncSocialAccount(String(account._id));
}
