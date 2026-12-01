import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { logs } from '@observability/log';
import { isSocialHandle } from '@utils/social-handle';
import { SocialAccountModel } from '../social.model';
import { FOLLOWER_FILE_LIMITS } from './follower.config';
import { closeRead, openRead, type ReadAccount } from './follower.read';
import { markLeft, oncePerPerson, storeFollowers } from './follower.store';
import type { FoundFollower } from './follower.types';

/**
 * Followers from a file: the list a network gives the account's owner to
 * download (Instagram's "Followers and following"), or any list of usernames.
 * The console reads the file; what arrives here is its lines, each checked
 * again. A line without a username a profile can have is left out and counted.
 * Only a file said to be the whole list, every line of it usable, says who left.
 */
const rowInput = z
  .object({
    username: z.string().max(FOLLOWER_FILE_LIMITS.username * 2),
    name: z.string().max(FOLLOWER_FILE_LIMITS.name * 2).nullish(),
    followed_at: z.string().max(40).nullish(),
  })
  .strict();

export const followerFileInput = z
  .object({
    account_id: z.string().trim().min(1),
    file_name: z.string().trim().max(FOLLOWER_FILE_LIMITS.fileName).nullish(),
    whole_list: z.boolean(),
    rows: z.array(rowInput).min(1).max(FOLLOWER_FILE_LIMITS.rows),
  })
  .strict();

type FileRow = z.infer<typeof rowInput>;

function refuse(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

/** When they followed: a date that has been, or nothing. */
function followedAt(value: string | null | undefined, now: number): Date | null {
  const at = value ? new Date(value) : null;
  return at && Number.isFinite(at.getTime()) && at.getTime() <= now ? at : null;
}

/** One line as a follower, or null when its username is none. */
function followerOf(row: FileRow, now: number): FoundFollower | null {
  const raw = row.username.trim();
  const username = raw.startsWith('@') ? raw.slice(1) : raw;
  if (!isSocialHandle(username)) return null;
  return {
    external_id: '',
    username,
    name: (row.name ?? '').trim().slice(0, FOLLOWER_FILE_LIMITS.name),
    avatar_url: '',
    followers_count: null,
    verified: false,
    receives_dm: null,
    followed_at: followedAt(row.followed_at, now),
  };
}

/** Put the file's people on the account's list. Resolves to the id of its row in the List updates log. */
export async function importFollowers(input: unknown, user: { id: string; email?: string | null }, now = new Date()): Promise<string> {
  const parsed = followerFileInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    refuse('BAD_USER_INPUT', `${issue.path.join('.') || 'file'}: ${issue.message}`);
  }
  const { account_id: accountId, rows, whole_list: wholeList, file_name: fileName } = parsed.data;
  const account = isValidObjectId(accountId) ? await SocialAccountModel.findById(accountId).select('platform name handle status scopes').lean<ReadAccount>() : null;
  if (!account) refuse('NOT_FOUND', 'Social account not found');
  if (account.platform === 'YOUTUBE') refuse('NOT_SUPPORTED', 'YouTube lists its own subscribers. Update its list instead.');
  const usable = rows.flatMap((row) => followerOf(row, now.getTime()) ?? []);
  if (usable.length === 0) refuse('BAD_USER_INPUT', 'rows: no line of this file has a username.');
  const skipped = rows.length - usable.length;
  const people = oncePerPerson(usable);
  const readId = await openRead({ account, source: 'FILE', user, file_name: fileName ?? '' }, now);
  try {
    const stored = await storeFollowers({ id: accountId, platform: account.platform }, people, 'FILE', now);
    // A line left out may be somebody on the list: nobody is taken to have left then.
    const complete = wholeList && skipped === 0;
    const left = complete ? await markLeft(accountId, now) : 0;
    await closeRead(readId, { found: people.length, ...stored, left, skipped, complete });
  } catch (error) {
    await closeRead(readId, { error: 'The file could not be saved.' });
    throw error;
  }
  logs.server.info('social-followers', 'import', { account_id: accountId, by: user.id, people: people.length, skipped });
  return readId;
}
