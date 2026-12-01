import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { REMOVERS } from './providers/removals';
import { REPLIERS } from './providers/replies';
import { usesFacebookGraph } from './providers/instagram';
import { SocialAccountModel, SocialCommentModel } from './social.model';
import { socialCredentials } from './social.credentials';
import type { SocialCommentRemoval } from './social.comment.types';
import type { AccountWithTokens } from './social.sync';
import { SOCIAL_PLATFORMS, type SocialAppCredentials, type SocialPlatform, type SocialProvider } from './social.types';

/**
 * Whether a comment may be answered, and whether it may be taken down: a matter
 * of the permission the account was connected with. Asked before anything is
 * sent, by a person's press and by the automation alike, and a refusal names
 * the permission that is missing.
 */
export const REPLY_PERMISSION: Readonly<Record<SocialPlatform, string>> = {
  INSTAGRAM: 'instagram_business_manage_comments',
  FACEBOOK: 'pages_manage_engagement',
  THREADS: 'threads_manage_replies',
  YOUTUBE: 'https://www.googleapis.com/auth/youtube.force-ssl',
  LINKEDIN: 'w_organization_social',
  X: 'tweet.write',
};

/** The same permission takes a comment down, except on X. */
const REMOVAL_PERMISSION: Readonly<Record<SocialPlatform, string>> = { ...REPLY_PERMISSION, X: 'tweet.moderate.write' };

/** The longest reply each network takes. */
export const REPLY_LIMIT: Readonly<Record<SocialPlatform, number>> = {
  INSTAGRAM: 2200,
  FACEBOOK: 8000,
  THREADS: 500,
  YOUTUBE: 10_000,
  LINKEDIN: 1250,
  X: 280,
};

/** An Instagram account on a Facebook Login token (a Page token) uses this permission instead; the old Facebook app never asked for it. */
const PAGE_TOKEN_INSTAGRAM_PERMISSION = 'instagram_manage_comments';
/** A permission our connect did not always ask for: an account with no scopes on record cannot be taken to hold it. */
const MUST_BE_GRANTED = new Set(['pages_manage_engagement', 'tweet.moderate.write']);

export interface CommentAccount {
  platform: SocialPlatform;
  provider: SocialProvider;
  scopes?: string[] | null;
  meta?: Record<string, unknown> | null;
}

/** The permission, when this account lacks it; null when it has it. */
function lacking(account: CommentAccount, permission: string): string | null {
  const scopes = account.scopes ?? [];
  if (account.platform === 'INSTAGRAM' && usesFacebookGraph(account)) {
    return scopes.includes(PAGE_TOKEN_INSTAGRAM_PERMISSION) ? null : PAGE_TOKEN_INSTAGRAM_PERMISSION;
  }
  if (scopes.includes(permission)) return null;
  // An account connected before scopes were kept has an empty list, which says nothing either way.
  return scopes.length > 0 || MUST_BE_GRANTED.has(permission) ? permission : null;
}

/** The permission this account is missing to reply, or null when it has what it needs. */
export function missingReplyPermission(account: CommentAccount): string | null {
  const permission = REPLY_PERMISSION[account.platform];
  return REPLIERS[account.platform] ? lacking(account, permission) : permission;
}

/** The permission this account is missing to take a comment down, or null when it has what it needs. */
export const missingRemovalPermission = (account: CommentAccount): string | null => lacking(account, REMOVAL_PERMISSION[account.platform]);

/** What the network does when a comment is taken down. */
export const removalOf = (platform: SocialPlatform): SocialCommentRemoval => REMOVERS[platform].how;

/** Which networks this integration can answer on, and what the others would need. */
export const replyCapabilities = () =>
  SOCIAL_PLATFORMS.map((platform) => {
    const can = REPLIERS[platform] !== null;
    return { platform, can_reply: can, missing_permission: can ? null : REPLY_PERMISSION[platform], max_length: REPLY_LIMIT[platform] };
  });

export function refuse(code: string, message: string, extensions: Record<string, unknown> = {}): never {
  throw new GraphQLError(message, { extensions: { code, ...extensions } });
}

/** A comment a person or the automation is about to act on. */
export interface CommentTarget {
  _id: unknown;
  account_id: string;
  platform: SocialPlatform;
  external_id: string;
  post_id: string;
  author_name?: string | null;
  author_handle?: string | null;
  text?: string | null;
  removed_at?: Date | null;
}

export async function loadComment(id: string): Promise<CommentTarget> {
  const comment = isValidObjectId(id) ? await SocialCommentModel.findById(id).lean<CommentTarget>() : null;
  return comment ?? refuse('NOT_FOUND', 'Comment not found');
}

/** The comment's account with its tokens, once `missing` says it holds the permission and it is still connected. */
export async function accountToActAs(
  comment: CommentTarget,
  missing: (account: CommentAccount) => string | null,
  doing: string
): Promise<{ account: AccountWithTokens; creds: SocialAppCredentials }> {
  const account = await SocialAccountModel.findById(comment.account_id).select('+access_token +refresh_token').lean<AccountWithTokens>();
  if (!account) refuse('NOT_FOUND', 'Social account not found');
  const permission = missing(account);
  if (permission) {
    refuse('NOT_CONFIGURED', `${doing} on ${account.platform} needs the ${permission} permission, which this connection does not have.`, {
      missing_permission: permission,
    });
  }
  if (account.status === 'EXPIRED') refuse('BAD_USER_INPUT', 'This account needs reconnecting in Social Accounts before it can do this.');
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) refuse('NOT_CONFIGURED', 'This network’s app is not set up yet — add it under Marketing › Settings › Integrations.');
  return { account, creds };
}

/** A send stuck longer than this (a crash mid-way) no longer blocks the next one. */
const LOCK_MS = 2 * 60_000;

/** Take the comment for one reply or one delete at a time; false when another is still going out. */
export async function lockComment(id: string): Promise<boolean> {
  const stale = new Date(Date.now() - LOCK_MS);
  const taken = await SocialCommentModel.updateOne(
    { _id: id, $or: [{ reply_lock_at: null }, { reply_lock_at: { $lt: stale } }] },
    { $set: { reply_lock_at: new Date() } }
  );
  return taken.modifiedCount > 0;
}

export const unlockComment = (id: string) => SocialCommentModel.updateOne({ _id: id }, { $set: { reply_lock_at: null } });

export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 500);

/** Who left the comment, for a run's name. */
export const commenter = (comment: CommentTarget): string => comment.author_name || comment.author_handle || 'a comment';
