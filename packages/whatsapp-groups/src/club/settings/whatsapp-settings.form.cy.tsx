import { describe, expect, it } from 'vitest';
import { DIRECTORY_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/app-settings';
import { settingsSchema, toSettingsForm, toSettingsInput, type SettingsForm } from './whatsapp-settings.types';
import type { WhatsappSettings } from '../queries';

// The real copy, so a message that reads wrong here reads wrong in the console too.
const { t } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(DIRECTORY_BUNDLE) });
const messages = {
  pickGroup: t('directory.clubs.whatsapp.rules.pickGroup'),
  interval: t('directory.clubs.whatsapp.rules.interval'),
  tooLong: (max: number) => t('directory.clubs.whatsapp.rules.tooLong', { vars: { max } }),
  onePrimary: t('directory.clubs.whatsapp.rules.onePrimary'),
  every: t('directory.clubs.whatsapp.rules.every'),
};
const schema = settingsSchema(messages);

const stored: WhatsappSettings = {
  club_id: 'c1',
  enabled: true,
  paused: false,
  group_provider: 'OPENWA',
  individual_provider: 'AISENSY',
  destinations: [{ id: 'd1', account_key: 'default', account_phone: '9198', group_jid: '1203@g.us', community_jid: '', group_name: 'G', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }],
  triggers: [
    { trigger: 'MEMBER_JOINED', enabled: true },
    { trigger: 'POD_SOLD_OUT', enabled: false },
  ],
  announcement_template: 'A',
  welcome_template: 'W',
  follower_update_mode: 'OFF',
  follower_update_every: 5,
  last_follower_message_at: null,
  updated_at: null,
};

const form = (over: Partial<SettingsForm> = {}): SettingsForm => ({ ...toSettingsForm(stored), ...over });
const issues = (value: unknown) => {
  const parsed = schema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe('the settings form', () => {
  it('reads a stored club and gives the server back the same groups and triggers', () => {
    const values = toSettingsForm(stored);
    expect(values.destinations[0].group).toBe('default|1203@g.us');
    expect(toSettingsInput(values)).toEqual({
      enabled: true,
      paused: false,
      group_provider: 'OPENWA',
      destinations: [{ account_key: 'default', group_jid: '1203@g.us', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }],
      triggers: stored.triggers,
      announcement_template: 'A',
      welcome_template: 'W',
      follower_update_mode: 'OFF',
      follower_update_every: 5,
    });
  });

  it('takes every 2 to 100 bookings for followers, and refuses anything else', () => {
    expect(issues({ ...form(), follower_update_mode: 'EVERY_N_JOINS', follower_update_every: '3' })).toEqual([]);
    expect(issues({ ...form(), follower_update_every: 1 })).toEqual(['Use 2 to 100 bookings.']);
    expect(issues({ ...form(), follower_update_every: 101 })).toEqual(['Use 2 to 100 bookings.']);
  });

  it('makes a lone group primary', () => {
    const values = form({ destinations: [{ group: 'default|1203@g.us', primary: false, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }] });
    expect(toSettingsInput(values).destinations[0].primary).toBe(true);
  });

  it('accepts the boxes as typed and turns numbers into numbers', () => {
    const parsed = schema.parse({ ...form(), destinations: [{ group: 'default|1203@g.us', primary: true, enabled: true, batch_minutes: '15', min_interval_minutes: '30' }] });
    expect(parsed.destinations[0]).toMatchObject({ batch_minutes: 15, min_interval_minutes: 30 });
  });

  it.each([
    ['no group picked', { destinations: [{ group: '', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }] }, 'Pick a group.'],
    ['a window the list does not offer', { destinations: [{ group: 'a|b', primary: true, enabled: true, batch_minutes: 7, min_interval_minutes: 10 }] }, 'Use a value the list offers.'],
    ['an interval under a minute', { destinations: [{ group: 'a|b', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 0 }] }, 'Use a value the list offers.'],
    ['two primaries', { destinations: [{ group: 'a|b', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }, { group: 'a|c', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }] }, 'Mark exactly one group as primary.'],
    ['a template that is too long', { announcement_template: 'x'.repeat(3001) }, 'Keep it under 3000 characters.'],
  ])('refuses %s', (_what, over, message) => {
    expect(issues({ ...form(), ...over })).toContain(message);
  });
});
