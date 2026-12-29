import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { fromZonedTime } from 'date-fns-tz';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import { CAMPAIGN_LIMITS, SETTING_RANGES } from './campaign.limits';
import { CAMPAIGN_DEVICES, DAY_MS } from './campaign.types';
import { CampaignSettingsModel, SETTINGS_DEFAULTS, type CampaignSettings } from './campaignSettings.model';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use a time such as 21:00');
const whole = ([min, max]: readonly [number, number]) => z.number().int().min(min).max(max);
const R = SETTING_RANGES;

/** What each setting may be. The Campaign Settings form checks the same. */
const schema = z
  .object({
    quiet_enabled: z.boolean(),
    quiet_from: clock,
    quiet_to: clock,
    attribution_days: whole(R.attribution_days),
    require_consent: z.boolean(),
    utm_enabled: z.boolean(),
    email_per_minute: whole(R.email_per_minute),
    email_cap_count: whole(R.email_cap_count),
    email_cap_days: whole(R.email_cap_days),
    email_reply_to: z.union([z.literal(''), z.email()]),
    email_test_to: z.array(z.email()).max(CAMPAIGN_LIMITS.testAddresses),
    whatsapp_per_minute: whole(R.whatsapp_per_minute),
    whatsapp_block_low_wallet: z.boolean(),
    whatsapp_low_wallet: z.number().min(R.whatsapp_low_wallet[0]).max(R.whatsapp_low_wallet[1]),
    app_per_minute: whole(R.app_per_minute),
    app_devices: z.array(z.enum(CAMPAIGN_DEVICES)).min(1),
    popup_days: whole(R.popup_days),
    social_sync_hours: whole(R.social_sync_hours),
    social_insight_days: whole(R.social_insight_days),
  })
  .partial()
  .strict();

/** Made anew each time: an upsert writes its timestamps onto the object it is given. */
const key = () => ({ singleton_key: 'campaigns' });

/** Read for every batch of a send, so kept for a moment. */
const CACHE_MS = 15_000;
let cached: { at: number; value: CampaignSettings } | null = null;

/** The stored settings over the defaults: one added since the document was saved reads as its default. */
function toSettings(doc: Partial<CampaignSettings> | null): CampaignSettings {
  const keys = Object.keys(SETTINGS_DEFAULTS) as (keyof CampaignSettings)[];
  const stored = keys.filter((key) => doc?.[key] !== undefined && doc[key] !== null).map((key) => [key, doc?.[key]]);
  return { ...SETTINGS_DEFAULTS, ...(Object.fromEntries(stored) as Partial<CampaignSettings>) };
}

export async function campaignSettings(): Promise<CampaignSettings> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const value = toSettings(await CampaignSettingsModel.findOne(key()).lean<CampaignSettings>());
  cached = { at: Date.now(), value };
  return value;
}

/** Forget what was read — after a save, and between tests. */
export const forgetCampaignSettings = (): void => {
  cached = null;
};

export async function updateCampaignSettings(input: unknown): Promise<CampaignSettings> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    const field = path.join('.');
    throw new GraphQLError(`${field || 'Settings'}: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field } });
  }
  await CampaignSettingsModel.updateOne(key(), { $set: parsed.data, $setOnInsert: key() }, { upsert: true });
  forgetCampaignSettings();
  return campaignSettings();
}

/** When a held message may go out, or null when it may go out now. */
export function quietUntil(settings: CampaignSettings, now = new Date()): Date | null {
  const { quiet_enabled, quiet_from, quiet_to } = settings;
  if (!quiet_enabled || quiet_from === quiet_to) return null;
  const time = appFormat(now, 'HH:mm');
  const overnight = quiet_from > quiet_to;
  const quiet = overnight ? time >= quiet_from || time < quiet_to : time >= quiet_from && time < quiet_to;
  if (!quiet) return null;
  // The evening half of an overnight window ends tomorrow; everything else ends today.
  const endsTomorrow = overnight && time >= quiet_from;
  const day = appFormat(endsTomorrow ? new Date(now.getTime() + DAY_MS) : now, 'yyyy-MM-dd');
  return fromZonedTime(`${day}T${quiet_to}:00`, getAppTimeZone());
}
