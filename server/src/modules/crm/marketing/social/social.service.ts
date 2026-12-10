import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { allUsersExist, ownerNamesOf } from '../userNames';
import {
  SocialAccountModel,
  SocialAccountSnapshotModel,
  SocialCommentModel,
  SocialPostModel,
} from './social.model';
import { CONNECTORS } from './providers';
import { missingRemovalPermission, missingReplyPermission, removalOf } from './social.comment.access';
import { providerReadiness, socialCredentials, socialRedirectUri } from './social.credentials';
import { readConnectState, startConnect } from './social.oauth';
import { handleOf, syncSocialAccount, type AccountWithTokens } from './social.sync';
import { holdDiscovered } from './social.connect.pending';
import { tokenExpiresInDays } from './social.health';
import { loadSocialSettings } from './social.settings';
import { SocialFollowerModel } from './followers/follower.model';
import { loadFollowerSettings } from './followers/follower.settings';
import { isWindowed, missingDmPermission } from './social.window';
import { analyzePendingComments } from './social.ai';
import { sentimentCounts, socialAnalytics } from './social.analytics';
import { accountAverage, analyzePost, periodInsights } from './social.insights';

/** The latest comments the post detail lists under the post. */
const RECENT_COMMENTS = 20;
import type { SocialConnectReturn, SocialProvider, SocialReviewStatus } from './social.types';

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : null);


function notFound(what: string): never {
  throw new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const POST_TABLE: TableEntityConfig = {
  searchFields: ['text'],
  sortFields: {
    published_at: 'published_at',
    likes: 'likes',
    comments: 'comments',
    shares: 'shares',
    views: 'views',
    engagement: 'engagement',
    ai_score: 'ai_analysis.score',
  },
  filterFields: {
    account_id: { type: 'enum' },
    platform: { type: 'enum' },
    published_at: { type: 'date' },
    likes: { type: 'number' },
    comments: { type: 'number' },
    engagement: { type: 'number' },
  },
  defaultSort: { published_at: -1 },
};

const COMMENT_TABLE: TableEntityConfig = {
  searchFields: ['text', 'author_name', 'author_handle'],
  sortFields: { published_at: 'published_at', likes: 'likes' },
  filterFields: {
    account_id: { type: 'enum' },
    platform: { type: 'enum' },
    ai_status: { type: 'enum' },
    ai_sentiment: { type: 'enum' },
    ai_severity: { type: 'enum' },
    review_status: { type: 'enum' },
    published_at: { type: 'date' },
    // The post detail's own comment list.
    post_id: { type: 'enum' },
  },
  defaultSort: { published_at: -1 },
};

const idOrNull = (value: unknown) => (value ? String(value) : null);

const pubAccount = (o: any, flaggedOpen: number, ownerNames: Map<string, string>) => {
  const ownerId = idOrNull(o.owner_user_id);
  return {
    id: String(o._id),
    provider: o.provider,
    platform: o.platform,
    name: o.name ?? '',
    handle: o.handle ?? '',
    avatar_url: o.avatar_url ?? '',
    profile_url: o.profile_url ?? '',
    followers: o.followers ?? 0,
    bio: o.bio ?? '',
    website: o.website ?? '',
    following: typeof o.following === 'number' ? o.following : null,
    media_count: typeof o.media_count === 'number' ? o.media_count : null,
    status: o.status,
    last_error: o.last_error ?? '',
    last_synced_at: iso(o.last_synced_at),
    token_expires_at: iso(o.token_expires_at),
    token_expires_in_days: tokenExpiresInDays(o.token_expires_at ?? null),
    created_at: iso(o.created_at),
    flagged_open: flaggedOpen,
    owner_user_id: ownerId,
    owner_name: ownerId ? ownerNames.get(ownerId) ?? null : null,
    team_user_ids: ((o.team_user_ids ?? []) as unknown[]).map(String),
    health_checked_at: iso(o.health_checked_at),
    health_ok: typeof o.health_ok === 'boolean' ? o.health_ok : null,
    health_message: o.health_message ?? '',
    // Comments: what the Inbox and its automation may do on this account.
    comment_reply_missing_permission: missingReplyPermission(o),
    comment_removal_missing_permission: missingRemovalPermission(o),
    comment_removal: removalOf(o.platform),
    // Messaging: what the Accounts card warns about (Reconnect to enable messaging).
    messaging_missing_permission: isWindowed(o.platform) ? missingDmPermission(o) : null,
    dm_error: o.dm_error ?? '',
    webhook_error: o.webhook_error ?? '',
    webhook_subscribed_at: iso(o.webhook_subscribed_at),
    webhook_fields: o.webhook_fields ?? [],
    // The app it was connected through; null for one connected through the default before apps could be chosen.
    app_id: idOrNull(o.env_entry_id),
  };
};

export interface AccountFacts {
  name: string;
  followers: number;
}

/** Each account's name and audience, for the rows that point at it. */
async function accountFacts(ids: string[]): Promise<Map<string, AccountFacts>> {
  const accounts = await SocialAccountModel.find({ _id: { $in: [...new Set(ids)] } }).select('name followers').lean();
  return new Map(accounts.map((account) => [String(account._id), { name: account.name ?? '', followers: account.followers ?? 0 }]));
}

/** Comments marked FLAGGED that nobody has reviewed yet, per account. */
async function flaggedOpenByAccount(): Promise<Map<string, number>> {
  const rows = await SocialCommentModel.aggregate<{ _id: string; open: number }>([
    { $match: { ai_status: 'FLAGGED', review_status: 'OPEN' } },
    { $group: { _id: '$account_id', open: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.open]));
}

const pubAnalysis = (a: any) =>
  a
    ? {
        score: a.score ?? 0,
        summary: a.summary ?? '',
        strengths: a.strengths ?? [],
        improvements: a.improvements ?? [],
        next_idea: a.next_idea ?? '',
        analyzed_at: iso(a.analyzed_at),
      }
    : null;

/** Engagement as a share of the account's followers, to two decimals. */
const rateOf = (engagement: number, followers: number) =>
  followers > 0 ? Math.round((engagement / followers) * 10_000) / 100 : 0;

export const pubPost = (o: any, accounts: Map<string, AccountFacts>) => {
  const account = accounts.get(o.account_id);
  return {
    id: String(o._id),
    account_id: o.account_id,
    account_name: account?.name ?? '',
    platform: o.platform,
    text: o.text ?? '',
    media_url: o.media_url ?? '',
    permalink: o.permalink ?? '',
    published_at: iso(o.published_at),
    likes: o.likes ?? 0,
    comments: o.comments ?? 0,
    shares: o.shares ?? 0,
    views: o.views ?? null,
    engagement: o.engagement ?? 0,
    engagement_rate: rateOf(o.engagement ?? 0, account?.followers ?? 0),
    ai_score: o.ai_analysis?.score ?? null,
    ai_analysis: pubAnalysis(o.ai_analysis),
  };
};

interface StoredReply {
  at?: unknown;
  by_user_id?: string | null;
  by_name?: string | null;
  text?: string | null;
  external_id?: string | null;
  ok?: boolean | null;
  error?: string | null;
}

interface StoredAutomation {
  action?: string | null;
  state?: string | null;
  reason?: string | null;
  text?: string | null;
  error?: string | null;
  run_id?: string | null;
  decided_at?: unknown;
  due_at?: unknown;
  started_at?: unknown;
  finished_at?: unknown;
}

const pubReply = (r: StoredReply) => ({
  at: iso(r.at),
  by_user_id: r.by_user_id ?? '',
  by_name: r.by_name ?? '',
  text: r.text ?? '',
  external_id: r.external_id ?? '',
  ok: !!r.ok,
  error: r.error ?? '',
});

/** The Inbox status the comment holds; a loaded (not lean) document fills a missing one with the schema default, which is not a status anybody set. */
const storedStatus = (o: { status?: string | null; $isDefault?: (path: string) => boolean }): string | null | undefined =>
  o.$isDefault?.('status') ? undefined : o.status;

/** The automation's record on a comment, for the API; null until it looked. */
export const pubAutomation = (a: StoredAutomation | null | undefined) =>
  a?.state
    ? {
        action: a.action ?? 'NONE',
        state: a.state,
        reason: a.reason,
        text: a.text ?? '',
        error: a.error ?? '',
        due_at: a.state === 'SCHEDULED' ? iso(a.due_at) : null,
        at: iso(a.finished_at ?? a.started_at ?? a.decided_at),
        run_id: a.state === 'AWAITING_APPROVAL' ? a.run_id || null : null,
      }
    : null;

/** A comment for the API; `people` names whoever it is assigned to (the Inbox), and is empty elsewhere. */
export const pubComment = (
  o: any,
  accounts: Map<string, AccountFacts>,
  posts: Map<string, { text: string; permalink: string }>,
  people: Map<string, string> = new Map()
) => ({
  id: String(o._id),
  account_id: o.account_id,
  account_name: accounts.get(o.account_id)?.name ?? '',
  platform: o.platform,
  post_id: o.post_id,
  post_text: posts.get(o.post_id)?.text ?? '',
  post_permalink: posts.get(o.post_id)?.permalink ?? '',
  permalink: o.permalink ?? '',
  author_name: o.author_name ?? '',
  author_handle: o.author_handle ?? '',
  text: o.text ?? '',
  published_at: iso(o.published_at),
  likes: o.likes ?? 0,
  ai_status: o.ai_status,
  ai_sentiment: o.ai_sentiment ?? null,
  ai_categories: o.ai_categories ?? [],
  ai_severity: o.ai_severity ?? null,
  ai_reason: o.ai_reason ?? '',
  ai_analyzed_at: iso(o.ai_analyzed_at),
  review_status: o.review_status,
  reviewed_at: iso(o.reviewed_at),
  // A comment stored before the Inbox existed reads as its review said until the boot move fills it.
  status: storedStatus(o) ?? (o.review_status === 'REVIEWED' ? 'DONE' : 'OPEN'),
  assigned_user_id: idOrNull(o.assigned_user_id),
  assigned_name: o.assigned_user_id ? people.get(String(o.assigned_user_id)) ?? null : null,
  replies: ((o.replies ?? []) as StoredReply[]).map(pubReply),
  last_activity_at: iso(o.last_activity_at),
  removed_at: iso(o.removed_at),
  removed_how: o.removed_how ?? null,
  removed_by_name: o.removed_by_name ?? '',
  automation: pubAutomation(o.automation),
});

/** What a page of comments points at — accounts, posts and assignees — in one lookup each. */
export async function commentContext(docs: any[]) {
  const [names, posts, people] = await Promise.all([
    accountFacts(docs.map((doc) => doc.account_id)),
    SocialPostModel.find({ _id: { $in: [...new Set(docs.map((doc) => doc.post_id))] } })
      .select('text permalink')
      .lean(),
    ownerNamesOf(docs.map((doc) => ({ owner_user_id: doc.assigned_user_id }))),
  ]);
  const postMap = new Map(posts.map((post) => [String(post._id), { text: post.text ?? '', permalink: post.permalink ?? '' }]));
  return { names, posts: postMap, people };
}

async function account(id: string) {
  const doc = await SocialAccountModel.findById(id).lean();
  if (!doc) notFound('Social account');
  const [open, owners] = await Promise.all([
    SocialCommentModel.countDocuments({ account_id: id, ai_status: 'FLAGGED', review_status: 'OPEN' }),
    ownerNamesOf([doc]),
  ]);
  return pubAccount(doc, open, owners);
}

/**
 * Tell the network to forget the token, before the row goes. Best effort: a
 * network that refuses (or has no revoke endpoint) is logged, and the account
 * is removed here regardless — the marketer asked for it gone.
 */
async function revokeAtNetwork(doc: AccountWithTokens): Promise<void> {
  const connector = CONNECTORS[doc.provider];
  if (!connector.revoke) return;
  try {
    const creds = await socialCredentials(doc.provider, doc.env_entry_id);
    if (!creds) return;
    await connector.revoke(handleOf(doc), creds);
  } catch (error) {
    logs.server.warn('social-accounts', 'revoke', { error, account_id: String(doc._id), msg: 'token revoke refused; removing the account anyway' });
  }
}

export const socialService = {
  providers: providerReadiness,

  async accounts() {
    const [docs, flagged] = await Promise.all([
      SocialAccountModel.find().sort({ platform: 1, name: 1 }).lean(),
      flaggedOpenByAccount(),
    ]);
    const owners = await ownerNamesOf(docs);
    return docs.map((doc) => pubAccount(doc, flagged.get(String(doc._id)) ?? 0, owners));
  },

  /** Who answers for the account. Both lists are checked against real users: an owner who does not exist gets no reminder. */
  async setOwner(id: string, ownerUserId: string | null | undefined, teamUserIds: string[] | null | undefined) {
    const owner = ownerUserId?.trim() || null;
    const team = [...new Set((teamUserIds ?? []).map((userId) => userId.trim()).filter(Boolean))];
    if (owner && !(await allUsersExist([owner]))) badInput('The owner is not a known user');
    if (!(await allUsersExist(team))) badInput('A team member is not a known user');
    const updated = await SocialAccountModel.updateOne({ _id: id }, { $set: { owner_user_id: owner, team_user_ids: team } });
    if (updated.matchedCount === 0) notFound('Social account');
    return account(id);
  },

  /** The one callback URL every network's app registers — shown on the settings page beside each app. */
  redirectUri: socialRedirectUri,

  /**
   * The provider's consent screen, for the button the marketer just pressed.
   * `appId` picks which of the network's apps to connect through (several can
   * be set up); without one it is the default app, as before. `reconnect`
   * asks again for permissions once declined and refreshes the accounts
   * already connected (social.connect.pending.ts).
   */
  async connectUrl(provider: SocialProvider, userId: string, returnTo: SocialConnectReturn, appId?: string | null, reconnect = false): Promise<string> {
    const app = appId?.trim() ?? '';
    const creds = await socialCredentials(provider, app);
    if (!creds) {
      const message = app
        ? 'That app is no longer set up for this network (removed, switched off or missing its keys) — check it under Marketing › Settings › Integrations.'
        : 'This network is not set up yet — add its app under Marketing › Settings › Integrations.';
      throw new GraphQLError(message, { extensions: { code: 'SOCIAL_APP_NOT_CONFIGURED' } });
    }
    const { state, challenge } = startConnect(provider, userId, returnTo, app, reconnect);
    const [{ x_direct_messages: directMessages }, { x_followers: followers }] = await Promise.all([loadSocialSettings(), loadFollowerSettings()]);
    return CONNECTORS[provider].authorizeUrl({ creds, state, challenge, reauth: reconnect, directMessages, followers });
  },

  /**
   * The callback's half: trade the code and hold everything the grant reached
   * (every Page and its Instagram account on Meta, every channel or profile
   * elsewhere) for the marketer to tick on the Accounts page. Nothing becomes
   * an account until they choose (social.connect.pending.ts), and a grant that
   * found nothing is shown there with its likely causes, not thrown.
   */
  async completeConnect(code: string, state: string): Promise<{ provider: SocialProvider; count: number; pending_id: string }> {
    const parsed = readConnectState(state);
    if (!parsed) throw new Error('This connect link has expired or did not start here. Press Connect again.');
    const creds = await socialCredentials(parsed.provider, parsed.appId);
    if (!creds) throw new Error('This network is not set up yet — add its app under Marketing › Settings › Integrations.');
    const found = await CONNECTORS[parsed.provider].connect({ code, creds, verifier: parsed.verifier });
    return { provider: parsed.provider, count: found.length, pending_id: await holdDiscovered(parsed, found) };
  },

  async sync(id: string) {
    const exists = await SocialAccountModel.exists({ _id: id });
    if (!exists) notFound('Social account');
    await syncSocialAccount(id);
    return account(id);
  },

  /** Removes the account with everything read from it; the tokens go with the row, and the network is told to forget them. */
  async disconnect(id: string): Promise<boolean> {
    const doc = await SocialAccountModel.findById(id).select('+access_token +refresh_token').lean<AccountWithTokens>();
    if (!doc) notFound('Social account');
    await revokeAtNetwork(doc);
    const removed = await SocialAccountModel.deleteOne({ _id: id });
    if (removed.deletedCount === 0) notFound('Social account');
    await Promise.all([
      SocialPostModel.deleteMany({ account_id: id }),
      SocialCommentModel.deleteMany({ account_id: id }),
      SocialAccountSnapshotModel.deleteMany({ account_id: id }),
      SocialFollowerModel.deleteMany({ account_id: id }),
    ]);
    return true;
  },

  analyze: () => analyzePendingComments(),

  analytics: socialAnalytics,

  async postsTable(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<any>(SocialPostModel, {}, input, POST_TABLE);
    const accounts = await accountFacts(docs.map((doc) => doc.account_id));
    return { rows: docs.map((doc) => pubPost(doc, accounts)), total, page, page_size };
  },

  /** One post with what it is judged against: the account's usual numbers and how its comments read. */
  async postDetail(id: string) {
    const doc = isValidObjectId(id) ? await SocialPostModel.findById(id).lean<any>() : null;
    if (!doc) notFound('Post');
    const [accounts, average, sentiment, comments] = await Promise.all([
      accountFacts([doc.account_id]),
      accountAverage(doc),
      sentimentCounts({ post_id: id }),
      SocialCommentModel.find({ post_id: id }).sort({ published_at: -1 }).limit(RECENT_COMMENTS).lean(),
    ]);
    const context = await commentContext(comments);
    return {
      post: pubPost(doc, accounts),
      average,
      sentiment,
      recent_comments: comments.map((comment) => pubComment(comment, context.names, context.posts)),
    };
  },

  /** Ask the AI about the post, then hand the refreshed detail back. */
  async analyzePost(id: string) {
    await analyzePost(id);
    return socialService.postDetail(id);
  },

  insights: periodInsights,

  async commentsTable(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<any>(SocialCommentModel, {}, input, COMMENT_TABLE);
    const { names, posts } = await commentContext(docs);
    return { rows: docs.map((doc) => pubComment(doc, names, posts)), total, page, page_size };
  },

  async review(id: string, status: SocialReviewStatus, userId: string) {
    const reviewed = status === 'REVIEWED';
    const doc = await SocialCommentModel.findByIdAndUpdate(
      id,
      {
        $set: {
          review_status: status,
          reviewed_by: reviewed ? userId : null,
          reviewed_at: reviewed ? new Date() : null,
          // The Inbox follows: reviewed here is dealt with there, reopened is open again.
          status: reviewed ? 'DONE' : 'OPEN',
          last_activity_at: new Date(),
        },
      },
      { returnDocument: 'after' }
    ).lean();
    if (!doc) notFound('Comment');
    const { names, posts } = await commentContext([doc]);
    return pubComment(doc, names, posts);
  },
};
