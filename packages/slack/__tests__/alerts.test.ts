import { describe, expect, it } from 'vitest';
import {
  FINANCE_ALERT_EVENTS,
  ONBOARDING_ALERT_EVENTS,
  SUPPORT_ALERT_EVENTS,
  VENUES_ALERT_EVENTS,
  slackAlertChanges,
  slackAlertChannelOptions,
  slackAlertDraft,
  slackAlertEventsOf,
  type SlackAlertChannel,
} from '../src';

const support: SlackAlertChannel = { id: 'C0SUPPORT1', name: 'support', is_private: false, is_member: true };
const money: SlackAlertChannel = { id: 'C0MONEY001', name: 'money', is_private: true, is_member: false };

describe('slackAlertEventsOf', () => {
  it('lists the six Support queues in sidebar order', () => {
    expect(slackAlertEventsOf('SUPPORT')).toEqual([
      'SUPPORT_SOS',
      'SUPPORT_CALLBACK',
      'SUPPORT_TICKET',
      'SUPPORT_CHAT',
      'SUPPORT_FAQ_SUBMISSION',
      'SUPPORT_REPORTED_PROBLEM',
    ]);
  });

  it('gives Finance only Finance events, and no event belongs to both', () => {
    const finance = slackAlertEventsOf('FINANCE');
    expect(finance).toBe(FINANCE_ALERT_EVENTS);
    expect(finance).toHaveLength(13);
    expect(finance.every((e) => e.startsWith('FINANCE_'))).toBe(true);
    expect(finance.some((e) => (SUPPORT_ALERT_EVENTS as readonly string[]).includes(e))).toBe(false);
  });

  it('gives Onboarding its two survey channels, external then internal', () => {
    expect(slackAlertEventsOf('ONBOARDING')).toBe(ONBOARDING_ALERT_EVENTS);
    expect(ONBOARDING_ALERT_EVENTS).toEqual(['ONBOARDING_EXTERNAL_SURVEY_RESPONSE', 'ONBOARDING_INTERNAL_SURVEY_RESPONSE']);
  });

  it('gives Venues its one plan request channel', () => {
    expect(slackAlertEventsOf('VENUES')).toBe(VENUES_ALERT_EVENTS);
    expect(VENUES_ALERT_EVENTS).toEqual(['VENUES_PLAN_REQUEST']);
  });
});

describe('slackAlertChannelOptions', () => {
  it('offers the visible channels as they are when nothing is saved', () => {
    expect(slackAlertChannelOptions([support, money], undefined)).toEqual([support, money]);
    expect(slackAlertChannelOptions([support], { channel_id: '', channel_name: '' })).toEqual([support]);
  });

  it('does not repeat a saved channel the bot can still see', () => {
    expect(slackAlertChannelOptions([support, money], { channel_id: 'C0MONEY001', channel_name: 'money' })).toEqual([
      support,
      money,
    ]);
  });

  it('keeps a saved channel the bot lost sight of at the top, by its saved name', () => {
    const options = slackAlertChannelOptions([support], { channel_id: 'C0GONE0001', channel_name: 'old-desk' });
    expect(options[0]).toEqual({ id: 'C0GONE0001', name: 'old-desk', is_private: false, is_member: false });
    expect(options).toHaveLength(2);
  });

  it('falls back to the id when the lost channel has no saved name', () => {
    const options = slackAlertChannelOptions([], { channel_id: 'C0GONE0001', channel_name: '' });
    expect(options[0].name).toBe('C0GONE0001');
  });
});

describe('slackAlertDraft', () => {
  it('maps every listed event to its saved channel, and unsaved ones to off', () => {
    const draft = slackAlertDraft(
      ['SUPPORT_SOS', 'SUPPORT_TICKET'],
      [
        { event: 'SUPPORT_SOS', channel_id: 'C0SUPPORT1', channel_name: 'support' },
        { event: 'SUPPORT_CHAT', channel_id: 'C0OTHER001', channel_name: 'other' },
      ]
    );
    expect(draft).toEqual({ SUPPORT_SOS: 'C0SUPPORT1', SUPPORT_TICKET: '' });
  });
});

describe('slackAlertChanges', () => {
  it('sends only the events whose channel changed, including ones turned off', () => {
    const changes = slackAlertChanges(
      ['SUPPORT_SOS', 'SUPPORT_TICKET', 'SUPPORT_CHAT'],
      { SUPPORT_SOS: 'C0SUPPORT1', SUPPORT_TICKET: 'C0MONEY001', SUPPORT_CHAT: '' },
      { SUPPORT_SOS: 'C0SUPPORT1', SUPPORT_CHAT: 'C0OTHER001' }
    );
    expect(changes).toEqual([
      { event: 'SUPPORT_TICKET', channel_id: 'C0MONEY001' },
      { event: 'SUPPORT_CHAT', channel_id: '' },
    ]);
  });

  it('treats a missing draft entry as off', () => {
    expect(slackAlertChanges(['SUPPORT_SOS'], {}, { SUPPORT_SOS: 'C0SUPPORT1' })).toEqual([
      { event: 'SUPPORT_SOS', channel_id: '' },
    ]);
  });

  it('is empty when nothing changed', () => {
    expect(slackAlertChanges(['SUPPORT_SOS'], { SUPPORT_SOS: '' }, {})).toEqual([]);
  });
});
