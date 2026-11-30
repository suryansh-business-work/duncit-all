import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
  campaignRecipientStatusView,
  campaignStateView,
} from '../src';

const marketing = join(__dirname, '../../../server/src/modules/crm/marketing');
const read = (file: string): string => readFileSync(join(marketing, file), 'utf8');

/** A `const NAME = [ … ] as const` list as the server writes it, without what it spreads in. */
function serverList(file: string, name: string): string[] {
  const found = new RegExp(String.raw`${name}(?:: [^=]+)? = \[([\s\S]*?)\](?: as const)?;`).exec(read(file));
  if (!found) throw new Error(`${name} is not a list in ${file}`);
  return [...found[1].matchAll(/'([A-Z_]+)'/g)].map((match) => match[1]);
}
const types = (name: string) => serverList('campaigns/campaign.types.ts', name);
const leadTypes = [...serverList('../crm/crm.constants.ts', 'CRM_LEAD_ENTITY_TYPES'), ...serverList('crmAudience/crmAudience.types.ts', 'AUDIENCE_LEAD_TYPES')];

/** Every key each list of codes reads in. */
const KEYS: Record<string, (string | null)[]> = {
  channel: CAMPAIGN_CHANNELS.map(campaignChannelKey),
  state: CAMPAIGN_STATES.map((code) => campaignStateView(code).labelKey),
  status: CAMPAIGN_RECIPIENT_STATUSES.map((code) => campaignRecipientStatusView(code).labelKey),
  reason: CAMPAIGN_SKIP_REASONS.map(campaignReasonKey),
  event: CAMPAIGN_EVENT_KINDS.map((kind) => campaignEventView(kind).labelKey),
  source: CAMPAIGN_EVENT_SOURCES.map(campaignEventSourceKey),
  device: [...CAMPAIGN_DEVICES.map(campaignDeviceKey), ...['MOBILE', 'TABLET', 'DESKTOP'].map(campaignDeviceTypeKey)],
  person: CAMPAIGN_PERSON_TYPES.map(campaignPersonKey),
  audience: CAMPAIGN_AUDIENCE_KINDS.map(campaignAudienceKey),
};

describe('the codes of a campaign', () => {
  it.each([
    ['channels', CAMPAIGN_CHANNELS, [...types('CAMPAIGN_CHANNELS'), ...types('APP_CHANNELS'), ...types('SOCIAL_CHANNELS')]],
    ['states', CAMPAIGN_STATES, types('CAMPAIGN_STATES')],
    ['recipient statuses', CAMPAIGN_RECIPIENT_STATUSES, types('RECIPIENT_STATUSES')],
    ['reasons to leave somebody out', CAMPAIGN_SKIP_REASONS, types('SKIP_REASONS')],
    ['event kinds', CAMPAIGN_EVENT_KINDS, types('CAMPAIGN_EVENT_KINDS')],
    ['event sources', CAMPAIGN_EVENT_SOURCES, serverList('campaigns/campaignEvent.model.ts', 'EVENT_SOURCES')],
    ['devices', CAMPAIGN_DEVICES, types('CAMPAIGN_DEVICES')],
    ['kinds of people', CAMPAIGN_PERSON_TYPES, [...types('CAMPAIGN_PERSON_TYPES'), ...leadTypes]],
    ['kinds of audience', CAMPAIGN_AUDIENCE_KINDS, types('CAMPAIGN_AUDIENCE_KINDS')],
  ] as const)('%s: exactly the ones the server has', (_name, ours, theirs) => {
    expect(theirs.length).toBeGreaterThan(2);
    expect([...ours].sort()).toEqual([...theirs].sort());
  });

  it.each(Object.keys(KEYS))('every %s has words of its own', (group) => {
    for (const key of KEYS[group]) expect(key).toMatch(new RegExp(String.raw`^campaignHistory\.${group}\.[a-zA-Z]+$`));
    expect(new Set(KEYS[group]).size).toBe(KEYS[group].length);
  });

  it('a code this build has not heard of is Unknown, or says nothing where nothing is better', () => {
    for (const code of ['TELEGRAM', '', null, undefined, 'constructor']) {
      expect(campaignChannelKey(code)).toBe('campaignHistory.unknown');
      expect(campaignPersonKey(code)).toBe('campaignHistory.unknown');
      expect(campaignAudienceKey(code)).toBe('campaignHistory.unknown');
      expect(campaignStateView(code)).toEqual({ labelKey: 'campaignHistory.unknown', tone: 'default' });
      expect(campaignRecipientStatusView(code)).toEqual({ labelKey: 'campaignHistory.unknown', tone: 'default' });
      expect(campaignEventView(code)).toEqual({ labelKey: 'campaignHistory.unknown', tone: 'default' });
      expect(campaignReasonKey(code)).toBeNull();
      expect(campaignEventSourceKey(code)).toBeNull();
      expect(campaignDeviceKey(code)).toBeNull();
      expect(campaignDeviceTypeKey(code)).toBeNull();
    }
  });

  it('the tone goes with the meaning', () => {
    expect(campaignStateView('FAILED').tone).toBe('error');
    expect(campaignStateView('LIVE').tone).toBe('success');
    expect(campaignRecipientStatusView('SKIPPED').tone).toBe('warning');
    expect(campaignRecipientStatusView('FAILED').tone).toBe('error');
    expect(campaignEventView('UNSUBSCRIBED').tone).toBe('warning');
  });

  it('opening is said in the words of the channel', () => {
    const opened = { event: 'campaignHistory.event.opened', first: 'campaignHistory.fact.opened', count: 'campaignHistory.fact.opens', times: 'campaignHistory.openedTimes' };
    const seen = { event: 'campaignHistory.event.seen', first: 'campaignHistory.fact.seen', count: 'campaignHistory.fact.views', times: 'campaignHistory.seenTimes' };
    expect(campaignOpenKeys('EMAIL')).toEqual(opened);
    expect(campaignOpenKeys('NOTIFICATION')).toEqual(opened);
    expect(campaignOpenKeys('POPUP')).toEqual(seen);
    expect(campaignOpenKeys('STATUS')).toEqual(seen);
    expect(campaignOpenKeys('WHATSAPP')).toEqual({ event: 'campaignHistory.event.read', first: 'campaignHistory.fact.read', count: 'campaignHistory.fact.reads', times: 'campaignHistory.readTimes' });
    expect(campaignEventView('OPENED', 'WHATSAPP').labelKey).toBe('campaignHistory.event.read');
    expect(campaignEventView('OPENED', 'POPUP').labelKey).toBe('campaignHistory.event.seen');
    // With no channel it is an opening like any other; a click is a click anywhere.
    expect(campaignOpenKeys(null)).toEqual(opened);
    expect(campaignEventView('OPENED').labelKey).toBe('campaignHistory.event.opened');
    expect(campaignEventView('CLICKED', 'WHATSAPP')).toEqual(campaignEventView('CLICKED', 'EMAIL'));
  });
});
