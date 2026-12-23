import { z } from 'zod';

import type { Translate } from './translate';

/**
 * Engagement console: a call logged against an onboarded partner, a Marketing
 * audience made from a list of them, and when a partner counts as inactive.
 * The limits and outcomes are the server's own (mirrored in
 * partnerEngagement.actions.ts and partnerEngagement.settings.ts: change both),
 * so the form and the API refuse the same values.
 */

/** How a call with a partner went. */
export const ENGAGEMENT_CALL_OUTCOMES = [
  'CONNECTED',
  'NO_ANSWER',
  'BUSY',
  'CALL_BACK',
  'NOT_INTERESTED',
  'WRONG_NUMBER',
] as const;
export type EngagementCallOutcome = (typeof ENGAGEMENT_CALL_OUTCOMES)[number];

export const ENGAGEMENT_NOTE_MAX = 1000;
/** A call longer than this many minutes is a typing mistake. */
export const ENGAGEMENT_CALL_MINUTES_MAX = 600;
export const ENGAGEMENT_AUDIENCE_NAME_MAX = 120;
export const ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX = 500;
/** The most partners one audience can be made from at once. */
export const ENGAGEMENT_AUDIENCE_MAX_PARTNERS = 1000;
/** A partner with no activity for this many days counts as inactive (server: INACTIVE_DAYS_BOUNDS). */
export const ENGAGEMENT_INACTIVE_DAYS = { min: 1, max: 365 } as const;

/** Typed text that must read as a whole number from min to max; the output is that number. */
const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((raw) => {
      const n = Number(raw);
      return raw !== '' && Number.isInteger(n) && n >= min && n <= max;
    }, message)
    .transform(Number);

/** What the call form holds while it is typed in: the minutes stay text until the schema reads them. */
export interface EngagementCallLogValues {
  /** One of ENGAGEMENT_CALL_OUTCOMES once picked; blank until then. */
  outcome: string;
  minutes: string;
  notes: string;
}

export const makeEngagementCallLogSchema = (t: Translate) =>
  z.object({
    // Typed in as text (blank until one is picked), read out as one of the outcomes.
    outcome: z.string().pipe(z.enum(ENGAGEMENT_CALL_OUTCOMES, { error: t('engagement.call.outcomeRequired') })),
    minutes: wholeNumber(0, ENGAGEMENT_CALL_MINUTES_MAX, t('engagement.call.minutesInvalid')),
    notes: z.string().trim().max(ENGAGEMENT_NOTE_MAX, t('engagement.call.notesTooLong')),
  });

export type EngagementCallLogOutput = z.output<ReturnType<typeof makeEngagementCallLogSchema>>;

export interface EngagementAudienceValues {
  name: string;
  description: string;
}

export const makeEngagementAudienceSchema = (t: Translate) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('engagement.audience.nameRequired'))
      .max(ENGAGEMENT_AUDIENCE_NAME_MAX, t('engagement.audience.nameTooLong')),
    description: z.string().trim().max(ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX, t('engagement.audience.descriptionTooLong')),
  });

/** Engagement > Settings while it is typed in. */
export interface EngagementSettingsValues {
  inactive_after_days: string;
  highlight_inactive: boolean;
}

export const makeEngagementSettingsSchema = (t: Translate) => {
  const { min, max } = ENGAGEMENT_INACTIVE_DAYS;
  return z.object({
    inactive_after_days: wholeNumber(min, max, t('engagement.settings.daysInvalid', { vars: { min, max } })),
    highlight_inactive: z.boolean(),
  });
};

export type EngagementSettingsOutput = z.output<ReturnType<typeof makeEngagementSettingsSchema>>;
