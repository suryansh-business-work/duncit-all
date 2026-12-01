import { z } from 'zod';
import type { Control } from 'react-hook-form';
import type { Translate } from '@duncit/shell';
import { uniqueTexts } from '../../social-accounts-page/planner/labels';
import type { CalendarSettings, CalendarSettingsInput, PostingTime } from '../../social-accounts-page/planner/queries';
import { PLATFORMS } from '../../social-accounts-page/copy';
import type { SocialPlatform } from '../../social-accounts-page/queries';

/** The server refuses anything outside these (social.calendar.settings.ts); the form says so first. */
export const SETTINGS_LIMITS = {
  parameters: 20,
  parameterLength: 160,
  labels: 30,
  labelLength: 40,
  groups: 20,
  groupNameLength: 60,
  hashtagsPerGroup: 30,
  hashtagLength: 60,
  times: 70,
  goal: 100,
} as const;

/** Monday first, as the server counts them from 1. */
export const WEEKDAYS: readonly string[] = [
  'marketing.planner.weekdays.monday',
  'marketing.planner.weekdays.tuesday',
  'marketing.planner.weekdays.wednesday',
  'marketing.planner.weekdays.thursday',
  'marketing.planner.weekdays.friday',
  'marketing.planner.weekdays.saturday',
  'marketing.planner.weekdays.sunday',
];

/** A select holds text: a weekday as its number, a network by name, '' for every network. */
export interface PostingTimeValues {
  weekday: string;
  time: string;
  platform: string;
}

export interface CalendarSettingsFormValues {
  /** A row per parameter; a blank one is dropped on save. */
  quality_parameters: { text: string }[];
  quality_min_score: string;
  quality_auto_check: boolean;
  labels: string[];
  hashtag_groups: { name: string; hashtags: string[] }[];
  posting_times: PostingTimeValues[];
  /** Posts a week by network; '' for no goal. */
  weekly_goals: Record<SocialPlatform, string>;
}

export type SettingsControl = Control<CalendarSettingsFormValues, unknown, CalendarSettingsFormValues>;

/** '#Pod Life' → 'PodLife': a hashtag holds no sign and no space, as the server keeps it. */
export const cleanHashtag = (text: string): string => text.replaceAll(/[#\s]/g, '');

export const timeValues = ({ weekday, time, platform }: Pick<PostingTime, 'weekday' | 'time'> & { platform?: PostingTime['platform'] }): PostingTimeValues => ({
  weekday: String(weekday),
  time,
  platform: platform ?? '',
});

export const sameTime = (a: PostingTimeValues, b: PostingTimeValues): boolean => a.weekday === b.weekday && a.time === b.time && a.platform === b.platform;

export function settingsFormValues(settings: CalendarSettings): CalendarSettingsFormValues {
  const goals = new Map(settings.weekly_goals.map((goal) => [goal.platform, String(goal.posts)]));
  return {
    quality_parameters: settings.quality_parameters.map((text) => ({ text })),
    quality_min_score: String(settings.quality_min_score),
    quality_auto_check: settings.quality_auto_check,
    labels: [...settings.labels],
    hashtag_groups: settings.hashtag_groups.map((group) => ({ name: group.name, hashtags: [...group.hashtags] })),
    posting_times: settings.posting_times.map(timeValues),
    weekly_goals: Object.fromEntries(PLATFORMS.map((platform) => [platform, goals.get(platform) ?? ''])) as Record<SocialPlatform, string>,
  };
}

const KNOWN = new Set<string>(PLATFORMS);
const isPlatform = (value: string): value is SocialPlatform => KNOWN.has(value);

export const settingsInput = (values: CalendarSettingsFormValues): CalendarSettingsInput => ({
  quality_parameters: uniqueTexts(values.quality_parameters.map((row) => row.text)),
  quality_min_score: Number(values.quality_min_score),
  quality_auto_check: values.quality_auto_check,
  labels: values.labels,
  hashtag_groups: values.hashtag_groups.map((group) => ({ name: group.name.trim(), hashtags: group.hashtags })),
  posting_times: values.posting_times.map(({ weekday, time, platform }) => ({ weekday: Number(weekday), time, platform: isPlatform(platform) ? platform : null })),
  weekly_goals: PLATFORMS.flatMap((platform) => (values.weekly_goals[platform] ? [{ platform, posts: Number(values.weekly_goals[platform]) }] : [])),
});

const isWhole = (text: string, min: number, max: number): boolean => {
  const number = Number(text);
  return text.trim() !== '' && Number.isInteger(number) && number >= min && number <= max;
};

const texts = (t: Translate, max: number, length: number) =>
  z
    .array(z.string().trim().max(length, t('marketing.planner.tooLong', { vars: { max: length } })))
    .max(max, t('marketing.planner.tooManyItems', { vars: { max } }));

const groupSchema = (t: Translate) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('marketing.planner.nameNeeded'))
      .max(SETTINGS_LIMITS.groupNameLength, t('marketing.planner.tooLong', { vars: { max: SETTINGS_LIMITS.groupNameLength } })),
    hashtags: texts(t, SETTINGS_LIMITS.hashtagsPerGroup, SETTINGS_LIMITS.hashtagLength).min(1, t('marketing.planner.hashtagsNeeded')),
  });

/** A group whose name another one before it already has. */
function addNameIssues(groups: { name: string }[], ctx: z.RefinementCtx, t: Translate) {
  const seen = new Set<string>();
  for (const [index, group] of groups.entries()) {
    const key = group.name.trim().toLowerCase();
    if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['hashtag_groups', index, 'name'], message: t('marketing.planner.nameTaken') });
    seen.add(key);
  }
}

function addGoalIssues(goals: Record<string, string>, ctx: z.RefinementCtx, t: Translate) {
  for (const [platform, posts] of Object.entries(goals)) {
    if (posts === '' || isWhole(posts, 1, SETTINGS_LIMITS.goal)) continue;
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['weekly_goals', platform], message: t('marketing.planner.goalRange', { vars: { max: SETTINGS_LIMITS.goal } }) });
  }
}

export const calendarSettingsSchema = (t: Translate) =>
  z
    .object({
      quality_parameters: z
        .array(z.object({ text: z.string().trim().max(SETTINGS_LIMITS.parameterLength, t('marketing.planner.tooLong', { vars: { max: SETTINGS_LIMITS.parameterLength } })) }))
        .max(SETTINGS_LIMITS.parameters, t('marketing.planner.tooManyItems', { vars: { max: SETTINGS_LIMITS.parameters } }))
        .refine((rows) => rows.some((row) => row.text !== ''), t('marketing.planner.keepOne')),
      quality_min_score: z.string().refine((value) => isWhole(value, 0, 100), t('marketing.planner.scoreRange')),
      quality_auto_check: z.boolean(),
      labels: texts(t, SETTINGS_LIMITS.labels, SETTINGS_LIMITS.labelLength),
      hashtag_groups: z.array(groupSchema(t)).max(SETTINGS_LIMITS.groups, t('marketing.planner.tooManyItems', { vars: { max: SETTINGS_LIMITS.groups } })),
      posting_times: z
        .array(z.object({ weekday: z.string(), time: z.string().min(1, t('marketing.planner.timeNeeded')), platform: z.string() }))
        .max(SETTINGS_LIMITS.times, t('marketing.planner.tooManyItems', { vars: { max: SETTINGS_LIMITS.times } })),
      weekly_goals: z.record(z.string(), z.string()),
    })
    .superRefine((values, ctx) => {
      addNameIssues(values.hashtag_groups, ctx, t);
      addGoalIssues(values.weekly_goals, ctx, t);
    });

export interface CalendarSettingsFormProps {
  settings: CalendarSettings;
  /** Only a manager saves; anyone else reads. */
  canEdit: boolean;
  onSubmit: (input: CalendarSettingsInput) => Promise<unknown>;
}
