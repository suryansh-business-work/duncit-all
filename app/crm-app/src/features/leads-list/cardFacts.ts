import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { fireAndForget, logs } from '@duncit/logs';

import type { LeadKind } from '@/features/leads/leadKinds';
import { readValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';
import { LEAD_LIST_KINDS, type LeadListKind } from './listKinds';

const SCOPE = 'crm-app/cardFacts';

/** Everything a lead card can show besides its name and phone — the portal table's columns. */
export type LeadFact =
  | 'distance'
  | 'quality'
  | 'verification'
  | 'devices'
  | 'lastActivity'
  | 'extra'
  | 'email'
  | 'city'
  | 'status'
  | 'priority'
  | 'superCategory'
  | 'assignedTo'
  | 'followUp'
  | 'created';

export interface LeadFactOption {
  key: LeadFact;
  labelKey: string;
  /** On unless the person turned it off: the portal's columns that are visible to start with. */
  byDefault: boolean;
}

/** The facts a kind's card can show, in the portal table's column order. */
export function leadFactsFor(kind: LeadListKind, nearby: boolean): LeadFactOption[] {
  const on = (key: LeadFact, labelKey: string): LeadFactOption => ({
    key,
    labelKey,
    byDefault: true,
  });
  const off = (key: LeadFact, labelKey: string): LeadFactOption => ({
    key,
    labelKey,
    byDefault: false,
  });
  const matched = kind.matchedUser
    ? [on('devices', 'crm.matchedUser.devices'), on('lastActivity', 'crm.matchedUser.lastActivity')]
    : [];
  return [
    ...(nearby ? [on('distance', 'crm.nearby.distance')] : []),
    on('quality', 'crm.leadQuality.columnHeader'),
    off('verification', 'crm.leadQualityTab.verificationColumn'),
    ...matched,
    ...(kind.copy.extraHeader ? [on('extra', kind.copy.extraHeader)] : []),
    on('email', 'shell.common.email'),
    on('city', 'crm.common.city'),
    on('status', 'shell.common.status'),
    on('priority', 'crm.common.priority'),
    off('superCategory', 'crm.common.superCategory'),
    on('assignedTo', 'crm.forms.assignedTo'),
    on('followUp', 'crm.leadList.followUp'),
    off('created', 'shell.common.created'),
  ];
}

type Choices = Partial<Record<LeadFact, boolean>>;
/** What the person switched, per kind; a fact they never touched keeps its default. */
type ChoicesByKind = Partial<Record<LeadKind, Choices>>;

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** The stored choices; anything unreadable is dropped, so the cards fall back to their defaults. */
export function parseCardFacts(raw: string | null): ChoicesByKind {
  if (!raw) return {};
  try {
    const stored: unknown = JSON.parse(raw);
    return isObject(stored) && Object.values(stored).every(isObject) ? stored : {};
  } catch (error) {
    logs.crmApp.warn(SCOPE, 'parse', { error });
    return {};
  }
}

interface CardFactsState {
  choices: ChoicesByKind;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setFact: (kind: LeadKind, fact: LeadFact, shown: boolean) => void;
  reset: (kind: LeadKind) => void;
}

const save = (choices: ChoicesByKind) =>
  fireAndForget(
    writeValue(STORAGE_KEYS.leadCardFacts, JSON.stringify(choices)),
    logs.crmApp,
    SCOPE,
    'save',
  );

/** Which facts each kind's cards show, remembered on this phone. */
export const useCardFactsStore = create<CardFactsState>((set, get) => ({
  choices: {},
  hydrated: false,
  hydrate: async () => {
    const choices = parseCardFacts(await readValue(STORAGE_KEYS.leadCardFacts));
    // A switch flipped while the stored choices were being read wins over them.
    if (!get().hydrated) set({ choices, hydrated: true });
  },
  setFact: (kind, fact, shown) => {
    const { choices } = get();
    const next = { ...choices, [kind]: { ...choices[kind], [fact]: shown } };
    set({ choices: next, hydrated: true });
    save(next);
  },
  reset: (kind) => {
    const next = { ...get().choices };
    delete next[kind];
    set({ choices: next, hydrated: true });
    save(next);
  },
}));

/** One kind's card facts: what can be shown, what is, and the switches. */
export function useCardFacts(kind: LeadKind, nearby: boolean) {
  const { hydrated, hydrate, setFact, reset } = useCardFactsStore();
  const choices = useCardFactsStore((state) => state.choices[kind]);
  useEffect(() => {
    if (!hydrated) fireAndForget(hydrate(), logs.crmApp, SCOPE, 'hydrate');
  }, [hydrated, hydrate]);
  const options = useMemo(() => leadFactsFor(LEAD_LIST_KINDS[kind], nearby), [kind, nearby]);
  const shown = useMemo<ReadonlySet<LeadFact>>(
    () =>
      new Set(
        options
          .filter((option) => choices?.[option.key] ?? option.byDefault)
          .map((option) => option.key),
      ),
    [options, choices],
  );
  return {
    options,
    shown,
    setFact: (fact: LeadFact, on: boolean) => setFact(kind, fact, on),
    reset: () => reset(kind),
  };
}
