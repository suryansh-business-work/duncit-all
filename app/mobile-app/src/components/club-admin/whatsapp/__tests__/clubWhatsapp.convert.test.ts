import { toClubWaSettingsInput } from '@duncit/forms/schemas';

import {
  groupLabel,
  toSaveInput,
  toSettingsBoxes,
  toSettingsSource,
  type ClubWhatsappSettingsRow,
} from '@/components/club-admin/whatsapp/clubWhatsapp.convert';
import { ClubWhatsappTrigger, WhatsappProvider } from '@/generated/graphql/graphql';

const row = (over: Partial<ClubWhatsappSettingsRow> = {}): ClubWhatsappSettingsRow => ({
  club_id: 'c1',
  enabled: true,
  paused: false,
  group_provider: WhatsappProvider.Openwa,
  individual_provider: WhatsappProvider.Aisensy,
  destinations: [
    {
      id: 'd1',
      account_key: 'default',
      account_phone: '9198',
      group_jid: '1203@g.us',
      community_jid: '',
      group_name: 'Runners',
      primary: true,
      enabled: true,
      batch_minutes: 5,
      min_interval_minutes: 10,
    },
  ],
  triggers: [
    { trigger: ClubWhatsappTrigger.MemberJoined, enabled: true },
    { trigger: ClubWhatsappTrigger.PodReminder, enabled: false },
  ],
  announcement_template: 'A',
  welcome_template: 'W',
  follower_update_mode: 'EVERY_N_JOINS',
  follower_update_every: 4,
  last_follower_message_at: null,
  updated_at: '2031-01-01T00:00:00.000Z',
  ...over,
});

describe('toSettingsSource', () => {
  it('keeps a known follower mode and everything else as the server sent it', () => {
    const source = toSettingsSource(row());
    expect(source.follower_update_mode).toBe('EVERY_N_JOINS');
    expect(source.destinations[0]?.group_name).toBe('Runners');
    expect(source.updated_at).toBe('2031-01-01T00:00:00.000Z');
  });

  it('reads a mode it does not know as off', () => {
    expect(toSettingsSource(row({ follower_update_mode: 'SOMETIMES' })).follower_update_mode).toBe(
      'OFF',
    );
  });
});

describe('toSaveInput', () => {
  it('hands the save mutation the generated enums for the provider and each trigger', () => {
    const input = toClubWaSettingsInput({
      enabled: true,
      paused: true,
      destinations: [
        {
          group: 'default|1203@g.us',
          primary: true,
          enabled: true,
          batch_minutes: 15,
          min_interval_minutes: 30,
        },
      ],
      triggers: [
        { trigger: 'POD_SOLD_OUT', enabled: true },
        { trigger: 'REFUND_PROCESSED', enabled: false },
      ],
      announcement_template: 'A',
      welcome_template: 'W',
      follower_update_mode: 'OFF',
      follower_update_every: 5,
    });
    expect(toSaveInput(input)).toEqual({
      enabled: true,
      paused: true,
      group_provider: WhatsappProvider.Openwa,
      destinations: [
        {
          account_key: 'default',
          group_jid: '1203@g.us',
          primary: true,
          enabled: true,
          batch_minutes: 15,
          min_interval_minutes: 30,
        },
      ],
      triggers: [
        { trigger: ClubWhatsappTrigger.PodSoldOut, enabled: true },
        { trigger: ClubWhatsappTrigger.RefundProcessed, enabled: false },
      ],
      announcement_template: 'A',
      welcome_template: 'W',
      follower_update_mode: 'OFF',
      follower_update_every: 5,
    });
  });
});

describe('toSettingsBoxes', () => {
  it('puts the typed number boxes in as text and leaves the picked numbers alone', () => {
    const boxes = toSettingsBoxes({
      enabled: true,
      paused: false,
      destinations: [
        { group: 'a|b', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 45 },
      ],
      triggers: [],
      announcement_template: '',
      welcome_template: '',
      follower_update_mode: 'OFF',
      follower_update_every: 7,
    });
    expect(boxes.follower_update_every).toBe('7');
    expect(boxes.destinations[0]).toEqual({
      group: 'a|b',
      primary: true,
      enabled: true,
      batch_minutes: 5,
      min_interval_minutes: '45',
    });
  });
});

describe('groupLabel', () => {
  const choice = {
    account_key: 'k',
    account_phone: '9198',
    group_jid: '1@g.us',
    name: 'Runners',
    community_name: 'Lucknow',
    can_post: true,
  };

  it('names a group by its name, community and number', () => {
    expect(groupLabel(choice)).toBe('Runners · Lucknow · +9198');
  });

  it('falls back to the group id and leaves out a missing community', () => {
    expect(groupLabel({ ...choice, name: '', community_name: '' })).toBe('1@g.us · +9198');
  });
});
