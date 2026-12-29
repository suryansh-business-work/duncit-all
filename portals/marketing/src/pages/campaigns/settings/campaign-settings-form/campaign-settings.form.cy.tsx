import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { campaignSettingsSchema, LIMITS, SECTIONS, SECTION_FIELDS, toSettingsInput, toSettingsValues, type CampaignSettingsValues } from '.';
import type { CampaignSettings } from '../queries';
import { numberCopy, sectionLabel } from '../settings-copy';
import type { NumberSetting } from './campaign-settings.types';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const settings: CampaignSettings = {
  quiet_enabled: false,
  quiet_from: '21:00',
  quiet_to: '09:00',
  attribution_days: 7,
  utm_enabled: true,
  email_per_minute: 120,
  email_cap_count: 0,
  email_cap_days: 7,
  email_reply_to: '',
  email_test_to: ['qa@duncit.com', 'asha@example.com'],
  whatsapp_per_minute: 60,
  whatsapp_block_low_wallet: true,
  whatsapp_low_wallet: 500,
  app_per_minute: 3000,
  app_devices: ['WEB', 'ANDROID', 'IOS'],
  popup_days: 7,
  social_sync_hours: 6,
  social_insight_days: 60,
  require_consent: false,
};

const problems = (over: Partial<CampaignSettingsValues>): Record<string, string> => {
  const result = campaignSettingsSchema(t).safeParse({ ...toSettingsValues(settings), ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

const NUMBERS = Object.keys(LIMITS) as NumberSetting[];

describe('campaignSettingsSchema', () => {
  it('lets the settings as they are through', () => {
    expect(problems({})).toEqual({});
  });

  it.each(NUMBERS)('holds %s to the server’s limits', (name) => {
    const [min, max] = LIMITS[name];
    expect(problems({ [name]: String(min) })).toEqual({});
    expect(problems({ [name]: String(max) })).toEqual({});
    const message = `Enter a number from ${min.toLocaleString()} to ${max.toLocaleString()}`;
    expect(problems({ [name]: String(min - 1) })).toEqual({ [name]: message });
    expect(problems({ [name]: String(max + 1) })).toEqual({ [name]: message });
    expect(problems({ [name]: '' })).toEqual({ [name]: message });
    expect(problems({ [name]: 'ten' })).toEqual({ [name]: message });
  });

  it('counts everything whole but money', () => {
    expect(Object.keys(problems({ email_per_minute: '2.5' }))).toEqual(['email_per_minute']);
    expect(problems({ whatsapp_low_wallet: '99.5' })).toEqual({});
  });

  it.each(['', '9:00', '24:00', '09:60', 'noon'])('refuses the time %j', (time) => {
    expect(problems({ quiet_from: time })).toEqual({ quiet_from: 'Enter a time such as 21:00' });
  });

  it('needs addresses that are ones, and a device', () => {
    expect(problems({ email_reply_to: 'care' })).toEqual({ email_reply_to: 'Enter a valid email address' });
    expect(problems({ email_test_to: 'qa@duncit.com, care' })).toEqual({ email_test_to: 'care is not a valid email address' });
    expect(problems({ email_test_to: '' })).toEqual({});
    expect(problems({ app_devices: [] })).toEqual({ app_devices: 'Pick at least one device' });
  });
});

describe('one tab at a time', () => {
  it('every setting is on exactly one tab, and every tab and number has its words', () => {
    const fields = SECTIONS.flatMap((section) => [...SECTION_FIELDS[section]]);
    expect([...fields].sort((a, b) => a.localeCompare(b))).toEqual(Object.keys(settings).sort((a, b) => a.localeCompare(b)));
    const words = [...SECTIONS.map((section) => sectionLabel(t, section)), ...NUMBERS.flatMap((name) => Object.values(numberCopy(t, name)))];
    expect(words.filter((text) => text.includes('marketing.'))).toEqual([]);
  });

  it('sends its own settings as the server takes them', () => {
    const values = { ...toSettingsValues(settings), email_per_minute: '90', email_reply_to: ' care@duncit.com ', attribution_days: '14' };
    expect(toSettingsInput(values, 'email')).toEqual({ email_per_minute: 90, email_cap_count: 0, email_cap_days: 7, email_reply_to: 'care@duncit.com', email_test_to: ['qa@duncit.com', 'asha@example.com'] });
    expect(toSettingsInput(values, 'social')).toEqual({ social_sync_hours: 6, social_insight_days: 60 });
  });

  it('holds numbers as they are typed, and addresses one to a line', () => {
    expect(toSettingsValues(settings)).toMatchObject({ email_per_minute: '120', whatsapp_low_wallet: '500', email_test_to: 'qa@duncit.com\nasha@example.com' });
  });
});
