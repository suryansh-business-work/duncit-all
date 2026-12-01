import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { userActor } from '../../runs/marketingRun.service';
import { READERS } from '../providers';
import { instagramFollow, xFollowers, youtubeSubscribers, type FollowerList } from '../providers/followers';
import { SocialApiError } from '../providers/http';
import { X_FOLLOWERS_SCOPE } from '../providers/x';
import { SocialConversationModel } from '../social.conversation.model';
import { socialCredentials } from '../social.credentials';
import { messagingAccount, sendFailure } from '../social.dm.send';
import { SocialAccountModel } from '../social.model';
import { freshHandle, type AccountWithTokens } from '../social.sync';
import type { SocialAccountStatus, SocialAppCredentials, SocialPlatform } from '../social.types';
import { missingDmPermission } from '../social.window';
import { SocialFollowerModel, SocialFollowerReadModel } from './follower.model';
import { loadFollowerSettings, type FollowerSettings } from './follower.settings';
import { markLeft, storeFollowers, storeNotFollowing } from './follower.store';
import { FOLLOWER_LIST_SOURCE, type FollowerBlock, type FollowerSource } from './follower.types';

/**
 * Reading who follows an account: X's and YouTube's own lists, and on Instagram
 * the people who wrote to it, asked about one by one. Each reading is a row of
 * the List updates log, whoever started it, and an account is read by one at a
 * time. Nobody is taken to have left unless the network gave the whole list.
 */
const COMPONENT = 'social-followers';
/** Instagram is asked about at most this many people a reading, those who wrote last first. */
const CHATS_PER_READ = 100;
/** A reading a crash cut short stops holding the account after this long. */
const STUCK_MS = 30 * 60_000;
const HOUR_MS = 3_600_000;
const DUPLICATE_KEY = 11000;

export interface ReadAccount {
  _id: unknown;
  platform: SocialPlatform;
  name?: string | null;
  handle?: string | null;
  status: SocialAccountStatus;
  scopes?: string[] | null;
}

export interface ReadBlock {
  block: FollowerBlock | null;
  /** The permission to grant when the block is NEEDS_PERMISSION. */
  permission: string | null;
}

const blocked = (block: FollowerBlock | null, permission: string | null = null): ReadBlock => ({ block, permission });

const switchedOff = (platform: SocialPlatform, settings: FollowerSettings): boolean =>
  (platform === 'X' && !settings.x_followers) || (platform === 'INSTAGRAM' && !settings.check_chats);

/** The permission reading needs that this account lacks. */
function missingToRead(account: ReadAccount): string | null {
  if (account.platform === 'X') return (account.scopes ?? []).includes(X_FOLLOWERS_SCOPE) ? null : X_FOLLOWERS_SCOPE;
  return account.platform === 'INSTAGRAM' ? missingDmPermission(account) : null;
}

/** Why the account's list cannot be read now, or no block. */
export function readBlock(account: ReadAccount, settings: FollowerSettings): ReadBlock {
  if (FOLLOWER_LIST_SOURCE[account.platform] === 'FILE') return blocked('FILE_ONLY');
  if (switchedOff(account.platform, settings)) return blocked('SWITCHED_OFF');
  if (account.status === 'EXPIRED') return blocked('RECONNECT');
  const permission = missingToRead(account);
  return permission ? blocked('NEEDS_PERMISSION', permission) : blocked(null);
}

const BLOCK_WORDS: Readonly<Record<FollowerBlock, string>> = {
  FILE_ONLY: 'This network gives no list of followers. Add them from a file.',
  SWITCHED_OFF: 'Reading this network’s followers is off in Followers › Settings.',
  NEEDS_PERMISSION: 'Reading followers needs a permission this account was connected without. Reconnect the account to grant it.',
  RECONNECT: 'This account needs reconnecting in Social Accounts first.',
};

function refuse(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

export const accountName = (account: Pick<ReadAccount, 'name' | 'handle'>): string => account.name || account.handle || '';

export interface ReadStart {
  account: ReadAccount;
  source: FollowerSource;
  user: { id: string; email?: string | null } | null;
  file_name?: string;
}

/** A row of the log for a reading that starts now, or a refusal when one of the account is running. */
export async function openRead({ account, source, user, file_name }: ReadStart, now = new Date()): Promise<string> {
  const accountId = String(account._id);
  await SocialFollowerReadModel.updateMany(
    { account_id: accountId, status: 'RUNNING', started_at: { $lt: new Date(now.getTime() - STUCK_MS) } },
    { $set: { status: 'FAILED', error: 'The server stopped before this finished.', finished_at: now } }
  );
  const actor = user ? await userActor(user) : null;
  try {
    const row = await SocialFollowerReadModel.create({
      account_id: accountId,
      platform: account.platform,
      account_name: accountName(account),
      source,
      status: 'RUNNING',
      file_name: file_name ?? '',
      by_user_id: actor?.id ?? '',
      by_name: actor?.name ?? '',
      started_at: now,
    });
    return String(row._id);
  } catch (error) {
    if ((error as { code?: number } | null)?.code !== DUPLICATE_KEY) throw error;
    return refuse('CONFLICT', 'This account’s followers are being updated already.');
  }
}

export interface ReadResult {
  found: number;
  added: number;
  returned: number;
  left: number;
  skipped: number;
  /** The whole list was read. */
  complete: boolean;
}

/** Close the log's row, whichever way the reading ended. */
export async function closeRead(readId: string, result: ReadResult | { error: string }): Promise<void> {
  const ended =
    'error' in result
      ? { status: 'FAILED', error: result.error.slice(0, 500) }
      : { status: result.complete ? 'DONE' : 'PARTIAL', found: result.found, added: result.added, returned: result.returned, left: result.left, skipped: result.skipped };
  await SocialFollowerReadModel.updateOne({ _id: readId }, { $set: { ...ended, finished_at: new Date() } });
}

/** The account with its tokens and its app, as a reader needs it. */
async function withTokens(accountId: string): Promise<{ account: AccountWithTokens; creds: SocialAppCredentials }> {
  const account = await SocialAccountModel.findById(accountId).select('+access_token +refresh_token').lean<AccountWithTokens>();
  if (!account) refuse('NOT_FOUND', 'Social account not found');
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) refuse('NOT_CONFIGURED', 'This network’s app is not set up yet. Add it under Marketing › Settings › Integrations.');
  return { account, creds };
}

/** X's and YouTube's lists. */
async function readList(accountId: string, settings: FollowerSettings, at: Date): Promise<ReadResult> {
  const { account, creds } = await withTokens(accountId);
  const handle = await freshHandle(account, READERS[account.platform], creds);
  const list: FollowerList = account.platform === 'X' ? await xFollowers(handle, settings.x_read_limit) : await youtubeSubscribers(handle);
  const stored = await storeFollowers({ id: accountId, platform: account.platform }, list.found, 'NETWORK', at);
  const left = list.complete ? await markLeft(accountId, at) : 0;
  return { found: list.found.length, ...stored, left, skipped: 0, complete: list.complete };
}

/** The people who wrote to the account and were not asked about since `before`, those who wrote last first. */
async function peopleToAsk(accountId: string, before: Date): Promise<string[]> {
  const asked = await SocialFollowerModel.distinct('external_id', { account_id: accountId, checked_at: { $gte: before } });
  const chats = await SocialConversationModel.find({ account_id: accountId, last_inbound_at: { $ne: null }, 'participant.external_id': { $nin: asked } })
    .sort({ last_inbound_at: -1 })
    .limit(CHATS_PER_READ)
    .select('participant.external_id')
    .lean();
  return chats.map((chat) => chat.participant.external_id);
}

const NOTHING: ReadResult = { found: 0, added: 0, returned: 0, left: 0, skipped: 0, complete: true };
const add = (a: ReadResult, b: Partial<ReadResult>): ReadResult => ({
  found: a.found + (b.found ?? 0),
  added: a.added + (b.added ?? 0),
  returned: a.returned + (b.returned ?? 0),
  left: a.left + (b.left ?? 0),
  skipped: a.skipped + (b.skipped ?? 0),
  complete: a.complete,
});

/** Instagram: each person who wrote to the account, asked about by themselves. */
async function readChats(accountId: string, settings: FollowerSettings, at: Date): Promise<ReadResult> {
  const { account, creds } = await messagingAccount(accountId);
  const handle = await freshHandle(account, READERS[account.platform], creds);
  const ref = { id: accountId, platform: account.platform };
  const people = await peopleToAsk(accountId, new Date(at.getTime() - settings.read_every_hours * HOUR_MS));
  const asked = await inSequence(people, async (id): Promise<Partial<ReadResult>> => {
    try {
      const { person, follows } = await instagramFollow(handle, id, creds);
      if (follows === null) return { skipped: 1 };
      if (follows) return { found: 1, ...(await storeFollowers(ref, [person], 'CHAT', at)) };
      return { left: (await storeNotFollowing(ref, person, at)) ? 1 : 0 };
    } catch (error) {
      // A dead token fails every person alike; one person Instagram will not answer about is only skipped.
      if (error instanceof SocialApiError && error.expired) throw error;
      logs.server.warn(COMPONENT, 'instagramFollow', { error, account_id: accountId });
      return { skipped: 1 };
    }
  });
  return asked.reduce<ReadResult>((sum, one) => add(sum, one), NOTHING);
}

/** Why a reading failed, in words; a dead token marks the account for reconnecting. */
async function failureOf(accountId: string, error: unknown): Promise<string> {
  if (error instanceof GraphQLError) return error.message;
  const account = await SocialAccountModel.findById(accountId).lean<AccountWithTokens>();
  const reason = error instanceof SocialApiError && !error.expired ? error.message : null;
  return reason ?? (account ? sendFailure(account, error) : 'This account was disconnected.');
}

/** Read the list of an account whose row of the log is open. Never throws: a failure is on the row. */
export async function runRead(account: ReadAccount, readId: string, settings: FollowerSettings, at = new Date()): Promise<void> {
  const accountId = String(account._id);
  try {
    const result = account.platform === 'INSTAGRAM' ? await readChats(accountId, settings, at) : await readList(accountId, settings, at);
    await closeRead(readId, result);
  } catch (error) {
    logs.server.warn(COMPONENT, 'read', { error, account_id: accountId, msg: 'reading followers failed' });
    await closeRead(readId, { error: await failureOf(accountId, error) });
  }
}

const READ_FIELDS = 'platform name handle status scopes';

/** "Update list": the reading goes on after the answer, and its row of the log says how it ended. `done` settles with it. */
export async function startRead(accountId: string, user: { id: string; email?: string | null }): Promise<{ done: Promise<void> }> {
  const account = isValidObjectId(accountId) ? await SocialAccountModel.findById(accountId).select(READ_FIELDS).lean<ReadAccount>() : null;
  if (!account) refuse('NOT_FOUND', 'Social account not found');
  const settings = await loadFollowerSettings();
  const { block } = readBlock(account, settings);
  if (block) refuse(block === 'SWITCHED_OFF' ? 'BAD_USER_INPUT' : 'NOT_CONFIGURED', BLOCK_WORDS[block]);
  const readId = await openRead({ account, source: FOLLOWER_LIST_SOURCE[account.platform], user });
  logs.server.info(COMPONENT, 'startRead', { account_id: accountId, by: user.id });
  return { done: runRead(account, readId, settings) };
}

/** The scheduled pass: each account that can be read and was not for a while, one after another. */
export async function readDueAccounts(now = new Date()): Promise<number> {
  const settings = await loadFollowerSettings();
  if (!settings.auto_read) return 0;
  const since = new Date(now.getTime() - settings.read_every_hours * HOUR_MS);
  const [accounts, recent] = await Promise.all([
    SocialAccountModel.find({}).select(READ_FIELDS).lean<ReadAccount[]>(),
    // A file is not a reading of the network, so it never puts one off.
    SocialFollowerReadModel.distinct('account_id', { source: { $ne: 'FILE' }, started_at: { $gte: since } }),
  ]);
  const done = new Set(recent);
  const due = accounts.filter((account) => readBlock(account, settings).block === null && !done.has(String(account._id)));
  const read = await inSequence(due, async (account) => {
    try {
      const readId = await openRead({ account, source: FOLLOWER_LIST_SOURCE[account.platform], user: null }, now);
      await runRead(account, readId, settings, now);
      return 1;
    } catch (error) {
      logs.server.warn(COMPONENT, 'readDue', { error, account_id: String(account._id) });
      return 0;
    }
  });
  return read.reduce<number>((sum, one) => sum + one, 0);
}
