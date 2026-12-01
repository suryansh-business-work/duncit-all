import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';
import { TIME_OF_DAY } from '@utils/regex';

/**
 * Marketing → Direct Messages → Followers → Settings: how often the lists are
 * read, and how many messages go out and when. One document; every save goes
 * through the change log like any other model.
 *
 * What no setting can loosen is in code (follower.reach.ts): Meta's messaging
 * window, a person's opt-out, "Do not message", and that a message to several
 * people goes only to those who wrote to us first.
 */
export const FOLLOWER_SEND_SCHEDULES = ['ALWAYS', 'BETWEEN'] as const;
export type FollowerSendSchedule = (typeof FOLLOWER_SEND_SCHEDULES)[number];

export interface FollowerSettings {
  /** Lists are read by themselves. */
  auto_read: boolean;
  /** Hours between two readings of an account. */
  read_every_hours: number;
  /** Instagram is asked whether the people who wrote to us follow. */
  check_chats: boolean;
  /** X's list is read; X charges for each follower it returns. */
  x_followers: boolean;
  /** The most followers one reading asks X for. */
  x_read_limit: number;
  /** One message may be sent to several followers. */
  bulk_enabled: boolean;
  /** The most people one such send reaches. */
  bulk_max: number;
  /** Seconds between two of its messages from one account. */
  bulk_gap_seconds: number;
  /** A person messaged from here in this many days is left out of one; 0 leaves nobody out. */
  bulk_person_gap_days: number;
  /** Any hour, or only between two times of day. */
  bulk_schedule: FollowerSendSchedule;
  /** HH:mm, in the admin's time zone. */
  bulk_from: string;
  bulk_to: string;
  /** The most messages one account sends from Followers in 24 hours, one by one or several. */
  account_daily_limit: number;
}

export const FOLLOWER_SETTINGS_DEFAULTS: Readonly<FollowerSettings> = {
  auto_read: true,
  read_every_hours: 24,
  check_chats: true,
  x_followers: false,
  x_read_limit: 1000,
  bulk_enabled: true,
  bulk_max: 25,
  bulk_gap_seconds: 30,
  bulk_person_gap_days: 7,
  bulk_schedule: 'BETWEEN',
  bulk_from: '10:00',
  bulk_to: '20:00',
  account_daily_limit: 50,
};

/** What a save may hold; the Settings form carries the same bounds. */
export const FOLLOWER_SETTINGS_LIMITS = {
  read_every_hours: { min: 1, max: 168 },
  x_read_limit: { min: 100, max: 20_000 },
  bulk_max: { min: 1, max: 100 },
  bulk_gap_seconds: { min: 10, max: 600 },
  bulk_person_gap_days: { min: 0, max: 90 },
  account_daily_limit: { min: 1, max: 500 },
} as const;

const L = FOLLOWER_SETTINGS_LIMITS;
const whole = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);

export const followerSettingsInput = z
  .object({
    auto_read: z.boolean(),
    read_every_hours: whole(L.read_every_hours),
    check_chats: z.boolean(),
    x_followers: z.boolean(),
    x_read_limit: whole(L.x_read_limit),
    bulk_enabled: z.boolean(),
    bulk_max: whole(L.bulk_max),
    bulk_gap_seconds: whole(L.bulk_gap_seconds),
    bulk_person_gap_days: whole(L.bulk_person_gap_days),
    bulk_schedule: z.enum(FOLLOWER_SEND_SCHEDULES),
    bulk_from: z.string().regex(TIME_OF_DAY),
    bulk_to: z.string().regex(TIME_OF_DAY),
    account_daily_limit: whole(L.account_daily_limit),
  })
  .strict()
  .superRefine((values, ctx) => {
    if (values.bulk_schedule === 'BETWEEN' && values.bulk_from === values.bulk_to) {
      ctx.addIssue({ code: 'custom', path: ['bulk_to'], message: 'the two times must differ' });
    }
  });

const D = FOLLOWER_SETTINGS_DEFAULTS;
const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    auto_read: { type: Boolean, default: D.auto_read },
    read_every_hours: { type: Number, default: D.read_every_hours },
    check_chats: { type: Boolean, default: D.check_chats },
    x_followers: { type: Boolean, default: D.x_followers },
    x_read_limit: { type: Number, default: D.x_read_limit },
    bulk_enabled: { type: Boolean, default: D.bulk_enabled },
    bulk_max: { type: Number, default: D.bulk_max },
    bulk_gap_seconds: { type: Number, default: D.bulk_gap_seconds },
    bulk_person_gap_days: { type: Number, default: D.bulk_person_gap_days },
    bulk_schedule: { type: String, enum: FOLLOWER_SEND_SCHEDULES, default: D.bulk_schedule },
    bulk_from: { type: String, default: D.bulk_from },
    bulk_to: { type: String, default: D.bulk_to },
    account_daily_limit: { type: Number, default: D.account_daily_limit },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SocialFollowerSettingsModel = model('SocialFollowerSettings', settingsSchema, 'social_follower_settings');

/** The saved settings over the defaults, so a document from before a field existed reads whole. */
export async function loadFollowerSettings(): Promise<FollowerSettings> {
  const doc = await SocialFollowerSettingsModel.findOne({ key: 'default' }).lean<Partial<FollowerSettings>>();
  const out: FollowerSettings = { ...D };
  for (const key of Object.keys(D) as (keyof FollowerSettings)[]) {
    const value = doc?.[key];
    if (value !== undefined) Object.assign(out, { [key]: value });
  }
  return out;
}

export async function saveFollowerSettings(input: unknown, userId: string): Promise<FollowerSettings> {
  const parsed = followerSettingsInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new GraphQLError(`${issue.path.join('.') || 'settings'}: ${issue.message}`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  await SocialFollowerSettingsModel.updateOne({ key: 'default' }, { $set: { ...parsed.data, updated_by: userId } }, { upsert: true });
  return loadFollowerSettings();
}
