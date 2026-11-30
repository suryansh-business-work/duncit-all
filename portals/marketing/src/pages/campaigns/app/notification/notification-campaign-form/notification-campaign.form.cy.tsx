import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { blankNotificationCampaign, copyOfNotificationCampaign, fromNotificationCampaign, notificationCampaignSchema, toDraftInput, toNotification, type NotificationCampaignValues } from '.';
import type { NotificationSource } from '../../queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const schema = notificationCampaignSchema(t);

const valid: NotificationCampaignValues = {
  ...blankNotificationCampaign(['WEB', 'IOS']),
  name: 'Weekend pods',
  title: 'Pods this weekend',
  body: 'See what is on near you',
  audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] },
};

/** What the form says, by the field it says it under. */
const problems = (over: Partial<NotificationCampaignValues>): Record<string, string> => {
  const result = schema.safeParse({ ...valid, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

const source = (over: Partial<NotificationSource['campaign']> = {}, app: Partial<NonNullable<NotificationSource['app']>> | null = {}): NotificationSource => ({
  campaign: { id: 'c1', name: 'Weekend pods', description: 'For members', state: 'DRAFT', scheduled_at: null, ...over },
  app: app && {
    devices: ['IOS'],
    audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] },
    ignore_quiet: true,
    push_delivered: 0,
    push_failed: 0,
    notification: { title: 'Stored', body: 'As it was', image_url: '', link_url: '/earn', silent: true },
    ...app,
  },
});

describe('notificationCampaignSchema', () => {
  it('lets a notification that can be sent through, with or without a picture and a link', () => {
    expect(problems({})).toEqual({});
    expect(problems({ image_url: 'https://ik.imagekit.io/duncit/a.jpg', link_url: '/earn' })).toEqual({});
  });

  it('needs an audience, a name and a device', () => {
    expect(problems({ audience: { kind: '', list_id: '', exclude_list_ids: [] }, name: 'ab', devices: [] })).toEqual({
      audience: 'Pick an audience',
      name: 'Use at least 3 characters',
      devices: 'Pick at least one device',
    });
  });

  it.each([
    [{ title: '' }, { title: 'Use at least 3 characters' }],
    [{ title: ' Hi ' }, { title: 'Use at least 3 characters' }],
    [{ title: 'x'.repeat(121) }, { title: 'Use at most 120 characters' }],
    [{ body: 'Soon' }, { body: 'Use at least 5 characters' }],
    [{ body: 'x'.repeat(1001) }, { body: 'Use at most 1000 characters' }],
    [{ image_url: 'diwali.jpg' }, { image_url: 'The media has to be an uploaded http(s) link' }],
    [{ link_url: 'javascript:alert(1)' }, { link_url: 'Use a full https:// link or an in-app path like /earn' }],
    [{ link_url: `/${'x'.repeat(600)}` }, { link_url: 'Use at most 600 characters' }],
  ])('refuses %j', (over, said) => {
    expect(problems(over)).toEqual(said);
  });

  it('takes the shortest and the longest there are', () => {
    expect(problems({ title: 'New', body: 'Today' })).toEqual({});
    expect(problems({ title: 'x'.repeat(120), body: 'x'.repeat(1000), link_url: `/${'x'.repeat(599)}` })).toEqual({});
  });

  it('needs a time to come when it is for later', () => {
    expect(problems({ when: 'LATER', at: '' })).toEqual({ at: 'Pick a date and time' });
    expect(problems({ when: 'LATER', at: '2099-01-01T00:00:00.000Z' })).toEqual({});
  });
});

describe('a new notification', () => {
  it('starts on the devices it is given, with a push', () => {
    const devices = ['ANDROID'] as const;
    const blank = blankNotificationCampaign(devices);
    expect(blank).toMatchObject({ devices: ['ANDROID'], silent: false, when: 'NOW', title: '', link_url: '' });
    expect(blank.devices).not.toBe(devices);
  });
});

describe('a stored notification', () => {
  it('opens as it was written', () => {
    expect(fromNotificationCampaign(t, source())).toMatchObject({
      name: 'Weekend pods',
      description: 'For members',
      audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] },
      devices: ['IOS'],
      title: 'Stored',
      body: 'As it was',
      link_url: '/earn',
      silent: true,
      ignore_quiet: true,
      when: 'NOW',
    });
  });

  it('keeps the time it was booked for', () => {
    expect(fromNotificationCampaign(t, source({ scheduled_at: '2030-12-12T04:30:00.000Z' }))).toMatchObject({ when: 'LATER', at: '2030-12-12T04:30:00.000Z' });
  });

  it('with nothing kept of it starts where a new one does, under its own name', () => {
    expect(fromNotificationCampaign(t, source({}, null))).toEqual({ ...blankNotificationCampaign([]), name: 'Weekend pods', description: 'For members' });
    expect(fromNotificationCampaign(t, source({}, { notification: null }))).toMatchObject({ title: '', devices: ['IOS'] });
  });

  it('copied is named so and booked for nothing', () => {
    const copy = copyOfNotificationCampaign(t, source({ scheduled_at: '2030-12-12T04:30:00.000Z' }));
    expect(copy).toMatchObject({ name: 'Copy of Weekend pods', when: 'NOW', at: '', title: 'Stored', ignore_quiet: true });
  });
});

describe('what is sent to the server', () => {
  it('is a draft, trimmed, over the campaign it changes, with nothing of a popup or a status', () => {
    const input = toDraftInput({ ...valid, name: ' Weekend pods ', title: ' Pods ', link_url: ' /earn ', silent: true }, 'c1');
    expect(input).toEqual({
      id: 'c1',
      channel: 'NOTIFICATION',
      name: 'Weekend pods',
      description: '',
      audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
      devices: ['WEB', 'IOS'],
      ignore_quiet: false,
      schedule: { when: 'DRAFT' },
      notification: { title: 'Pods', body: 'See what is on near you', image_url: '', link_url: '/earn', silent: true },
    });
    expect(toDraftInput(valid, undefined)).not.toHaveProperty('id');
  });

  it('is nothing without an audience, which the server needs even of a draft', () => {
    expect(toDraftInput({ ...valid, audience: { kind: '', list_id: '', exclude_list_ids: [] } }, undefined)).toBeNull();
  });

  it('of a test is what it says and nothing else', () => {
    expect(toNotification(valid)).toEqual({ title: 'Pods this weekend', body: 'See what is on near you', image_url: '', link_url: '', silent: false });
  });
});
