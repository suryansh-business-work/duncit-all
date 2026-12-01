import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';
import { SOCIAL_PLATFORMS, type SocialPlatform } from './social.types';

/**
 * Marketing → Social Calendar → Settings: what the team decides about its own
 * calendar. What makes a post good, when posts go out, what they are labelled,
 * the hashtags kept for reuse and how many posts a week each network should
 * get. One document; a save changes only the parts it is given, so two people
 * on two sections do not undo each other.
 */

/** Quality parameters Duncit offers ready-made; the first eight are what a new calendar is judged by. */
export const QUALITY_PARAMETER_LIBRARY: readonly string[] = [
  'The first line makes people stop and read',
  'One clear message that is easy to follow',
  'A clear call to action',
  'Warm, local Duncit voice that never sounds like selling',
  'Right length and format for each network',
  'Correct spelling, grammar and punctuation',
  'Relevant hashtags, and not too many',
  'Pictures or video that fit the message',
  'Gives the reader something useful or fun',
  'Invites comments, shares or saves',
  'Inclusive and respectful wording',
  'Says where and when, if it is about an event',
  'No claim, price or date that is not certain',
  'Emojis used with care',
  'Links and mentions are clear and work',
  'Easy to read on a phone: short lines and line breaks',
];
const DEFAULT_PARAMETERS = 8;

export const DEFAULT_LABELS: readonly string[] = ['Event', 'Community story', 'Tips', 'Promotion', 'Behind the scenes', 'Festival'];

export interface PostingTime {
  /** ISO weekday, Monday 1 to Sunday 7, in the admin's time zone. */
  weekday: number;
  /** 'HH:mm', in the admin's time zone. */
  time: string;
  /** Null: every network. */
  platform: SocialPlatform | null;
}

export interface HashtagGroup {
  name: string;
  hashtags: string[];
}

export interface WeeklyGoal {
  platform: SocialPlatform;
  posts: number;
}

export interface SocialCalendarSettings {
  quality_parameters: string[];
  /** A post scored below this is shown as needing work. */
  quality_min_score: number;
  /** Whether a post is checked by itself each time it is saved. */
  quality_auto_check: boolean;
  labels: string[];
  hashtag_groups: HashtagGroup[];
  posting_times: PostingTime[];
  weekly_goals: WeeklyGoal[];
}

/** The bounds of every part; the settings form carries the same ones. */
export const CALENDAR_LIMITS = {
  parameters: 20,
  parameterLength: 160,
  labels: 30,
  labelLength: 40,
  labelsPerPost: 10,
  hashtagGroups: 20,
  groupNameLength: 60,
  hashtagsPerGroup: 30,
  hashtagLength: 60,
  postingTimes: 70,
  goalPosts: 100,
} as const;

export const CALENDAR_SETTINGS_DEFAULTS: Readonly<SocialCalendarSettings> = {
  quality_parameters: QUALITY_PARAMETER_LIBRARY.slice(0, DEFAULT_PARAMETERS),
  quality_min_score: 70,
  quality_auto_check: false,
  labels: [...DEFAULT_LABELS],
  hashtag_groups: [],
  posting_times: [],
  weekly_goals: [],
};

/** Each text once, whatever its capitals, in the order given. */
export function uniqueTexts(list: readonly string[]): string[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** A post's labels as given: trimmed, and once each. */
export const labelsOf = (list: readonly string[] | null | undefined): string[] =>
  uniqueTexts((list ?? []).map((label) => label.trim()).filter((label) => label !== ''));

/** A post's labels as they may be stored: within the limits. */
export function checkedLabels(list: readonly string[] | null | undefined): string[] {
  const labels = labelsOf(list);
  if (labels.some((label) => label.length > CALENDAR_LIMITS.labelLength)) badInput(`Keep a label within ${CALENDAR_LIMITS.labelLength} characters.`);
  if (labels.length > CALENDAR_LIMITS.labelsPerPost) badInput(`Put at most ${CALENDAR_LIMITS.labelsPerPost} labels on one post.`);
  return labels;
}

const texts = (max: number, length: number) =>
  z
    .array(z.string().trim().min(1).max(length))
    .max(max)
    .transform((list) => uniqueTexts(list));

/** '#pod life ' → 'podlife': a hashtag holds no sign and no space. */
const hashtag = z
  .string()
  .transform((value) => value.replaceAll(/[#\s]/g, ''))
  .pipe(z.string().min(1).max(CALENDAR_LIMITS.hashtagLength));

const hashtagGroup = z.object({
  name: z.string().trim().min(1).max(CALENDAR_LIMITS.groupNameLength),
  hashtags: z
    .array(hashtag)
    .min(1)
    .max(CALENDAR_LIMITS.hashtagsPerGroup)
    .transform((list) => uniqueTexts(list)),
});

const postingTime = z.object({
  weekday: z.number().int().min(1).max(7),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'use HH:mm'),
  platform: z
    .enum(SOCIAL_PLATFORMS)
    .nullish()
    .transform((value) => value ?? null),
});

const weeklyGoal = z.object({ platform: z.enum(SOCIAL_PLATFORMS), posts: z.number().int().min(1).max(CALENDAR_LIMITS.goalPosts) });

const slotKey = (slot: PostingTime) => `${slot.weekday} ${slot.time} ${slot.platform ?? ''}`;

/** Each time once, through the week. */
function inWeekOrder(slots: readonly PostingTime[]): PostingTime[] {
  const once = [...new Map(slots.map((slot) => [slotKey(slot), slot])).values()];
  once.sort((a, b) => slotKey(a).localeCompare(slotKey(b)));
  return once;
}

const settingsInput = z
  .object({
    quality_parameters: texts(CALENDAR_LIMITS.parameters, CALENDAR_LIMITS.parameterLength).refine((list) => list.length > 0, 'keep at least one parameter'),
    quality_min_score: z.number().int().min(0).max(100),
    quality_auto_check: z.boolean(),
    labels: texts(CALENDAR_LIMITS.labels, CALENDAR_LIMITS.labelLength),
    hashtag_groups: z
      .array(hashtagGroup)
      .max(CALENDAR_LIMITS.hashtagGroups)
      .refine((groups) => uniqueTexts(groups.map((group) => group.name)).length === groups.length, 'give every group its own name'),
    posting_times: z.array(postingTime).max(CALENDAR_LIMITS.postingTimes).transform(inWeekOrder),
    weekly_goals: z
      .array(weeklyGoal)
      .refine((goals) => new Set(goals.map((goal) => goal.platform)).size === goals.length, 'set one goal per network'),
  })
  .partial()
  .strict();

const groupSchema = new Schema({ name: { type: String, required: true }, hashtags: { type: [String], default: [] } }, { _id: false });
const timeSchema = new Schema(
  {
    weekday: { type: Number, required: true },
    time: { type: String, required: true },
    platform: { type: String, enum: [...SOCIAL_PLATFORMS, null], default: null },
  },
  { _id: false }
);
const goalSchema = new Schema({ platform: { type: String, enum: SOCIAL_PLATFORMS, required: true }, posts: { type: Number, required: true } }, { _id: false });

/** A part never saved is absent, so a better default reaches a team that never chose its own. */
const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    quality_parameters: { type: [String], default: undefined },
    quality_min_score: { type: Number },
    quality_auto_check: { type: Boolean },
    labels: { type: [String], default: undefined },
    hashtag_groups: { type: [groupSchema], default: undefined },
    posting_times: { type: [timeSchema], default: undefined },
    weekly_goals: { type: [goalSchema], default: undefined },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SocialCalendarSettingsModel = model('SocialCalendarSettings', settingsSchema);

export async function loadCalendarSettings(): Promise<SocialCalendarSettings> {
  const doc = await SocialCalendarSettingsModel.findOne({ key: 'default' }).lean<Partial<SocialCalendarSettings>>();
  const defaults = CALENDAR_SETTINGS_DEFAULTS;
  return {
    quality_parameters: [...(doc?.quality_parameters ?? defaults.quality_parameters)],
    quality_min_score: doc?.quality_min_score ?? defaults.quality_min_score,
    quality_auto_check: doc?.quality_auto_check ?? defaults.quality_auto_check,
    labels: [...(doc?.labels ?? defaults.labels)],
    hashtag_groups: (doc?.hashtag_groups ?? []).map((group) => ({ name: group.name, hashtags: group.hashtags })),
    posting_times: (doc?.posting_times ?? []).map((slot) => ({ weekday: slot.weekday, time: slot.time, platform: slot.platform ?? null })),
    weekly_goals: (doc?.weekly_goals ?? []).map((goal) => ({ platform: goal.platform, posts: goal.posts })),
  };
}

/** A part sent as null is left as it is, like one not sent. */
const given = (input: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined));

export async function saveCalendarSettings(input: Readonly<Record<string, unknown>>, userId: string): Promise<SocialCalendarSettings> {
  const parsed = settingsInput.safeParse(given(input));
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    badInput(`${issue.path.join('.') || 'settings'}: ${issue.message}`);
  }
  await SocialCalendarSettingsModel.updateOne({ key: 'default' }, { $set: { ...parsed.data, updated_by: userId } }, { upsert: true });
  return loadCalendarSettings();
}
