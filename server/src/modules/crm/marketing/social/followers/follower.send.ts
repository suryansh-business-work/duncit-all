import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { userActor } from '../../runs/marketingRun.service';
import { checkDmText } from '../social.chat.content';
import { assertFilled } from '../social.chat.blanks';
import { SocialConversationModel, SocialMessageModel } from '../social.conversation.model';
import { refuse, sendDirectMessage } from '../social.dm.send';
import { SocialAccountModel } from '../social.model';
import { SocialFollowerMessageModel, SocialFollowerModel, type SocialFollowerDoc, type SocialFollowerMessageDoc } from './follower.model';
import { reachContext, reachOf, type FollowerReachability } from './follower.reach';
import { loadFollowerSettings } from './follower.settings';
import { usernameKey, type FollowerReason } from './follower.types';

/**
 * A message to one follower, from the Followers list. What may be sent is
 * follower.reach.ts; the message itself goes through sendDirectMessage, so
 * Meta's window, the permission, the send lock, the tracked links and the run
 * in Activity are the same as in any chat. Each message is a row of the
 * Messages log, sent or refused, and so is one a person says they sent by hand.
 */
const COMPONENT = 'social-followers';
const DAY_MS = 86_400_000;
/** The longest message by hand: the longest any network takes. */
const BY_HAND_MAX = 10_000;

export interface Sender {
  id: string;
  email?: string | null;
}

/** Why a follower is not messaged from here, in words; what to do instead is the console's to say. */
const REASON_WORDS: Readonly<Record<FollowerReason, string>> = {
  READY: 'This follower can be messaged from here.',
  NEVER_WROTE: 'This network lets an account message only people who wrote to it first, and this person has not.',
  WINDOW_CLOSED: 'The messaging window is closed: this person last wrote too long ago.',
  ACCOUNT_NOT_READY: 'This account cannot send messages now. Check it in Social Accounts.',
  DMS_CLOSED: 'This person does not take direct messages from this account.',
  NO_ID: 'This person is known by username only. Update the list, then try again.',
  NO_API: 'This network has no direct messages here.',
  OPTED_OUT: 'This person asked not to be messaged.',
  DO_NOT_MESSAGE: 'This follower is marked Do not message.',
  LEFT: 'This person does not follow the account any more.',
};

export async function loadFollower(id: string): Promise<SocialFollowerDoc> {
  const follower = isValidObjectId(id) ? await SocialFollowerModel.findById(id).lean<SocialFollowerDoc>() : null;
  if (!follower) refuse('NOT_FOUND', 'Follower not found');
  return follower;
}

/** The person's first name, or their @username, or nothing. */
export function greetingOf(person: Pick<SocialFollowerDoc, 'name' | 'username'>): string {
  const first = (person.name ?? '').trim().split(/\s/)[0];
  return first || (person.username ? `@${usernameKey(person.username)}` : '');
}

/** `{name}` filled in, and gone with the space before it when the person has none. */
export function personalised(text: string, person: Pick<SocialFollowerDoc, 'name' | 'username'>): string {
  const name = greetingOf(person);
  return (name ? text.replaceAll('{name}', name) : text.replaceAll(' {name}', '').replaceAll('{name}', '')).trim();
}

export async function accountNameOf(accountId: string): Promise<string> {
  const account = await SocialAccountModel.findById(accountId).select('name handle').lean();
  return account?.name || account?.handle || '';
}

/** Messages the account sent (or is sending) from Followers in the last 24 hours; by hand is not from the account's API. */
export const sentToday = (accountId: string, now = Date.now()): Promise<number> =>
  SocialFollowerMessageModel.countDocuments({
    account_id: accountId,
    way: { $ne: 'BY_HAND' },
    status: { $in: ['SENDING', 'SENT'] },
    started_at: { $gt: new Date(now - DAY_MS) },
  }).exec();

/** The chat a message goes into, and whether it was made for it. On X a follower may be written to first. */
async function chatFor(follower: SocialFollowerDoc, reach: FollowerReachability): Promise<{ id: string; made: boolean }> {
  if (reach.conversation_id) return { id: reach.conversation_id, made: false };
  const chat = await SocialConversationModel.findOneAndUpdate(
    { account_id: follower.account_id, 'participant.external_id': follower.external_id },
    {
      $setOnInsert: {
        platform: follower.platform,
        participant: { external_id: follower.external_id, username: follower.username ?? '', name: follower.name ?? '', avatar_url: follower.avatar_url ?? '' },
        status: 'DONE',
      },
    },
    { upsert: true, returnDocument: 'after', projection: { _id: 1 } }
  ).lean();
  return { id: String(chat?._id), made: true };
}

/** A chat made for a message that never went in is taken away again; one that kept the refused message stays. Resolves to the chat left. */
async function chatLeft(chat: { id: string; made: boolean }): Promise<string> {
  if (!chat.made || (await SocialMessageModel.exists({ conversation_id: chat.id }))) return chat.id;
  await SocialConversationModel.deleteOne({ _id: chat.id, last_message_at: null });
  return '';
}

const reasonText = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 500);

/**
 * Send one logged message and say on its row how it went. `automation` marks a
 * message of a send to several: held to the same rules as any automated one.
 * Resolves to the error when it did not go.
 */
export async function deliver(
  row: Pick<SocialFollowerMessageDoc, '_id' | 'text' | 'by_user_id' | 'batch_id'>,
  follower: SocialFollowerDoc,
  reach: FollowerReachability,
  sender: Sender
): Promise<unknown> {
  const chat = await chatFor(follower, reach);
  const automation = row.batch_id ? { automation_rule_id: `FOLLOWERS:${row.batch_id}` } : {};
  try {
    await sendDirectMessage(chat.id, row.text, { user: sender, ...automation });
  } catch (error) {
    const left = await chatLeft(chat);
    await SocialFollowerMessageModel.updateOne(
      { _id: row._id },
      { $set: { status: 'FAILED', reason: 'REFUSED', error: reasonText(error), conversation_id: left, finished_at: new Date() } }
    );
    logs.server.warn(COMPONENT, 'deliver', { error, message_id: String(row._id), account_id: follower.account_id });
    return error;
  }
  const now = new Date();
  await SocialFollowerMessageModel.updateOne({ _id: row._id }, { $set: { status: 'SENT', conversation_id: chat.id, finished_at: now } });
  await SocialFollowerModel.updateOne({ _id: follower._id }, { $set: { last_messaged_at: now }, $inc: { messages_sent: 1 } });
  return null;
}

export interface FollowerMessageInput {
  follower_id: string;
  text: string;
  allow_placeholders?: boolean | null;
}

/** The fields of a log row that say who it was to. */
export const personOf = (follower: SocialFollowerDoc, accountName: string) => ({
  follower_id: String(follower._id),
  account_id: follower.account_id,
  platform: follower.platform,
  account_name: accountName,
  username: follower.username ?? '',
  name: follower.name ?? '',
});

/** Send one message to one follower now. Resolves to its row in the log; a refusal is thrown with the reason. */
export async function messageFollower(input: FollowerMessageInput, user: Sender): Promise<string> {
  const follower = await loadFollower(input.follower_id);
  const text = personalised(input.text, follower);
  assertFilled(text, input.allow_placeholders);
  const reach = reachOf(follower, await reachContext([follower]));
  if (reach.reach !== 'NOW') refuse('NOT_ALLOWED', REASON_WORDS[reach.reason]);
  checkDmText(text, follower.platform);
  const { account_daily_limit: limit } = await loadFollowerSettings();
  if ((await sentToday(follower.account_id)) >= limit) refuse('LIMIT_REACHED', `This account has sent its ${limit} messages of the last 24 hours from Followers.`);
  const [actor, accountName] = await Promise.all([userActor(user), accountNameOf(follower.account_id)]);
  const now = new Date();
  const row = await SocialFollowerMessageModel.create({
    ...personOf(follower, accountName),
    text,
    way: 'DIRECT',
    status: 'SENDING',
    by_user_id: user.id,
    by_name: actor.name ?? '',
    due_at: now,
    started_at: now,
  });
  const error = await deliver(row, follower, reach, user);
  if (error) throw error instanceof GraphQLError ? error : new GraphQLError('The message was not sent.', { extensions: { code: 'SEND_FAILED' } });
  return String(row._id);
}

/** Somebody sent it by hand in the network's own app: only the log, for a follower who can only be written to that way. */
export async function recordByHand(input: FollowerMessageInput, user: Sender): Promise<string> {
  const follower = await loadFollower(input.follower_id);
  const reach = reachOf(follower, await reachContext([follower]));
  if (reach.reach === 'NONE') refuse('NOT_ALLOWED', REASON_WORDS[reach.reason]);
  const text = personalised(input.text, follower);
  assertFilled(text, input.allow_placeholders);
  if (!text) refuse('BAD_USER_INPUT', 'Write the message first.');
  if ([...text].length > BY_HAND_MAX) refuse('BAD_USER_INPUT', `A message is at most ${BY_HAND_MAX} characters.`);
  const [actor, accountName] = await Promise.all([userActor(user), accountNameOf(follower.account_id)]);
  const now = new Date();
  const row = await SocialFollowerMessageModel.create({
    ...personOf(follower, accountName),
    text,
    way: 'BY_HAND',
    status: 'SENT',
    conversation_id: reach.conversation_id ?? '',
    by_user_id: user.id,
    by_name: actor.name ?? '',
    due_at: now,
    started_at: now,
    finished_at: now,
  });
  await SocialFollowerModel.updateOne({ _id: follower._id }, { $set: { last_messaged_at: now }, $inc: { messages_sent: 1 } });
  return String(row._id);
}

/** The most followers marked in one go. */
export const DO_NOT_MESSAGE_MAX = 200;

export interface DoNotMessageInput {
  ids: readonly string[];
  value: boolean;
}

/** Mark followers "Do not message", or take the mark off. Resolves to how many changed. */
export async function setDoNotMessage({ ids, value }: DoNotMessageInput, user: Sender): Promise<number> {
  const unique = [...new Set(ids)];
  if (unique.length === 0 || unique.length > DO_NOT_MESSAGE_MAX) refuse('BAD_USER_INPUT', `ids: choose between 1 and ${DO_NOT_MESSAGE_MAX} followers.`);
  if (!unique.every((id) => isValidObjectId(id))) refuse('BAD_USER_INPUT', 'ids: a follower is not known.');
  const changed = await SocialFollowerModel.updateMany(
    { _id: { $in: unique }, do_not_message: { $ne: value } },
    { $set: { do_not_message: value, do_not_message_by: value ? user.id : '' } }
  );
  logs.server.info(COMPONENT, 'doNotMessage', { count: changed.modifiedCount, value, by: user.id });
  return changed.modifiedCount;
}
