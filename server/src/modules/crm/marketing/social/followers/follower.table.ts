import { combineFilters, runTableQuery, type TableQueryInput } from '@utils/table-query';
import { SocialAccountModel } from '../social.model';
import { profileUrl } from '../social.chat.leadNames';
import type { SocialPlatform } from '../social.types';
import { DM_LIMIT } from '../social.window';
import {
  SocialFollowerMessageModel,
  SocialFollowerModel,
  SocialFollowerReadModel,
  type SocialFollowerDoc,
  type SocialFollowerMessageDoc,
  type SocialFollowerReadDoc,
} from './follower.model';
import { reachAccounts, reachContext, reachNowFilter, reachOf, readyToMessage, type ReachContext } from './follower.reach';
import { readBlock, type ReadAccount } from './follower.read';
import { loadFollowerSettings } from './follower.settings';
import { FOLLOWER_TABLE, MESSAGE_TABLE, READ_TABLE } from './follower.config';
import { FOLLOWER_LIST_SOURCE } from './follower.types';

/** The Followers list, its two logs, and where each account's list stands, as the console reads them. */
const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : null);

/** The person's own page on their network; '' when the network gave nothing to build it from. */
export function followerUrl(person: Pick<SocialFollowerDoc, 'platform' | 'username' | 'external_id'>): string {
  const name = encodeURIComponent(person.username ?? '');
  if (person.platform === 'YOUTUBE') return person.external_id ? `https://www.youtube.com/channel/${encodeURIComponent(person.external_id)}` : '';
  if (!name) return '';
  const pages: Partial<Record<SocialPlatform, string>> = {
    THREADS: `https://www.threads.com/@${name}`,
    FACEBOOK: `https://www.facebook.com/${name}`,
    LINKEDIN: `https://www.linkedin.com/in/${name}`,
  };
  return pages[person.platform] ?? profileUrl(person.platform, person.username ?? '');
}

function pubFollower(doc: SocialFollowerDoc, ctx: ReachContext, names: ReadonlyMap<string, string>) {
  const reach = reachOf(doc, ctx);
  return {
    id: String(doc._id),
    account_id: doc.account_id,
    account_name: names.get(doc.account_id) ?? '',
    platform: doc.platform,
    external_id: doc.external_id ?? '',
    username: doc.username ?? '',
    name: doc.name ?? '',
    avatar_url: doc.avatar_url ?? '',
    profile_url: followerUrl(doc),
    followers_count: doc.followers_count ?? null,
    verified: Boolean(doc.verified),
    state: doc.state,
    sources: [...(doc.sources ?? [])],
    followed_at: iso(doc.followed_at),
    first_seen_at: iso(doc.first_seen_at),
    left_at: iso(doc.left_at),
    do_not_message: Boolean(doc.do_not_message),
    last_messaged_at: iso(doc.last_messaged_at),
    messages_sent: doc.messages_sent ?? 0,
    reach: reach.reach,
    reason: reach.reason,
    bulk_reason: reach.bulk,
    conversation_id: reach.conversation_id,
    window_state: reach.window_state,
    window_closes_at: iso(reach.window_closes_at),
    max_length: DM_LIMIT[doc.platform] ?? null,
  };
}

async function accountNames(ids: readonly string[]): Promise<Map<string, string>> {
  const accounts = await SocialAccountModel.find({ _id: { $in: [...new Set(ids)] } }).select('name handle').lean();
  return new Map(accounts.map((account) => [String(account._id), account.name || account.handle || '']));
}

async function published(docs: readonly SocialFollowerDoc[]) {
  const [ctx, names] = await Promise.all([reachContext(docs), accountNames(docs.map((doc) => doc.account_id))]);
  return docs.map((doc) => pubFollower(doc, ctx, names));
}

/** Followers only, unless the caller filters by state; people who never followed are never listed. */
function stateFilter(query: TableQueryInput | null | undefined): Record<string, unknown> {
  const asked = (query?.filters ?? []).some((filter) => filter.field === 'state');
  return { state: asked ? { $in: ['FOLLOWING', 'LEFT'] } : 'FOLLOWING' };
}

/** Matches nobody: what "can be messaged now" is when no account can send. */
const NOBODY = { _id: { $in: [] } };

export interface FollowersTableArgs {
  query?: TableQueryInput | null;
  platform?: SocialPlatform | null;
  /** Only those who can be messaged from here now. */
  reachable?: boolean | null;
}

export async function followersTable({ query, platform, reachable }: FollowersTableArgs) {
  const now = reachable ? (await reachNowFilter()) ?? NOBODY : {};
  const base = combineFilters(combineFilters(stateFilter(query), platform ? { platform } : {}), now);
  const { docs, total, page, page_size } = await runTableQuery<SocialFollowerDoc>(SocialFollowerModel, base, query, FOLLOWER_TABLE);
  return { rows: await published(docs), total, page, page_size };
}

export async function followerById(id: string) {
  const doc = await SocialFollowerModel.findById(id).lean<SocialFollowerDoc>();
  return doc ? (await published([doc]))[0] : null;
}

type MessageRow = SocialFollowerMessageDoc & { created_at?: Date };

function pubMessage(doc: MessageRow) {
  return {
    id: String(doc._id),
    batch_id: doc.batch_id || null,
    follower_id: doc.follower_id,
    account_id: doc.account_id,
    account_name: doc.account_name ?? '',
    platform: doc.platform,
    username: doc.username ?? '',
    name: doc.name ?? '',
    text: doc.text,
    way: doc.way,
    status: doc.status,
    reason: doc.reason ?? null,
    error: doc.error ?? '',
    conversation_id: doc.conversation_id || null,
    by_name: doc.by_name ?? '',
    created_at: iso(doc.created_at),
    due_at: iso(doc.due_at),
    finished_at: iso(doc.finished_at),
  };
}

export async function followerMessagesTable(query: TableQueryInput | null | undefined) {
  const { docs, total, page, page_size } = await runTableQuery<MessageRow>(SocialFollowerMessageModel, {}, query, MESSAGE_TABLE);
  return { rows: docs.map(pubMessage), total, page, page_size };
}

export async function followerMessage(id: string) {
  const doc = await SocialFollowerMessageModel.findById(id).lean<MessageRow>();
  return doc ? pubMessage(doc) : null;
}

function pubRead(doc: SocialFollowerReadDoc) {
  return {
    id: String(doc._id),
    account_id: doc.account_id,
    account_name: doc.account_name ?? '',
    platform: doc.platform,
    source: doc.source,
    status: doc.status,
    found: doc.found ?? 0,
    added: doc.added ?? 0,
    returned: doc.returned ?? 0,
    left: doc.left ?? 0,
    skipped: doc.skipped ?? 0,
    error: doc.error ?? '',
    file_name: doc.file_name ?? '',
    by_name: doc.by_name || null,
    started_at: iso(doc.started_at),
    finished_at: iso(doc.finished_at),
  };
}

export async function followerReadsTable(query: TableQueryInput | null | undefined) {
  const { docs, total, page, page_size } = await runTableQuery<SocialFollowerReadDoc>(SocialFollowerReadModel, {}, query, READ_TABLE);
  return { rows: docs.map(pubRead), total, page, page_size };
}

export async function followerRead(id: string) {
  const doc = await SocialFollowerReadModel.findById(id).lean<SocialFollowerReadDoc>();
  return doc ? pubRead(doc) : null;
}

const countBy = async (filter: Record<string, unknown>): Promise<Map<string, number>> => {
  const rows = await SocialFollowerModel.aggregate<{ _id: string; count: number }>([{ $match: filter }, { $group: { _id: '$account_id', count: { $sum: 1 } } }]);
  return new Map(rows.map((row) => [row._id, row.count]));
};

/** The latest reading of each account. */
async function latestReads(): Promise<Map<string, SocialFollowerReadDoc>> {
  const rows = await SocialFollowerReadModel.aggregate<{ _id: string; read: SocialFollowerReadDoc }>([
    { $sort: { account_id: 1, started_at: -1 } },
    { $group: { _id: '$account_id', read: { $first: '$$ROOT' } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.read]));
}

interface AccountRow extends ReadAccount {
  avatar_url?: string | null;
  followers?: number | null;
}

const MONTH_MS = 30 * 86_400_000;

/** Every connected account: how many follow it, how many of them are listed, and how its list is kept. */
export async function followerAccounts(now = Date.now()) {
  const reachable = await reachNowFilter(now);
  const [accounts, ready, listed, gone, messageable, reads, settings] = await Promise.all([
    SocialAccountModel.find({}).select('platform name handle avatar_url followers status scopes').sort({ platform: 1, name: 1 }).lean<AccountRow[]>(),
    reachAccounts(),
    countBy({ state: 'FOLLOWING' }),
    countBy({ state: 'LEFT', left_at: { $gte: new Date(now - MONTH_MS) } }),
    reachable ? countBy(reachable) : new Map<string, number>(),
    latestReads(),
    loadFollowerSettings(),
  ]);
  const sends = new Map(ready.map((account) => [String(account._id), readyToMessage(account)]));
  return accounts.map((account) => {
    const id = String(account._id);
    const { block, permission } = readBlock(account, settings);
    const read = reads.get(id);
    return {
      id,
      name: account.name || account.handle || '',
      handle: account.handle ?? '',
      avatar_url: account.avatar_url ?? '',
      platform: account.platform,
      followers: account.followers ?? 0,
      listed: listed.get(id) ?? 0,
      reachable: messageable.get(id) ?? 0,
      left_30_days: gone.get(id) ?? 0,
      list_source: FOLLOWER_LIST_SOURCE[account.platform],
      can_message: sends.get(id) ?? false,
      block,
      missing_permission: permission,
      reading: read?.status === 'RUNNING',
      last_read: read ? pubRead(read) : null,
    };
  });
}
