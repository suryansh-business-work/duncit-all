import { randomUUID } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { userActor } from '../../runs/marketingRun.service';
import { withinSchedule } from '../social.automation.settings';
import { assertFilled } from '../social.chat.blanks';
import { checkDmText } from '../social.chat.content';
import { refuse } from '../social.dm.send';
import { SocialAccountModel } from '../social.model';
import { SocialFollowerMessageModel, SocialFollowerModel, type SocialFollowerDoc, type SocialFollowerMessageDoc } from './follower.model';
import { reachContext, reachOf, type ReachContext } from './follower.reach';
import { deliver, personOf, personalised, sentToday, type Sender } from './follower.send';
import { loadFollowerSettings, type FollowerSettings } from './follower.settings';
import type { FollowerSkip } from './follower.types';

/**
 * One message to several followers: queued a row a person, then sent one by one
 * with the settings' gap between them, inside its hours and the account's daily
 * limit. Who may be in it is follower.reach.ts `bulk`, asked when it is made
 * and again before each message goes. A message that was being sent when the
 * server stopped is closed as interrupted and never sent again.
 */
const COMPONENT = 'social-followers';
const DAY_MS = 86_400_000;
/** A message still SENDING after this was cut short. */
const STUCK_MS = 5 * 60_000;
/** Outside the hours, or over the daily limit, a message is looked at again after this. */
const WAIT_MS = 10 * 60_000;
/** A message that could not go in this long is left out: what it answered is old. */
const EXPIRES_MS = DAY_MS;

export interface BulkInput {
  follower_ids: string[];
  text: string;
  allow_placeholders?: boolean | null;
}

interface Planned {
  follower: SocialFollowerDoc;
  /** READY, or why they are left out. */
  reason: FollowerSkip;
}

const DUPLICATE_KEY = 11000;
const NOBODY: ReadonlySet<string> = new Set();

/** Why one follower is left out; READY when they are not. `waiting` are those a message is queued for already. */
function reasonOf(follower: SocialFollowerDoc, ctx: ReachContext, settings: FollowerSettings, waiting: ReadonlySet<string> = NOBODY): FollowerSkip {
  const { bulk } = reachOf(follower, ctx);
  if (waiting.has(String(follower._id))) return 'ALREADY_QUEUED';
  if (bulk !== 'READY') return bulk;
  const gap = settings.bulk_person_gap_days * DAY_MS;
  const last = follower.last_messaged_at?.getTime() ?? 0;
  return gap > 0 && last > ctx.now - gap ? 'TOO_SOON' : 'READY';
}

async function planOf(ids: readonly string[], settings: FollowerSettings): Promise<Planned[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0 || unique.length > settings.bulk_max) refuse('BAD_USER_INPUT', `follower_ids: choose between 1 and ${settings.bulk_max} followers.`);
  if (!unique.every((id) => isValidObjectId(id))) refuse('BAD_USER_INPUT', 'follower_ids: a follower is not known.');
  const [followers, queued] = await Promise.all([
    SocialFollowerModel.find({ _id: { $in: unique } }).lean<SocialFollowerDoc[]>(),
    SocialFollowerMessageModel.distinct('follower_id', { follower_id: { $in: unique }, status: { $in: ['QUEUED', 'SENDING'] } }),
  ]);
  const ctx = await reachContext(followers);
  const waiting = new Set(queued);
  return followers.map((follower) => ({ follower, reason: reasonOf(follower, ctx, settings, waiting) }));
}

export interface BulkPreview {
  chosen: number;
  sendable: number;
  left_out: { reason: FollowerSkip; count: number }[];
}

const isReady = (one: Planned): boolean => one.reason === 'READY';

function leftOut(plan: readonly Planned[]): BulkPreview['left_out'] {
  const counts = new Map<FollowerSkip, number>();
  for (const { reason } of plan.filter((one) => !isReady(one))) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count }));
}

/** Who a message to these followers would reach and who it leaves out, before anything is queued. */
export async function previewBulk(ids: readonly string[]): Promise<BulkPreview> {
  const plan = await planOf(ids, await loadFollowerSettings());
  return { chosen: plan.length, sendable: plan.filter(isReady).length, left_out: leftOut(plan) };
}

/** When the account's queued messages end, or now: a new send goes after them. */
async function queueEnd(accountId: string, now: number): Promise<number> {
  const last = await SocialFollowerMessageModel.findOne({ account_id: accountId, status: 'QUEUED' }).sort({ due_at: -1 }).select('due_at').lean();
  return Math.max(now, last?.due_at.getTime() ?? 0);
}

/** Each account's messages one gap apart, after what it has queued already. */
async function dueTimes(people: readonly SocialFollowerDoc[], settings: FollowerSettings, now: number): Promise<Map<string, Date>> {
  const gap = settings.bulk_gap_seconds * 1000;
  const accounts = [...new Set(people.map((person) => person.account_id))];
  const ends = new Map(await Promise.all(accounts.map(async (id) => [id, await queueEnd(id, now)] as const)));
  const at = new Map<string, Date>();
  for (const person of people) {
    const next = (ends.get(person.account_id) ?? now) + gap;
    ends.set(person.account_id, next);
    at.set(String(person._id), new Date(next));
  }
  return at;
}

async function accountNames(people: readonly SocialFollowerDoc[]): Promise<Map<string, string>> {
  const accounts = await SocialAccountModel.find({ _id: { $in: people.map((person) => person.account_id) } }).select('name handle').lean();
  return new Map(accounts.map((account) => [String(account._id), account.name || account.handle || '']));
}

export interface QueuedBulk extends BulkPreview {
  batch_id: string;
}

/** Queue the rows. One for somebody another press queued a message for meanwhile is left out by the index; the rest go in. Resolves to how many did. */
async function insertRows(rows: Record<string, unknown>[], batchId: string): Promise<number> {
  try {
    await SocialFollowerMessageModel.insertMany(rows, { ordered: false });
  } catch (error) {
    if ((error as { code?: number } | null)?.code !== DUPLICATE_KEY) throw error;
  }
  return SocialFollowerMessageModel.countDocuments({ batch_id: batchId });
}

/** Queue the message for everyone of these it may go to. Resolves to the send, with who was left out. */
export async function queueBulk(input: BulkInput, user: Sender, now = Date.now()): Promise<QueuedBulk> {
  const settings = await loadFollowerSettings();
  if (!settings.bulk_enabled) refuse('NOT_ALLOWED', 'Sending to several followers is off in Followers › Settings.');
  const plan = await planOf(input.follower_ids, settings);
  const ready = plan.filter(isReady).map(({ follower }) => follower);
  if (ready.length === 0) refuse('BAD_USER_INPUT', 'None of these followers can be in one send now.');
  for (const follower of ready) {
    const text = personalised(input.text, follower);
    assertFilled(text, input.allow_placeholders);
    checkDmText(text, follower.platform);
  }
  const [actor, names, due] = await Promise.all([userActor(user), accountNames(ready), dueTimes(ready, settings, now)]);
  const batchId = randomUUID();
  const rows = ready.map((follower) => ({
    ...personOf(follower, names.get(follower.account_id) ?? ''),
    batch_id: batchId,
    text: personalised(input.text, follower),
    way: 'BULK',
    status: 'QUEUED',
    by_user_id: user.id,
    by_name: actor.name ?? '',
    due_at: due.get(String(follower._id)) ?? new Date(now),
  }));
  const queued = await insertRows(rows, batchId);
  logs.server.info(COMPONENT, 'queueBulk', { batch_id: batchId, by: user.id, people: queued });
  return { batch_id: batchId, chosen: plan.length, sendable: queued, left_out: leftOut(plan) };
}

/** Take back what of a send has not gone yet. Resolves to how many messages that was. */
export async function cancelBulk(batchId: string, user: Sender): Promise<number> {
  if (!batchId.trim()) refuse('BAD_USER_INPUT', 'batch_id: name the send to stop.');
  const stopped = await SocialFollowerMessageModel.updateMany({ batch_id: batchId, status: 'QUEUED' }, { $set: { status: 'CANCELLED', finished_at: new Date() } });
  logs.server.info(COMPONENT, 'cancelBulk', { batch_id: batchId, by: user.id, messages: stopped.modifiedCount });
  return stopped.modifiedCount;
}

const close = (id: unknown, status: 'SKIPPED' | 'FAILED', reason: FollowerSkip) =>
  SocialFollowerMessageModel.updateOne({ _id: id }, { $set: { status, reason, finished_at: new Date() } });

/** Put a claimed message back, to be looked at again later. */
const wait = (id: unknown, now: number) =>
  SocialFollowerMessageModel.updateOne({ _id: id }, { $set: { status: 'QUEUED', started_at: null, due_at: new Date(now + WAIT_MS) } });

/** A message that was going out when the server stopped may have gone: it is never sent again. */
async function closeInterrupted(now: number): Promise<void> {
  await SocialFollowerMessageModel.updateMany(
    { status: 'SENDING', started_at: { $lt: new Date(now - STUCK_MS) } },
    { $set: { status: 'FAILED', reason: 'INTERRUPTED', finished_at: new Date(now) } }
  );
}

/** The account's next due message, taken so nothing else sends it. */
const claim = (accountId: string, now: number) =>
  SocialFollowerMessageModel.findOneAndUpdate(
    { account_id: accountId, status: 'QUEUED', due_at: { $lte: new Date(now) } },
    { $set: { status: 'SENDING', started_at: new Date(now) } },
    { sort: { due_at: 1 }, returnDocument: 'after' }
  ).lean<SocialFollowerMessageDoc & { created_at: Date }>();

const inHours = (settings: FollowerSettings, now: number): boolean =>
  withinSchedule({ ai_reply_schedule: settings.bulk_schedule, ai_reply_from: settings.bulk_from, ai_reply_to: settings.bulk_to }, new Date(now));

type Ruling = { go: true } | { go: false; skip: FollowerSkip } | { go: false; later: true };

/** Whether a claimed message may go now, must wait, or is left out. */
async function rule(row: SocialFollowerMessageDoc & { created_at: Date }, settings: FollowerSettings, now: number): Promise<Ruling> {
  if (!settings.bulk_enabled) return { go: false, skip: 'SWITCHED_OFF' };
  const late = now - row.created_at.getTime() > EXPIRES_MS;
  // The message itself is claimed already, and counts as one of the account's.
  const full = (await sentToday(row.account_id, now)) > settings.account_daily_limit;
  if (full || !inHours(settings, now)) return late ? { go: false, skip: 'DAILY_LIMIT' } : { go: false, later: true };
  return { go: true };
}

/** Send one claimed message, or say on its row why it did not go. Resolves to whether it went. */
async function sendClaimed(row: SocialFollowerMessageDoc & { created_at: Date }, settings: FollowerSettings, now: number): Promise<boolean> {
  const ruling = await rule(row, settings, now);
  if (!ruling.go) {
    await ('later' in ruling ? wait(row._id, now) : close(row._id, 'SKIPPED', ruling.skip));
    return false;
  }
  const follower = await SocialFollowerModel.findById(row.follower_id).lean<SocialFollowerDoc>();
  if (!follower) {
    await close(row._id, 'SKIPPED', 'LEFT');
    return false;
  }
  // Asked again: they may have opted out, been marked, or been written to since it was queued.
  const ctx = await reachContext([follower], now);
  const reason = reasonOf(follower, ctx, settings);
  if (reason !== 'READY') {
    await close(row._id, 'SKIPPED', reason);
    return false;
  }
  return (await deliver(row, follower, reachOf(follower, ctx), { id: row.by_user_id })) === null;
}

/** The scheduler's pass: at most one message an account. Resolves to how many went. */
export async function runDueFollowerMessages(now = Date.now()): Promise<number> {
  await closeInterrupted(now);
  const accounts = await SocialFollowerMessageModel.distinct('account_id', { status: 'QUEUED', due_at: { $lte: new Date(now) } });
  if (accounts.length === 0) return 0;
  const settings = await loadFollowerSettings();
  const sent = await inSequence(accounts, async (accountId) => {
    const row = await claim(accountId, now);
    try {
      return row ? await sendClaimed(row, settings, now) : false;
    } catch (error) {
      logs.server.error(COMPONENT, 'runDue', { error, account_id: accountId });
      if (row) await close(row._id, 'FAILED', 'INTERRUPTED');
      return false;
    }
  });
  return sent.filter(Boolean).length;
}
