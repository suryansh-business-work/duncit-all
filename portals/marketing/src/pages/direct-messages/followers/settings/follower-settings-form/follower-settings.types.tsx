import { z } from 'zod';
import type { Control } from 'react-hook-form';
import { TIME_OF_DAY_PATTERN } from '@duncit/forms';
import type { Translate } from '@duncit/shell';
import type { SocialFollowerSettings } from '../../queries';

/** The server refuses anything outside these (follower.settings.ts); the form says so first. */
export const FOLLOWER_LIMITS = {
  read_every_hours: { min: 1, max: 168 },
  x_read_limit: { min: 100, max: 20_000 },
  bulk_max: { min: 1, max: 100 },
  bulk_gap_seconds: { min: 10, max: 600 },
  bulk_person_gap_days: { min: 0, max: 90 },
  account_daily_limit: { min: 1, max: 500 },
} as const;

export type FollowerNumber = keyof typeof FOLLOWER_LIMITS;
export type FollowerSwitch = 'auto_read' | 'check_chats' | 'x_followers' | 'bulk_enabled';

export interface SectionProps {
  control: Control<SocialFollowerSettings>;
  disabled: boolean;
}

/** Each switch's and each number's words, written out in full so the translation gate sees each key. */
export const SWITCH_COPY: Record<FollowerSwitch, { label: string; hint: string }> = {
  auto_read: { label: 'marketing.followers.autoRead', hint: 'marketing.followers.autoReadHint' },
  check_chats: { label: 'marketing.followers.checkChats', hint: 'marketing.followers.checkChatsHint' },
  x_followers: { label: 'marketing.followers.xFollowers', hint: 'marketing.followers.xFollowersHint' },
  bulk_enabled: { label: 'marketing.followers.bulkEnabled', hint: 'marketing.followers.bulkEnabledHint' },
};

export const NUMBER_COPY: Record<FollowerNumber, { label: string; hint: string }> = {
  read_every_hours: { label: 'marketing.followers.readEveryHours', hint: 'marketing.followers.readEveryHoursHint' },
  x_read_limit: { label: 'marketing.followers.xReadLimit', hint: 'marketing.followers.xReadLimitHint' },
  bulk_max: { label: 'marketing.followers.bulkMax', hint: 'marketing.followers.bulkMaxHint' },
  bulk_gap_seconds: { label: 'marketing.followers.bulkGap', hint: 'marketing.followers.bulkGapHint' },
  bulk_person_gap_days: { label: 'marketing.followers.personGap', hint: 'marketing.followers.personGapHint' },
  account_daily_limit: { label: 'marketing.followers.dailyLimit', hint: 'marketing.followers.dailyLimitHint' },
};

/** Only the settings, however the server's answer is stored (it carries a __typename). */
export const settingsValues = (settings: SocialFollowerSettings): SocialFollowerSettings => ({
  auto_read: settings.auto_read,
  read_every_hours: settings.read_every_hours,
  check_chats: settings.check_chats,
  x_followers: settings.x_followers,
  x_read_limit: settings.x_read_limit,
  bulk_enabled: settings.bulk_enabled,
  bulk_max: settings.bulk_max,
  bulk_gap_seconds: settings.bulk_gap_seconds,
  bulk_person_gap_days: settings.bulk_person_gap_days,
  bulk_schedule: settings.bulk_schedule,
  bulk_from: settings.bulk_from,
  bulk_to: settings.bulk_to,
  account_daily_limit: settings.account_daily_limit,
});

/** A time nobody reads (any hour) may have been left empty; the server still takes a time. */
const timeOrMidnight = (time: string): string => (TIME_OF_DAY_PATTERN.test(time) ? time : '00:00');

export const settingsInput = (values: SocialFollowerSettings): SocialFollowerSettings => ({
  ...values,
  bulk_from: timeOrMidnight(values.bulk_from),
  bulk_to: timeOrMidnight(values.bulk_to),
});

/** An emptied box is no number: read as 0 it would be a setting nobody chose. */
const whole = (t: Translate, { min, max }: { min: number; max: number }) =>
  z.preprocess(
    (typed) => (typed === '' ? Number.NaN : typed),
    z.coerce
      .number(t('marketing.socialSettings.wholeNumber'))
      .int(t('marketing.socialSettings.wholeNumber'))
      .min(min, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
      .max(max, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
  );

/** Two different times of day, where the sends keep to hours; at any hour neither is read. */
function checkHours({ bulk_schedule: schedule, bulk_from: from, bulk_to: to }: Pick<SocialFollowerSettings, 'bulk_schedule' | 'bulk_from' | 'bulk_to'>, ctx: z.RefinementCtx, t: Translate): void {
  if (schedule === 'ALWAYS') return;
  const refuse = (field: 'bulk_from' | 'bulk_to', message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
  const fromSet = TIME_OF_DAY_PATTERN.test(from);
  if (!fromSet) refuse('bulk_from', t('marketing.followers.timeInvalid'));
  if (!TIME_OF_DAY_PATTERN.test(to)) refuse('bulk_to', t('marketing.followers.timeInvalid'));
  else if (fromSet && from === to) refuse('bulk_to', t('marketing.followers.timesDiffer'));
}

export const followerSettingsSchema = (t: Translate) =>
  z
    .object({
      auto_read: z.boolean(),
      read_every_hours: whole(t, FOLLOWER_LIMITS.read_every_hours),
      check_chats: z.boolean(),
      x_followers: z.boolean(),
      x_read_limit: whole(t, FOLLOWER_LIMITS.x_read_limit),
      bulk_enabled: z.boolean(),
      bulk_max: whole(t, FOLLOWER_LIMITS.bulk_max),
      bulk_gap_seconds: whole(t, FOLLOWER_LIMITS.bulk_gap_seconds),
      bulk_person_gap_days: whole(t, FOLLOWER_LIMITS.bulk_person_gap_days),
      bulk_schedule: z.enum(['ALWAYS', 'BETWEEN']),
      bulk_from: z.string(),
      bulk_to: z.string(),
      account_daily_limit: whole(t, FOLLOWER_LIMITS.account_daily_limit),
    })
    .superRefine((values, ctx) => checkHours(values, ctx, t));

export interface FollowerSettingsFormProps {
  settings: SocialFollowerSettings;
  canEdit: boolean;
  onSubmit: (input: SocialFollowerSettings) => Promise<void>;
}
