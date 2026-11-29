import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialIntelSettings, SocialIntelSettingsInput } from '../intelligence/intelligence.queries';

/** The server refuses anything outside these (socialIntel.settings.ts); the form says so first. */
export const INTEL_LIMITS = {
  media_sample: { min: 5, max: 100 },
  cache_hours: { min: 1, max: 168 },
  hourly_request_budget: { min: 10, max: 2000 },
  anomaly_rate_pct: { min: 1, max: 100 },
  evidence_valid_days: { min: 1, max: 365 },
  list: { items: 100, length: 60, minLength: 2 },
} as const;

type NumberField = 'media_sample' | 'cache_hours' | 'hourly_request_budget' | 'anomaly_rate_pct' | 'evidence_valid_days';

/** The two word lists are typed as one comma-separated line each. */
export interface SocialIntelSettingsValues extends Record<NumberField, number> {
  booking_domains: string;
  event_terms: string;
}

/** "BookMyShow.com, insider.in ,bookmyshow.com" → ["bookmyshow.com", "insider.in"]: trimmed, lower-cased, once each. */
export const wordList = (line: string): string[] => [
  ...new Set(
    line
      .split(',')
      .map((word) => word.trim().toLowerCase())
      .filter(Boolean)
  ),
];

export const intelFormValues = (settings: SocialIntelSettings): SocialIntelSettingsValues => ({
  media_sample: settings.media_sample,
  cache_hours: settings.cache_hours,
  hourly_request_budget: settings.hourly_request_budget,
  anomaly_rate_pct: settings.anomaly_rate_pct,
  evidence_valid_days: settings.evidence_valid_days,
  booking_domains: settings.booking_domains.join(', '),
  event_terms: settings.event_terms.join(', '),
});

export const intelInput = (values: SocialIntelSettingsValues): SocialIntelSettingsInput => ({
  ...values,
  booking_domains: wordList(values.booking_domains),
  event_terms: wordList(values.event_terms),
});

const whole = (t: Translate, { min, max }: { min: number; max: number }) =>
  z.coerce
    .number()
    .int(t('marketing.socialIntel.wholeNumber'))
    .min(min, t('marketing.socialIntel.numberRange', { vars: { min, max } }))
    .max(max, t('marketing.socialIntel.numberRange', { vars: { min, max } }));

const words = (t: Translate, required: boolean) => {
  const { items, length, minLength } = INTEL_LIMITS.list;
  return z
    .string()
    .refine((line) => !required || wordList(line).length > 0, t('marketing.socialIntel.listRequired'))
    .refine((line) => wordList(line).length <= items, t('marketing.socialIntel.listTooLong', { vars: { max: items } }))
    .refine((line) => wordList(line).every((word) => word.length >= minLength && word.length <= length), t('marketing.socialIntel.wordLength', { vars: { min: minLength, max: length } }));
};

export const intelSettingsSchema = (t: Translate) =>
  z.object({
    media_sample: whole(t, INTEL_LIMITS.media_sample),
    cache_hours: whole(t, INTEL_LIMITS.cache_hours),
    hourly_request_budget: whole(t, INTEL_LIMITS.hourly_request_budget),
    anomaly_rate_pct: whole(t, INTEL_LIMITS.anomaly_rate_pct),
    evidence_valid_days: whole(t, INTEL_LIMITS.evidence_valid_days),
    booking_domains: words(t, false),
    event_terms: words(t, true),
  });

export interface SocialIntelSettingsFormProps {
  settings: SocialIntelSettings;
  /** Only a marketing manager may change them; everyone else reads them. */
  canEdit: boolean;
  onSubmit: (input: SocialIntelSettingsInput) => Promise<void>;
}
