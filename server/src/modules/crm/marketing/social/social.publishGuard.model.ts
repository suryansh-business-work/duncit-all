import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';

/**
 * Social Accounts › Guard: the rules every post is held to before it may be
 * scheduled or sent, whoever writes it (composer, MCP, campaigns, Pod
 * promotion, agents), and the emergency stop that keeps the publisher from
 * sending anything at all. One document; a part never saved reads as its
 * default, so a better default reaches a team that never chose its own.
 */
export interface PublishGuardSettings {
  /** The emergency stop: nothing is sent while it is on, and "post now" is refused. */
  stopped: boolean;
  stop_reason: string;
  stopped_by: string;
  stopped_at: Date | null;
  /** At most this many posts to one account in any 24 hours. */
  daily_limit: number;
  /** Minutes that must lie between two posts to one account; 0 lets them share a minute. */
  min_interval_minutes: number;
  /** How many days back and ahead a post is compared for the same media or text; 0 turns both checks off. */
  duplicate_window_days: number;
  /** How alike two captions may be, in percent, before the second is refused. */
  caption_similarity: number;
  updated_by: string;
  updated_at: Date | null;
}

/** The bounds of every limit; the settings form carries the same ones. */
export const GUARD_LIMITS = {
  dailyMax: 50,
  intervalMax: 1440,
  windowMax: 90,
  similarityMin: 50,
  reasonLength: 300,
} as const;

/**
 * No minimum gap by default: Pod promotion posts every pod of a day at the
 * same hour, and a gap would refuse all of them but the first.
 */
export const GUARD_DEFAULTS = {
  daily_limit: 25,
  min_interval_minutes: 0,
  duplicate_window_days: 14,
  caption_similarity: 90,
} as const;

const limitsInput = z
  .object({
    daily_limit: z.number().int().min(1).max(GUARD_LIMITS.dailyMax),
    min_interval_minutes: z.number().int().min(0).max(GUARD_LIMITS.intervalMax),
    duplicate_window_days: z.number().int().min(0).max(GUARD_LIMITS.windowMax),
    caption_similarity: z.number().int().min(GUARD_LIMITS.similarityMin).max(100),
  })
  .partial()
  .strict();

export type PublishGuardLimitsInput = z.input<typeof limitsInput>;

const guardSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    stopped: { type: Boolean },
    stop_reason: { type: String },
    stopped_by: { type: String },
    stopped_at: { type: Date },
    daily_limit: { type: Number },
    min_interval_minutes: { type: Number },
    duplicate_window_days: { type: Number },
    caption_similarity: { type: Number },
    updated_by: { type: String, default: '' },
  },
  { collection: 'social_publish_guard', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SocialPublishGuardModel = model('SocialPublishGuard', guardSchema);

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

type StoredGuard = Partial<Omit<PublishGuardSettings, 'stopped_at' | 'updated_at'>> & { stopped_at?: Date | null; updated_at?: Date | null };

export async function loadPublishGuard(): Promise<PublishGuardSettings> {
  const doc = await SocialPublishGuardModel.findOne({ key: 'default' }).lean<StoredGuard>();
  return {
    stopped: doc?.stopped ?? false,
    stop_reason: doc?.stop_reason ?? '',
    stopped_by: doc?.stopped_by ?? '',
    stopped_at: doc?.stopped_at ?? null,
    daily_limit: doc?.daily_limit ?? GUARD_DEFAULTS.daily_limit,
    min_interval_minutes: doc?.min_interval_minutes ?? GUARD_DEFAULTS.min_interval_minutes,
    duplicate_window_days: doc?.duplicate_window_days ?? GUARD_DEFAULTS.duplicate_window_days,
    caption_similarity: doc?.caption_similarity ?? GUARD_DEFAULTS.caption_similarity,
    updated_by: doc?.updated_by ?? '',
    updated_at: doc?.updated_at ?? null,
  };
}

/** Whether the emergency stop is on; the publisher asks before every send. */
export async function isPublishingStopped(): Promise<boolean> {
  return !!(await SocialPublishGuardModel.exists({ key: 'default', stopped: true }));
}

/** Change the limits given; a limit sent as null or left out keeps its value. */
export async function savePublishGuardLimits(input: Readonly<Record<string, unknown>>, userId: string): Promise<PublishGuardSettings> {
  const given = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined));
  const parsed = limitsInput.safeParse(given);
  if (!parsed.success) {
    badInput(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'guard'}: ${issue.message}`).join('; '));
  }
  await SocialPublishGuardModel.updateOne({ key: 'default' }, { $set: { ...parsed.data, updated_by: userId } }, { upsert: true });
  return loadPublishGuard();
}

/** Turn the emergency stop on (a reason is required, so the team knows why) or off. */
export async function setPublishingStopped(stopped: boolean, reason: string | null | undefined, userId: string): Promise<PublishGuardSettings> {
  const why = (reason ?? '').trim();
  if (stopped && !why) badInput('Say why publishing is being stopped.');
  if (why.length > GUARD_LIMITS.reasonLength) badInput(`Keep the reason within ${GUARD_LIMITS.reasonLength} characters.`);
  const change = stopped
    ? { stopped: true, stop_reason: why, stopped_by: userId, stopped_at: new Date() }
    : { stopped: false, stop_reason: '', stopped_by: '', stopped_at: null };
  await SocialPublishGuardModel.updateOne({ key: 'default' }, { $set: { ...change, updated_by: userId } }, { upsert: true });
  return loadPublishGuard();
}
