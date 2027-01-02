import { describe, expect, it } from 'vitest';

import {
  CLUB_WA_BLANK_DESTINATION,
  CLUB_WA_VIEW_TITLE_KEY,
  CLUB_WA_VIEWS,
  clubWaGroupsCaption,
  clubWaLogCaption,
  clubWaStatusCaption,
  clubWaTriggersCaption,
  clubWaViewOf,
  clubWaViewOfErrors,
  isClubWaFormView,
  CLUB_WA_TRIGGERS,
  clubWaFollowerMessageDefaults,
  clubWaFollowerMessages,
  clubWaGroupKey,
  clubWaSettingsMessages,
  makeClubWaFollowerMessageSchema,
  makeClubWaSettingsSchema,
  toClubWaFollowerMessageInput,
  toClubWaSettingsForm,
  toClubWaSettingsInput,
  type ClubWaSettingsSource,
  type ClubWaSettingsValues,
  type Translate,
} from '../src/schemas';

/** Echoes the key and its vars, so a test can see which sentence a rule chose. */
const t: Translate = (key, options) => (options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key);

const settingsSchema = makeClubWaSettingsSchema(clubWaSettingsMessages(t));

const stored: ClubWaSettingsSource = {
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

const form = (over: Partial<ClubWaSettingsValues> = {}): ClubWaSettingsValues => ({ ...toClubWaSettingsForm(stored), ...over });
const row = (over: Partial<ClubWaSettingsValues['destinations'][number]> = {}) => ({ group: 'a|b', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10, ...over });
const issues = (value: unknown) => {
  const parsed = settingsSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe('clubWaSettingsMessages', () => {
  it('reads every rule from the directory.clubs.whatsapp.rules keys', () => {
    const m = clubWaSettingsMessages(t);
    expect(m.pickGroup).toBe('directory.clubs.whatsapp.rules.pickGroup');
    expect(m.interval).toBe('directory.clubs.whatsapp.rules.interval');
    expect(m.onePrimary).toBe('directory.clubs.whatsapp.rules.onePrimary');
    expect(m.every).toBe('directory.clubs.whatsapp.rules.every');
    expect(m.tooLong(3000)).toBe('directory.clubs.whatsapp.rules.tooLong {"max":3000}');
  });
});

describe('the club WhatsApp settings rules', () => {
  it('reads a stored club and gives the server back the same groups and triggers', () => {
    const values = toClubWaSettingsForm(stored);
    expect(values.destinations[0]?.group).toBe('default|1203@g.us');
    expect(toClubWaSettingsInput(values)).toEqual({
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

  it('makes a lone group primary and keeps the pick of several as made', () => {
    expect(toClubWaSettingsInput(form({ destinations: [row({ primary: false })] })).destinations[0]?.primary).toBe(true);
    const two = toClubWaSettingsInput(form({ destinations: [row({ primary: false }), row({ group: 'a|c' })] }));
    expect(two.destinations.map((entry) => entry.primary)).toEqual([false, true]);
  });

  it('splits a pick without a separator into an account and an empty group', () => {
    expect(toClubWaSettingsInput(form({ destinations: [row({ group: 'only' })] })).destinations[0]).toMatchObject({ account_key: 'only', group_jid: '' });
  });

  it('accepts the boxes as typed and turns numbers into numbers', () => {
    const parsed = settingsSchema.parse({ ...form(), follower_update_every: '3', destinations: [{ ...row(), batch_minutes: '15', min_interval_minutes: '30' }] });
    expect(parsed.destinations[0]).toMatchObject({ batch_minutes: 15, min_interval_minutes: 30 });
    expect(parsed.follower_update_every).toBe(3);
  });

  it('takes every 2 to 100 bookings for followers, and refuses anything else', () => {
    expect(issues({ ...form(), follower_update_mode: 'EVERY_N_JOINS', follower_update_every: 2 })).toEqual([]);
    expect(issues({ ...form(), follower_update_every: 100 })).toEqual([]);
    expect(issues({ ...form(), follower_update_every: 1 })).toEqual(['directory.clubs.whatsapp.rules.every']);
    expect(issues({ ...form(), follower_update_every: 101 })).toEqual(['directory.clubs.whatsapp.rules.every']);
    expect(issues({ ...form(), follower_update_every: 2.5 })).toEqual(['directory.clubs.whatsapp.rules.every']);
  });

  it('takes an interval of 1 to 1440 whole minutes', () => {
    expect(issues({ ...form(), destinations: [row({ min_interval_minutes: 1 })] })).toEqual([]);
    expect(issues({ ...form(), destinations: [row({ min_interval_minutes: 1440 })] })).toEqual([]);
    expect(issues({ ...form(), destinations: [row({ min_interval_minutes: 1441 })] })).toEqual(['directory.clubs.whatsapp.rules.interval']);
    expect(issues({ ...form(), destinations: [row({ min_interval_minutes: 1.5 })] })).toEqual(['directory.clubs.whatsapp.rules.interval']);
  });

  it.each([
    ['no group picked', { destinations: [row({ group: '' })] }, 'directory.clubs.whatsapp.rules.pickGroup'],
    ['a window the list does not offer', { destinations: [row({ batch_minutes: 7 })] }, 'directory.clubs.whatsapp.rules.interval'],
    ['an interval under a minute', { destinations: [row({ min_interval_minutes: 0 })] }, 'directory.clubs.whatsapp.rules.interval'],
    ['two primaries', { destinations: [row(), row({ group: 'a|c' })] }, 'directory.clubs.whatsapp.rules.onePrimary'],
    ['no primary among several', { destinations: [row({ primary: false }), row({ group: 'a|c', primary: false })] }, 'directory.clubs.whatsapp.rules.onePrimary'],
    ['an announcement that is too long', { announcement_template: 'x'.repeat(3001) }, 'directory.clubs.whatsapp.rules.tooLong {"max":3000}'],
    ['a welcome that is too long', { welcome_template: 'x'.repeat(1001) }, 'directory.clubs.whatsapp.rules.tooLong {"max":1000}'],
  ])('refuses %s', (_what, over, message) => {
    expect(issues({ ...form(), ...over })).toContain(message);
  });

  it('refuses more than ten groups and a trigger the server does not know', () => {
    const eleven = Array.from({ length: 11 }, (_, index) => row({ group: `a|${index}`, primary: index === 0 }));
    expect(settingsSchema.safeParse({ ...form(), destinations: eleven }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...form(), triggers: [{ trigger: 'NOPE', enabled: true }] }).success).toBe(false);
  });

  it('starts a new group switched on, not primary, gathering 5 minutes, 10 apart', () => {
    expect(CLUB_WA_BLANK_DESTINATION).toEqual({ group: '', primary: false, enabled: true, batch_minutes: 5, min_interval_minutes: 10 });
    expect(clubWaGroupKey('acc', '1@g.us')).toBe('acc|1@g.us');
    expect(CLUB_WA_TRIGGERS).toHaveLength(10);
  });
});

describe('the follower update rules', () => {
  const schema = makeClubWaFollowerMessageSchema(clubWaFollowerMessages(t));
  const first = (value: unknown) => schema.safeParse(value).error?.issues[0]?.message;

  it('reads its sentences from the directory.clubs.whatsapp.message keys', () => {
    expect(clubWaFollowerMessages(t)).toEqual({
      short: 'directory.clubs.whatsapp.message.short',
      long: 'directory.clubs.whatsapp.message.long',
      https: 'directory.clubs.whatsapp.message.https',
    });
  });

  it('takes an update of 10 to 500 characters, with or without an https link', () => {
    expect(schema.parse({ update: '  Gate 2 this Sunday  ', link: '' })).toEqual({ update: 'Gate 2 this Sunday', link: '' });
    expect(schema.safeParse({ update: 'x'.repeat(500), link: 'https://duncit.com' }).success).toBe(true);
    expect(schema.safeParse(clubWaFollowerMessageDefaults).success).toBe(false);
  });

  it('refuses a short or long update and a link that is not https', () => {
    expect(first({ update: 'short', link: '' })).toBe('directory.clubs.whatsapp.message.short');
    expect(first({ update: 'x'.repeat(501), link: '' })).toBe('directory.clubs.whatsapp.message.long');
    expect(first({ update: 'Gate 2 this Sunday', link: 'http://duncit.com' })).toBe('directory.clubs.whatsapp.message.https');
  });

  it('leaves the link out when there is none, so the club page is used', () => {
    expect(toClubWaFollowerMessageInput({ update: 'Gate 2 this Sunday', link: '' })).toEqual({ update: 'Gate 2 this Sunday' });
    expect(toClubWaFollowerMessageInput({ update: 'Gate 2 this Sunday', link: 'https://x.com' })).toEqual({ update: 'Gate 2 this Sunday', link: 'https://x.com' });
  });
});

describe('the WhatsApp hub pages', () => {
  const words: Translate = (key, options) => (options?.vars ? `${key}:${Object.values(options.vars).join(',')}` : key);

  it('names every page and reads only a page it knows', () => {
    for (const view of CLUB_WA_VIEWS) {
      expect(CLUB_WA_VIEW_TITLE_KEY[view]).toMatch(/^directory\.clubs\.whatsapp\./);
      expect(clubWaViewOf(view)).toBe(view);
    }
    expect(clubWaViewOf('nope')).toBeNull();
    expect(clubWaViewOf(null)).toBeNull();
  });

  it('keeps the form on the hub and its four settings pages only', () => {
    expect([null, ...CLUB_WA_VIEWS].filter(isClubWaFormView)).toEqual([null, 'groups', 'announce', 'followers', 'templates']);
  });

  it('opens the page that holds a refused field, staying put when the open one does', () => {
    expect(clubWaViewOfErrors({ destinations: {} }, null)).toBe('groups');
    expect(clubWaViewOfErrors({ triggers: {} }, null)).toBe('announce');
    expect(clubWaViewOfErrors({ follower_update_mode: {} }, null)).toBe('followers');
    expect(clubWaViewOfErrors({ follower_update_every: {} }, null)).toBe('followers');
    expect(clubWaViewOfErrors({ announcement_template: {} }, null)).toBe('templates');
    expect(clubWaViewOfErrors({ destinations: {}, welcome_template: {} }, 'templates')).toBe('templates');
    expect(clubWaViewOfErrors({}, 'announce')).toBe('announce');
  });

  it('sums up the groups by how many there are and how the primary one stands', () => {
    const on = { primary: true, enabled: true };
    expect(clubWaGroupsCaption(words, [])).toBe('directory.clubs.whatsapp.hub.groupCount:0');
    expect(clubWaGroupsCaption(words, [on])).toBe('directory.clubs.whatsapp.hub.oneGroup · directory.clubs.whatsapp.primary, directory.clubs.whatsapp.groupOn');
    expect(clubWaGroupsCaption(words, [{ primary: false, enabled: true }, { primary: true, enabled: false }])).toBe(
      'directory.clubs.whatsapp.hub.groupCount:2 · directory.clubs.whatsapp.primary',
    );
  });

  it('sums up what is announced, what waits and how much was sent', () => {
    expect(clubWaTriggersCaption(words, [{ enabled: true }, { enabled: false }])).toBe('directory.clubs.whatsapp.hub.triggerCount:1,2');
    expect(clubWaStatusCaption(words, { pending: 2, suppressed: 1 })).toBe('directory.clubs.whatsapp.pending 2 · directory.clubs.whatsapp.suppressed 1');
    expect(clubWaLogCaption(words, 1)).toBe('directory.clubs.whatsapp.hub.oneMessage');
    expect(clubWaLogCaption(words, 12)).toBe('directory.clubs.whatsapp.hub.messageCount:12');
  });
});
