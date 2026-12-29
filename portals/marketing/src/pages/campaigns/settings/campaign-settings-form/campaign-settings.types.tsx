import { z } from 'zod';
import { TIME_OF_DAY_PATTERN } from '@duncit/forms';
import { isEmail } from '@duncit/regex';
import { CAMPAIGN_DEVICES, type CampaignDevice } from '@duncit/utils';
import type { T } from '../../labels';
import { addressesIn, addressesProblem } from '../../email/test-email-form';
import type { CampaignSettings } from '../queries';

/** The tabs, each with the settings it saves. */
export const SECTION_FIELDS = {
  general: ['quiet_enabled', 'quiet_from', 'quiet_to', 'attribution_days', 'utm_enabled', 'require_consent'],
  email: ['email_per_minute', 'email_cap_count', 'email_cap_days', 'email_reply_to', 'email_test_to'],
  whatsapp: ['whatsapp_per_minute', 'whatsapp_block_low_wallet', 'whatsapp_low_wallet'],
  app: ['app_per_minute', 'app_devices', 'popup_days'],
  social: ['social_sync_hours', 'social_insight_days'],
} as const satisfies Record<string, readonly (keyof CampaignSettings)[]>;

export type SettingsSection = keyof typeof SECTION_FIELDS;
export const SECTIONS = Object.keys(SECTION_FIELDS) as SettingsSection[];

/** The whole-number settings, with the limits the server holds them to. */
export const LIMITS = {
  attribution_days: [1, 90],
  email_per_minute: [1, 1000],
  email_cap_count: [0, 50],
  email_cap_days: [1, 90],
  whatsapp_per_minute: [1, 600],
  whatsapp_low_wallet: [0, 10_000_000],
  app_per_minute: [1, 100_000],
  popup_days: [1, 365],
  social_sync_hours: [1, 168],
  social_insight_days: [1, 365],
} as const satisfies Partial<Record<keyof CampaignSettings, readonly [number, number]>>;

export type NumberSetting = keyof typeof LIMITS;

/** What the fields hold: numbers as they are typed, addresses one to a line. */
export type CampaignSettingsValues = Omit<CampaignSettings, NumberSetting | 'email_test_to'> & Record<NumberSetting, string> & { email_test_to: string };

/** Money may have paise; everything else is counted whole. */
const DECIMAL: ReadonlySet<NumberSetting> = new Set<NumberSetting>(['whatsapp_low_wallet']);

function numberField(t: T, name: NumberSetting) {
  const [min, max] = LIMITS[name];
  const isNumber = (value: string) => value !== '' && (DECIMAL.has(name) ? Number.isFinite(Number(value)) : Number.isInteger(Number(value)));
  const vars = { min: min.toLocaleString(), max: max.toLocaleString() };
  return z
    .string()
    .trim()
    .refine((value) => isNumber(value) && Number(value) >= min && Number(value) <= max, t('marketing.campaigns.settings.numberBetween', { vars }));
}

const clock = (t: T) => z.string().regex(TIME_OF_DAY_PATTERN, t('marketing.campaigns.settings.timeInvalid'));

export const campaignSettingsSchema = (t: T) =>
  z
    .object({
      quiet_enabled: z.boolean(),
      quiet_from: clock(t),
      quiet_to: clock(t),
      attribution_days: numberField(t, 'attribution_days'),
      utm_enabled: z.boolean(),
      require_consent: z.boolean(),
      email_per_minute: numberField(t, 'email_per_minute'),
      email_cap_count: numberField(t, 'email_cap_count'),
      email_cap_days: numberField(t, 'email_cap_days'),
      email_reply_to: z
        .string()
        .trim()
        .refine((value) => !value || isEmail(value), t('marketing.campaigns.email.replyToInvalid')),
      email_test_to: z.string(),
      whatsapp_per_minute: numberField(t, 'whatsapp_per_minute'),
      whatsapp_block_low_wallet: z.boolean(),
      whatsapp_low_wallet: numberField(t, 'whatsapp_low_wallet'),
      app_per_minute: numberField(t, 'app_per_minute'),
      app_devices: z.array(z.enum(CAMPAIGN_DEVICES as [CampaignDevice, ...CampaignDevice[]])).min(1, t('marketing.campaigns.device.required')),
      popup_days: numberField(t, 'popup_days'),
      social_sync_hours: numberField(t, 'social_sync_hours'),
      social_insight_days: numberField(t, 'social_insight_days'),
    })
    .superRefine(({ email_test_to }, context) => {
      const problem = addressesProblem(t, addressesIn(email_test_to));
      if (problem) context.addIssue({ code: 'custom', path: ['email_test_to'], message: problem });
    });

export function toSettingsValues(settings: CampaignSettings): CampaignSettingsValues {
  const numbers = Object.fromEntries((Object.keys(LIMITS) as NumberSetting[]).map((name) => [name, String(settings[name])])) as Record<NumberSetting, string>;
  return { ...settings, ...numbers, email_test_to: settings.email_test_to.join('\n') };
}

/** One tab's settings as the API takes them; the others are left as they are. */
export function toSettingsInput(values: CampaignSettingsValues, section: SettingsSection): Partial<CampaignSettings> {
  const numbers = Object.fromEntries((Object.keys(LIMITS) as NumberSetting[]).map((name) => [name, Number(values[name])])) as Record<NumberSetting, number>;
  const all: CampaignSettings = { ...values, ...numbers, email_reply_to: values.email_reply_to.trim(), email_test_to: addressesIn(values.email_test_to) };
  return Object.fromEntries(SECTION_FIELDS[section].map((name) => [name, all[name]]));
}
