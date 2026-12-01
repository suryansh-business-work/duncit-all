import { randomInt } from 'node:crypto';
import { fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';
import { GraphQLError } from 'graphql';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import { whatsappService, DEFAULT_ACCOUNT } from './whatsapp.service';
import { primaryAccount } from './whatsapp.accounts';
import { waLogs } from './whatsapp.logs';
import { WaUserLeadModel, type WaConnectionDoc } from './whatsapp.model';
import { WaLeadMessageModel, WaRecipientModel, WaSafetyModel, type WaSafetyDoc } from './whatsapp.model.ops';

/**
 * The limits that keep a linked number from being reported or restricted: how many messages a day
 * and an hour, how many of them to people never written to before, how far apart, between which
 * hours, how long before the same person is written to again, and when to stop by itself. They are
 * set once and count for each linked account by itself.
 */
const KEY = 'default';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Share of the last day's recipients asking to stop that calls for caution. */
const HIGH_OPT_OUT = 0.05;
const MIN_SENT_FOR_RATE = 20;

/** Ceilings no setting can pass. `packages/forms/src/schemas/wa-safety.ts` states the same numbers. */
export const SAFETY_CAPS = {
  daily: 500,
  hourly: 60,
  minGapSeconds: 20,
  maxGapSeconds: 3_600,
  cooldownDays: 90,
  failures: 20,
  keywords: 30,
  keywordLength: 40,
  footerLength: 200,
} as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const safetySchema = z
  .object({
    daily_limit: z.number().int().min(1).max(SAFETY_CAPS.daily),
    hourly_limit: z.number().int().min(1).max(SAFETY_CAPS.hourly),
    new_contacts_daily_limit: z.number().int().min(0).max(SAFETY_CAPS.daily),
    min_gap_seconds: z.number().int().min(SAFETY_CAPS.minGapSeconds).max(SAFETY_CAPS.maxGapSeconds),
    max_gap_seconds: z.number().int().min(SAFETY_CAPS.minGapSeconds).max(SAFETY_CAPS.maxGapSeconds),
    send_from: z.string().regex(TIME),
    send_until: z.string().regex(TIME),
    cooldown_days: z.number().int().min(0).max(SAFETY_CAPS.cooldownDays),
    max_consecutive_failures: z.number().int().min(1).max(SAFETY_CAPS.failures),
    check_numbers: z.boolean(),
    opt_out_keywords: z
      .array(z.string().trim().min(1).max(SAFETY_CAPS.keywordLength))
      .min(1, 'Keep at least one opt-out word.')
      .max(SAFETY_CAPS.keywords),
    opt_out_footer: z.string().trim().max(SAFETY_CAPS.footerLength),
    auto_pause: z.boolean(),
    sync_messages: z.boolean(),
  })
  .refine((v) => v.max_gap_seconds >= v.min_gap_seconds, { path: ['max_gap_seconds'], message: 'The longest gap cannot be shorter than the shortest one.' })
  .refine((v) => v.send_from < v.send_until, { path: ['send_until'], message: 'The end of the sending hours must be after their start.' })
  .refine((v) => v.new_contacts_daily_limit <= v.daily_limit, { path: ['new_contacts_daily_limit'], message: 'New people cannot be more than the daily limit.' });

export type WaSafetyInput = z.infer<typeof safetySchema>;

const safetyRow = (key: string): Promise<WaSafetyDoc> =>
  WaSafetyModel.findOneAndUpdate({ connection_key: key }, { $setOnInsert: { connection_key: key } }, { upsert: true, returnDocument: 'after' })
    .orFail()
    .lean<WaSafetyDoc>()
    .exec();

/** The settings document, created with its defaults the first time. */
export const getSafety = (): Promise<WaSafetyDoc> => safetyRow(KEY);

/** An account's running state: its next send, failure streak, message cursor and last status. */
export const accountState = (account: string): Promise<WaSafetyDoc> => safetyRow(account);

/** The account a limit or a count is about. */
export type SendingAccount = Pick<WaConnectionDoc, 'key' | 'phone' | 'status' | 'last_error'>;

/** An account's own messages. Those stored before accounts were kept are the first account's. */
export const messagesOf = (account: Pick<WaConnectionDoc, 'key' | 'phone'>): Record<string, unknown> => {
  const own = account.phone ? [account.phone] : [];
  return { account_phone: { $in: account.key === DEFAULT_ACCOUNT ? [...own, null, ''] : own } };
};

/** When today started, on the app's clock. */
export const startOfAppDay = (now: Date): Date =>
  fromZonedTime(`${appFormat(now, 'yyyy-MM-dd')}T00:00:00`, getAppTimeZone());

/** Whether bulk sends may run at this time of day. */
export const insideSendHours = (safety: Pick<WaSafetyDoc, 'send_from' | 'send_until'>, now: Date): boolean => {
  const time = appFormat(now, 'HH:mm');
  return time >= safety.send_from && time < safety.send_until;
};

export interface SendUsage {
  sent_today: number;
  sent_last_hour: number;
  new_contacts_today: number;
}

const OUT_SENT = { connection_key: KEY, direction: 'OUT', group_jid: null, status: { $in: ['SENDING', 'SENT', 'DELIVERED', 'READ'] } };

export async function sendUsage(account: SendingAccount, now = new Date()): Promise<SendUsage> {
  const today = { $gte: startOfAppDay(now) };
  const own = { ...OUT_SENT, ...messagesOf(account) };
  const [sent_today, sent_last_hour, new_contacts_today] = await Promise.all([
    WaLeadMessageModel.countDocuments({ ...own, sent_at: today }),
    WaLeadMessageModel.countDocuments({ ...own, sent_at: { $gte: new Date(now.getTime() - HOUR_MS) } }),
    WaLeadMessageModel.countDocuments({ ...own, sent_at: today, is_first_contact: true }),
  ]);
  return { sent_today, sent_last_hour, new_contacts_today };
}

/** Share of the people a bulk send wrote to in the last day who answered with an opt-out. */
async function optOutRate(now: Date): Promise<number> {
  const since = { $gte: new Date(now.getTime() - DAY_MS) };
  const sent = await WaRecipientModel.countDocuments({ connection_key: KEY, status: 'SENT', sent_at: since });
  if (sent < MIN_SENT_FOR_RATE) return 0;
  const out = await WaUserLeadModel.countDocuments({ connection_key: KEY, opted_out_at: since });
  return out / sent;
}

const STOP_REASONS = new Set(['NOT_CONNECTED', 'RESTRICTED', 'FAILING']);

/** Codes for what limits sending from an account now, most serious first. */
async function limitReasons(conn: SendingAccount, safety: WaSafetyDoc, failures: number, usage: SendUsage, now: Date): Promise<string[]> {
  const [summary, rate] = await Promise.all([waLogs.summary(), optOutRate(now)]);
  const checks: [string, boolean][] = [
    ['NOT_CONNECTED', conn.status !== 'CONNECTED'],
    ['RESTRICTED', /restricted/i.test(conn.last_error ?? '')],
    ['FAILING', failures >= safety.max_consecutive_failures],
    ['DAILY_LIMIT', usage.sent_today >= safety.daily_limit],
    ['HOURLY_LIMIT', usage.sent_last_hour >= safety.hourly_limit],
    ['NEW_CONTACTS_LIMIT', usage.new_contacts_today >= safety.new_contacts_daily_limit],
    ['OUTSIDE_HOURS', !insideSendHours(safety, now)],
    ['NEAR_DAILY_LIMIT', usage.sent_today < safety.daily_limit && usage.sent_today >= safety.daily_limit * 0.8],
    ['HIGH_OPT_OUT', rate >= HIGH_OPT_OUT],
    ['OPEN_ERRORS', summary.open_errors > 0],
  ];
  return checks.filter(([, on]) => on).map(([code]) => code);
}

function healthOf(reasons: string[]): 'OK' | 'CAUTION' | 'STOP' {
  if (reasons.some((code) => STOP_REASONS.has(code))) return 'STOP';
  return reasons.some((code) => code !== 'OUTSIDE_HOURS') ? 'CAUTION' : 'OK';
}

/** A random pause between two bulk messages, within the set gap. */
export const nextGapMs = (safety: Pick<WaSafetyDoc, 'min_gap_seconds' | 'max_gap_seconds'>): number => {
  const min = Math.max(SAFETY_CAPS.minGapSeconds, safety.min_gap_seconds);
  const max = Math.max(min, safety.max_gap_seconds);
  return randomInt(min * 1000, max * 1000 + 1);
};

/** Why a bulk message may not go out from an account right now, or null. */
export async function bulkBlock(account: SendingAccount, now = new Date()): Promise<string | null> {
  const [safety, state] = await Promise.all([getSafety(), accountState(account.key)]);
  if (!insideSendHours(safety, now)) return 'OUTSIDE_HOURS';
  if (state.next_send_at && state.next_send_at > now) return 'GAP';
  if (state.consecutive_failures >= safety.max_consecutive_failures) return 'FAILING';
  const usage = await sendUsage(account, now);
  if (usage.sent_today >= safety.daily_limit) return 'DAILY_LIMIT';
  if (usage.sent_last_hour >= safety.hourly_limit) return 'HOURLY_LIMIT';
  return null;
}

export const waSafety = {
  /** The limits, with how much of them an account (the primary one when none is named) used. */
  async get(asked?: string | null) {
    const now = new Date();
    const account = asked ? await whatsappService.getConnection(asked) : await primaryAccount();
    const [safety, state] = await Promise.all([getSafety(), accountState(account.key)]);
    const usage = await sendUsage(account, now);
    const reasons = await limitReasons(account, safety, state.consecutive_failures, usage, now);
    return {
      account_id: account.key,
      account_phone: account.phone ?? null,
      daily_limit: safety.daily_limit,
      hourly_limit: safety.hourly_limit,
      new_contacts_daily_limit: safety.new_contacts_daily_limit,
      min_gap_seconds: safety.min_gap_seconds,
      max_gap_seconds: safety.max_gap_seconds,
      send_from: safety.send_from,
      send_until: safety.send_until,
      cooldown_days: safety.cooldown_days,
      max_consecutive_failures: safety.max_consecutive_failures,
      check_numbers: safety.check_numbers,
      opt_out_keywords: safety.opt_out_keywords,
      opt_out_footer: safety.opt_out_footer,
      auto_pause: safety.auto_pause,
      sync_messages: safety.sync_messages,
      ...usage,
      consecutive_failures: state.consecutive_failures,
      next_send_at: state.next_send_at ? new Date(state.next_send_at).toISOString() : null,
      health: healthOf(reasons),
      reasons,
    };
  },

  async save(input: unknown) {
    const parsed = safetySchema.safeParse(input);
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      throw new GraphQLError(`${issue.path.join('.') || 'input'}: ${issue.message}`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const keywords = [...new Set(parsed.data.opt_out_keywords.map((word) => word.toLowerCase()))];
    await WaSafetyModel.updateOne(
      { connection_key: KEY },
      { $set: { ...parsed.data, opt_out_keywords: keywords } },
      { upsert: true }
    );
    return waSafety.get();
  },

  /** A send from an account worked: its failure streak ends. */
  async noteSuccess(account: string): Promise<void> {
    await WaSafetyModel.updateOne({ connection_key: account }, { $set: { consecutive_failures: 0 } });
  },

  /** A send from an account failed; returns its streak so far. */
  async noteFailure(account: string): Promise<number> {
    const doc = await WaSafetyModel.findOneAndUpdate(
      { connection_key: account },
      { $inc: { consecutive_failures: 1 } },
      { upsert: true, returnDocument: 'after' }
    )
      .orFail()
      .lean<WaSafetyDoc>();
    return doc.consecutive_failures;
  },

  /** Book the earliest time of an account's next bulk message. */
  async bookNext(account: string, safety: WaSafetyDoc, now = new Date()): Promise<void> {
    await WaSafetyModel.updateOne(
      { connection_key: account },
      { $set: { next_send_at: new Date(now.getTime() + nextGapMs(safety)) } }
    );
  },
};
