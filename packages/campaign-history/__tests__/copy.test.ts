import { parse } from 'graphql';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_HISTORY_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import {
  CAMPAIGN_AUDIENCE_KINDS,
  CAMPAIGN_CHANNELS,
  CAMPAIGN_DEVICES,
  CAMPAIGN_EVENT_KINDS,
  CAMPAIGN_EVENT_SOURCES,
  CAMPAIGN_PERSON_TYPES,
  CAMPAIGN_RECIPIENT_STATUSES,
  CAMPAIGN_SKIP_REASONS,
  CAMPAIGN_STATES,
  campaignAudienceKey,
  campaignChannelKey,
  campaignDeviceKey,
  campaignDeviceTypeKey,
  campaignEventSourceKey,
  campaignEventView,
  campaignOpenKeys,
  campaignPersonKey,
  campaignReasonKey,
  campaignRecipientFacts,
  campaignRecipientStatusView,
  campaignStateView,
} from '@duncit/utils';
import { CAMPAIGN_EVENT_FIELDS, CAMPAIGN_RECIPIENT_FIELDS, PERSON_CAMPAIGN_PAGE_FIELDS, PERSON_CAMPAIGN_SUMMARY_FIELDS } from '../src';
import { at, recipient } from './fixtures';

const copy = flattenCatalogue(CAMPAIGN_HISTORY_BUNDLE);
const inWords = (key: string | null): string | undefined => copy[key ?? ''] ?? copy[`${key}.other`];

/** Somebody every fact can be told about. */
const everything = recipient({ replied_at: at(6), dismissed_at: at(7), unsubscribed_at: at(8), cost: 1 });

describe('the words of a campaign', () => {
  it('every code the server answers has some', () => {
    const keys = [
      ...CAMPAIGN_CHANNELS.map(campaignChannelKey),
      ...CAMPAIGN_STATES.map((code) => campaignStateView(code).labelKey),
      ...CAMPAIGN_RECIPIENT_STATUSES.map((code) => campaignRecipientStatusView(code).labelKey),
      ...CAMPAIGN_SKIP_REASONS.map(campaignReasonKey),
      ...CAMPAIGN_CHANNELS.flatMap((channel) => CAMPAIGN_EVENT_KINDS.map((kind) => campaignEventView(kind, channel).labelKey)),
      ...CAMPAIGN_CHANNELS.flatMap((channel) => Object.values(campaignOpenKeys(channel))),
      ...CAMPAIGN_CHANNELS.flatMap((channel) => campaignRecipientFacts(everything, channel).map((fact) => fact.labelKey)),
      ...CAMPAIGN_EVENT_SOURCES.map(campaignEventSourceKey),
      ...CAMPAIGN_DEVICES.map(campaignDeviceKey),
      ...['MOBILE', 'TABLET', 'DESKTOP'].map(campaignDeviceTypeKey),
      ...CAMPAIGN_PERSON_TYPES.map(campaignPersonKey),
      ...CAMPAIGN_AUDIENCE_KINDS.map(campaignAudienceKey),
      'campaignHistory.unknown',
    ];
    expect(keys.filter((key) => !inWords(key))).toEqual([]);
  });

  it('no two channels, states, people or reasons read the same', () => {
    const groups = [
      CAMPAIGN_CHANNELS.map(campaignChannelKey),
      CAMPAIGN_STATES.map((code) => campaignStateView(code).labelKey),
      CAMPAIGN_RECIPIENT_STATUSES.map((code) => campaignRecipientStatusView(code).labelKey),
      CAMPAIGN_PERSON_TYPES.map(campaignPersonKey),
      CAMPAIGN_SKIP_REASONS.map(campaignReasonKey),
    ];
    for (const keys of groups) expect(new Set(keys.map(inWords)).size).toBe(keys.length);
  });

  it('opening a message, reading one and seeing a popup are said apart', () => {
    const words = (channel: string) => Object.values(campaignOpenKeys(channel)).map(inWords);
    expect(words('EMAIL')).toEqual(['Opened', 'First opened', 'Times opened', 'Opened {count} times']);
    expect(words('WHATSAPP')).toEqual(['Read', 'First read', 'Times read', 'Read {count} times']);
    expect(words('POPUP')).toEqual(['Seen', 'First seen', 'Times seen', 'Seen {count} times']);
  });
});

describe('the selections a console writes its documents with', () => {
  it.each([
    ['a page of campaigns', PERSON_CAMPAIGN_PAGE_FIELDS],
    ['the figures', PERSON_CAMPAIGN_SUMMARY_FIELDS],
    ['an event', CAMPAIGN_EVENT_FIELDS],
    ['a recipient', CAMPAIGN_RECIPIENT_FIELDS],
  ])('%s: whole by itself, so it can be put inside any document', (_name, fields) => {
    expect(() => parse(`query Q { root { ${fields} } }`)).not.toThrow();
  });
});
