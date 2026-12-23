import { z } from 'zod';
import { CLOCK_TIME } from '@duncit/regex';
import type { Translate } from '@duncit/forms/schemas';
import type { WarmupSettingsData } from '../queries';

/** The warm-up schedule as the form edits it: every field of the settings but the tag, which the server makes. */
export type WarmupSettingsValues = Omit<WarmupSettingsData, 'tag'>;

/** The same limits the server checks (warmup.constants LIMITS). */
export const SETTINGS_LIMITS = { perDayMax: 100, rampMax: 10, replyRateMax: 100, failureRateMax: 50, labelMin: 2, labelMax: 40 } as const;

export const WARMUP_LANGUAGES = ['en', 'hinglish', 'hi'] as const;

/** Only the input's fields: the query's result also carries the tag and Apollo's __typename, which the mutation refuses. */
export const toValues = (s: WarmupSettingsData): WarmupSettingsValues => ({
  start_per_day: s.start_per_day,
  ramp_per_day: s.ramp_per_day,
  max_per_day: s.max_per_day,
  reply_rate: s.reply_rate,
  weekdays_only: s.weekdays_only,
  window_start: s.window_start,
  window_end: s.window_end,
  timezone: s.timezone,
  label_name: s.label_name,
  languages: [...s.languages],
  pause_failure_rate: s.pause_failure_rate,
});

const isTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const makeWarmupSettingsSchema = (t: Translate) => {
  const whole = (max: number, min = 0) => {
    const message = t('emailWarmup.settings.wholeNumber', { vars: { min, max } });
    return z.number({ error: message }).int(message).min(min, message).max(max, message);
  };
  const clock = z.string().regex(CLOCK_TIME, t('emailWarmup.settings.timeFormat'));
  return z
    .object({
      start_per_day: whole(SETTINGS_LIMITS.perDayMax, 1),
      ramp_per_day: whole(SETTINGS_LIMITS.rampMax),
      max_per_day: whole(SETTINGS_LIMITS.perDayMax, 1),
      reply_rate: whole(SETTINGS_LIMITS.replyRateMax),
      weekdays_only: z.boolean(),
      window_start: clock,
      window_end: clock,
      timezone: z.string().refine(isTimeZone, t('emailWarmup.settings.timezoneInvalid')),
      label_name: z.string().trim().min(SETTINGS_LIMITS.labelMin, t('emailWarmup.settings.labelLength')).max(SETTINGS_LIMITS.labelMax, t('emailWarmup.settings.labelLength')),
      languages: z.array(z.enum(WARMUP_LANGUAGES)).min(1, t('emailWarmup.settings.languagesRequired')),
      pause_failure_rate: whole(SETTINGS_LIMITS.failureRateMax, 1),
    })
    .refine((v) => v.max_per_day >= v.start_per_day, { path: ['max_per_day'], message: t('emailWarmup.settings.maxBelowStart') })
    .refine((v) => v.window_end > v.window_start, { path: ['window_end'], message: t('emailWarmup.settings.windowOrder') });
};
