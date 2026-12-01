import * as SecureStore from 'expo-secure-store';

import { STORAGE_KEYS, clearAllValues } from '@/services/secure-storage';
import { leadFactsFor, parseCardFacts, useCardFactsStore } from '../cardFacts';
import { LEAD_LIST_KINDS } from '../listKinds';

/** Which facts a kind's card can show, what is on to start with, and what is remembered. */

const stored = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const keys = (kind: keyof typeof LEAD_LIST_KINDS, nearby = false) =>
  leadFactsFor(LEAD_LIST_KINDS[kind], nearby).map((fact) => fact.key);

beforeEach(() => {
  stored.clear();
  useCardFactsStore.setState({ choices: {}, hydrated: false });
});

describe('leadFactsFor', () => {
  it('offers the portal table’s columns: distance nearby, the extra column and devices where they exist', () => {
    expect(keys('VENUE_LEAD')).toEqual([
      'quality',
      'verification',
      'devices',
      'lastActivity',
      'email',
      'city',
      'status',
      'priority',
      'superCategory',
      'assignedTo',
      'followUp',
      'created',
    ]);
    expect(keys('HOST_LEAD', true)[0]).toBe('distance');
    expect(keys('CREATOR_LEAD')).toContain('extra');
    expect(keys('CREATOR_LEAD')).not.toContain('devices');
  });

  it('hides to start with what the portal’s table hides', () => {
    const hidden = leadFactsFor(LEAD_LIST_KINDS.ECOMM_LEAD, true)
      .filter((fact) => !fact.byDefault)
      .map((fact) => fact.key);
    expect(hidden).toEqual(['verification', 'superCategory', 'created']);
  });
});

describe('what is remembered', () => {
  it('drops anything it cannot read', () => {
    expect(parseCardFacts(null)).toEqual({});
    expect(parseCardFacts('{oops')).toEqual({});
    expect(parseCardFacts('"text"')).toEqual({});
    expect(parseCardFacts('{"VENUE_LEAD":true}')).toEqual({});
    expect(parseCardFacts('{"VENUE_LEAD":{"city":false}}')).toEqual({
      VENUE_LEAD: { city: false },
    });
  });

  it('lets a switch flipped while the stored choices load win over them', async () => {
    stored.set(STORAGE_KEYS.leadCardFacts, '{"VENUE_LEAD":{"city":false}}');
    const loading = useCardFactsStore.getState().hydrate();
    useCardFactsStore.getState().setFact('VENUE_LEAD', 'created', true);
    await loading;
    expect(useCardFactsStore.getState().choices).toEqual({ VENUE_LEAD: { created: true } });
  });

  it('keeps each kind’s own choices, and outlives a sign-out as a device preference', async () => {
    const { setFact, reset } = useCardFactsStore.getState();
    setFact('VENUE_LEAD', 'city', false);
    setFact('HOST_LEAD', 'created', true);
    reset('VENUE_LEAD');
    expect(useCardFactsStore.getState().choices).toEqual({ HOST_LEAD: { created: true } });
    await clearAllValues();
    expect(JSON.parse(stored.get(STORAGE_KEYS.leadCardFacts) ?? '{}')).toEqual({
      HOST_LEAD: { created: true },
    });
  });
});
