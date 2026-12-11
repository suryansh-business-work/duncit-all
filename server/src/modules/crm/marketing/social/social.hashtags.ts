import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { READERS } from './providers';
import { usesFacebookGraph } from './providers/instagram';
import { findHashtagId, hashtagPosts, type HashtagEdge } from './providers/instagram.hashtags';
import { socialCredentials } from './social.credentials';
import { SocialHashtagSearchModel } from './social.hashtag.model';
import { SocialAccountModel } from './social.model';
import { freshHandle, type AccountWithTokens } from './social.sync';

/**
 * Social Accounts › Intelligence › Hashtag search: public Instagram posts
 * that carry a hashtag, read through one of our accounts connected through
 * Facebook. Meta allows each account 30 different hashtags in any 7 days, so
 * the count is kept here and a search past it is refused before Meta is asked.
 */
export const HASHTAG_WEEKLY_LIMIT = 30;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * One hashtag without the '#': letters (any script), marks, digits and _,
 * at least one of them not a digit, up to 100. The mirror of
 * INSTAGRAM_HASHTAG in @duncit/regex, which the portal validates with.
 */
const HASHTAG = /^(?=[\p{L}\p{M}\p{N}_]*[\p{L}\p{M}_])[\p{L}\p{M}\p{N}_]{1,100}$/u;

export interface HashtagSearchInput {
  hashtag: string;
  edge?: HashtagEdge | null;
  account_id?: string | null;
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** The hashtag as Instagram keys it: no '#', no spaces around it, lower case. */
export function normaliseHashtag(raw: string): string {
  const tag = raw.trim().replace(/^#/, '').toLowerCase();
  if (!HASHTAG.test(tag)) badInput('Type one hashtag: letters, numbers and _ only, no spaces, up to 100 characters.');
  return tag;
}

/** The account to search through: the one asked for, or the first connected through Facebook. */
async function searchAccount(accountId?: string | null): Promise<AccountWithTokens> {
  if (accountId && !isValidObjectId(accountId)) badInput('Pick one of the connected Instagram accounts.');
  const accounts = await SocialAccountModel.find({ platform: 'INSTAGRAM', status: 'CONNECTED', ...(accountId ? { _id: accountId } : {}) })
    .sort({ _id: 1 })
    .select('+access_token +refresh_token')
    .lean<AccountWithTokens[]>();
  const account = accounts.find((doc) => usesFacebookGraph(doc));
  if (account) return account;
  return badInput(
    accountId
      ? 'Hashtag search needs an Instagram account connected through Facebook — this one is not. Pick another, or reconnect it with Facebook.'
      : 'Hashtag search needs an Instagram account connected through Facebook. Connect one in Social Accounts first.'
  );
}

/** Refuses a new hashtag once the account has used its 30 for the week, saying when the next one frees up. */
async function assertRoom(accountId: string, since: Date): Promise<void> {
  const inWeek = await SocialHashtagSearchModel.find({ account_id: accountId, first_at: { $gte: since } })
    .sort({ first_at: 1 })
    .select('first_at')
    .lean();
  const [oldest] = inWeek;
  if (!oldest || inWeek.length < HASHTAG_WEEKLY_LIMIT) return;
  const frees = new Date(oldest.first_at.getTime() + WEEK_MS).toISOString();
  badInput(`Instagram allows ${HASHTAG_WEEKLY_LIMIT} different hashtags per account in 7 days and this account has used them all. The next one frees up at ${frees}. Hashtags already searched this week still work.`);
}

/** The hashtag's top (or last-24-hours) public posts, and how much of the week's allowance is used. */
export async function searchHashtag(input: HashtagSearchInput, now = new Date()) {
  const hashtag = normaliseHashtag(input.hashtag);
  const edge: HashtagEdge = input.edge ?? 'TOP';
  const account = await searchAccount(input.account_id);
  const account_id = String(account._id);
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) return badInput('The app this account was connected through has no keys any more. Reconnect the account.');
  const handle = await freshHandle(account, READERS.INSTAGRAM, creds);

  const since = new Date(now.getTime() - WEEK_MS);
  const known = await SocialHashtagSearchModel.findOne({ account_id, hashtag }).lean();
  const counted = !!known && known.first_at >= since;
  if (!counted) await assertRoom(account_id, since);

  const hashtag_id = known?.hashtag_id || (await findHashtagId(handle, creds, hashtag));
  if (!hashtag_id) return badInput(`Instagram has no hashtag #${hashtag}.`);
  await SocialHashtagSearchModel.updateOne(
    { account_id, hashtag },
    { $set: { hashtag_id, last_at: now, ...(counted ? {} : { first_at: now }) } },
    { upsert: true }
  );

  const posts = await hashtagPosts(handle, creds, hashtag_id, edge);
  const used_this_week = await SocialHashtagSearchModel.countDocuments({ account_id, first_at: { $gte: since } });
  return {
    hashtag,
    hashtag_id,
    edge,
    account_id,
    account_name: account.name,
    used_this_week,
    weekly_limit: HASHTAG_WEEKLY_LIMIT,
    posts: posts.map((post) => ({ ...post, posted_at: post.posted_at?.toISOString() ?? null })),
  };
}
