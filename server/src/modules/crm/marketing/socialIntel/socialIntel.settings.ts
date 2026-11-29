import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';

/**
 * Marketing › Social › Social Intelligence › Settings: how much of a profile
 * is read, how long a read is reused, how many reads an hour Duncit allows
 * itself, and the words the content rules look for. One document.
 */
export interface SocialIntelSettings {
  /** Recent posts read per profile. */
  media_sample: number;
  /** Hours a profile read is reused before Meta is asked again. */
  cache_hours: number;
  /** Business Discovery reads Duncit allows itself per hour, under Meta's own limit. */
  hourly_request_budget: number;
  /** An engagement rate above this percentage is flagged for a person to look at. */
  anomaly_rate_pct: number;
  /** Days an Instagram finding is shown as fresh evidence. */
  evidence_valid_days: number;
  /** Sites whose links count as a booking or registration link. */
  booking_domains: string[];
  /** Words that mark a caption as being about an event. */
  event_terms: string[];
}

export const SOCIAL_INTEL_LIMITS = {
  media_sample: { min: 5, max: 100 },
  cache_hours: { min: 1, max: 168 },
  hourly_request_budget: { min: 10, max: 2000 },
  anomaly_rate_pct: { min: 1, max: 100 },
  evidence_valid_days: { min: 1, max: 365 },
  list: { items: 100, length: 60 },
} as const;

export const SOCIAL_INTEL_DEFAULTS: Readonly<SocialIntelSettings> = {
  media_sample: 25,
  cache_hours: 12,
  hourly_request_budget: 150,
  anomaly_rate_pct: 20,
  evidence_valid_days: 30,
  booking_domains: [
    'bookmyshow.com',
    'insider.in',
    'district.in',
    'allevents.in',
    'townscript.com',
    'eventbrite.',
    'skillboxes.com',
    'meetup.com',
    'konfhub.com',
    'highape.com',
    'lu.ma',
    'luma.com',
    'rzp.io',
    'pages.razorpay.com',
    'forms.gle',
    'docs.google.com/forms',
    'tally.so',
    'typeform.com',
    'explara.com',
    'unstop.com',
  ],
  event_terms: [
    'workshop',
    'workshops',
    'event',
    'events',
    'meetup',
    'meetups',
    'show',
    'shows',
    'showcase',
    'performance',
    'performances',
    'play',
    'staging',
    'natak',
    'screening',
    'festival',
    'fest',
    'session',
    'sessions',
    'masterclass',
    'open mic',
    'audition',
    'auditions',
    'concert',
    'gig',
    'tickets',
    'register',
    'registration',
    'registrations',
    'rsvp',
    'retreat',
    'trek',
    'exhibition',
    'competition',
    'tournament',
    'hackathon',
    'bootcamp',
    'premiere',
    'recital',
    'mehfil',
  ],
};

const { list } = SOCIAL_INTEL_LIMITS;
const words = z
  .array(z.string().trim().min(2).max(list.length))
  .max(list.items)
  .transform((values) => [...new Set(values.map((value) => value.toLowerCase()))]);

const between = (limits: { min: number; max: number }) => z.number().int().min(limits.min).max(limits.max);

/** What a save may hold — the settings form carries the same bounds. */
export const socialIntelSettingsInput = z
  .object({
    media_sample: between(SOCIAL_INTEL_LIMITS.media_sample),
    cache_hours: between(SOCIAL_INTEL_LIMITS.cache_hours),
    hourly_request_budget: between(SOCIAL_INTEL_LIMITS.hourly_request_budget),
    anomaly_rate_pct: between(SOCIAL_INTEL_LIMITS.anomaly_rate_pct),
    evidence_valid_days: between(SOCIAL_INTEL_LIMITS.evidence_valid_days),
    booking_domains: words,
    event_terms: words.refine((values) => values.length > 0, 'Keep at least one event word.'),
  })
  .strict();

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    media_sample: { type: Number, default: SOCIAL_INTEL_DEFAULTS.media_sample },
    cache_hours: { type: Number, default: SOCIAL_INTEL_DEFAULTS.cache_hours },
    hourly_request_budget: { type: Number, default: SOCIAL_INTEL_DEFAULTS.hourly_request_budget },
    anomaly_rate_pct: { type: Number, default: SOCIAL_INTEL_DEFAULTS.anomaly_rate_pct },
    evidence_valid_days: { type: Number, default: SOCIAL_INTEL_DEFAULTS.evidence_valid_days },
    booking_domains: { type: [String], default: () => [...SOCIAL_INTEL_DEFAULTS.booking_domains] },
    event_terms: { type: [String], default: () => [...SOCIAL_INTEL_DEFAULTS.event_terms] },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SocialIntelSettingsModel = model('SocialIntelSettings', settingsSchema, 'social_intel_settings');

const CACHE_TTL_MS = 30_000;
let cached: { at: number; value: SocialIntelSettings } | null = null;

function pick(doc: Partial<SocialIntelSettings> | null): SocialIntelSettings {
  const out: SocialIntelSettings = {
    ...SOCIAL_INTEL_DEFAULTS,
    booking_domains: [...SOCIAL_INTEL_DEFAULTS.booking_domains],
    event_terms: [...SOCIAL_INTEL_DEFAULTS.event_terms],
  };
  if (!doc) return out;
  for (const key of Object.keys(SOCIAL_INTEL_DEFAULTS) as (keyof SocialIntelSettings)[]) {
    const value = doc[key];
    if (value !== undefined && value !== null) Object.assign(out, { [key]: value });
  }
  return out;
}

export async function loadSocialIntelSettings(now = Date.now()): Promise<SocialIntelSettings> {
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;
  const doc = await SocialIntelSettingsModel.findOne({ key: 'default' }).lean<Partial<SocialIntelSettings>>();
  cached = { at: now, value: pick(doc) };
  return cached.value;
}

export const resetSocialIntelSettingsCache = () => {
  cached = null;
};

export async function saveSocialIntelSettings(input: unknown, userId: string): Promise<SocialIntelSettings> {
  const parsed = socialIntelSettingsInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new GraphQLError(`${issue?.path.join('.') || 'settings'}: ${issue?.message ?? 'invalid value'}`, {
      extensions: { code: 'BAD_USER_INPUT', errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
    });
  }
  await SocialIntelSettingsModel.updateOne({ key: 'default' }, { $set: { ...parsed.data, updated_by: userId } }, { upsert: true });
  resetSocialIntelSettingsCache();
  return loadSocialIntelSettings();
}
