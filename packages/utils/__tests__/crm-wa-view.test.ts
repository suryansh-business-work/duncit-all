import { describe, expect, it } from 'vitest';

import {
  addWaGroup,
  canAddWaGroup,
  canAddWaRule,
  changeWaGroup,
  fromWaDraft,
  isWaOptedOut,
  isWaQuickKey,
  removeWaGroup,
  toggleWaQuick,
  toWaDraft,
  WA_FILTER_LIMITS,
  WA_QUICK_FILTERS,
  waGroupText,
  waQuickAllowed,
  waRuleText,
  withChangedWaRule,
  withoutWaRule,
  withWaQuick,
  withWaRule,
  type WaLeadFilter,
} from '../src';

const CITY = { field: 'city', op: 'in', value: null, values: ['Lucknow'] };
const FILTER: WaLeadFilter = { match: 'ALL', rules: [CITY], groups: [{ match: 'ANY', rules: [{ field: 'has_replied', op: 'is_true' }] }] };

describe('editing a filter', () => {
  it('starts with one empty rule, and round-trips a filter it was given', () => {
    const empty = toWaDraft(null);
    expect(empty.root.rules).toHaveLength(1);
    expect(empty.groups).toEqual([]);
    expect(fromWaDraft(toWaDraft(FILTER))).toEqual({ ...FILTER, groups: [{ match: 'ANY', rules: [{ field: 'has_replied', op: 'is_true', value: null, values: null }] }] });
  });

  it('gives every rule and group its own id', () => {
    const draft = toWaDraft(FILTER);
    const ids = [draft.root.id, draft.groups[0].id, draft.root.rules[0].id, draft.groups[0].rules[0].id];
    expect(new Set(ids).size).toBe(4);
  });

  it('adds, changes and removes rules in the group it names, and no other', () => {
    let draft = toWaDraft(FILTER);
    const inner = draft.groups[0].id;
    draft = changeWaGroup(draft, inner, withWaRule);
    expect([draft.root.rules.length, draft.groups[0].rules.length]).toEqual([1, 2]);
    const added = draft.groups[0].rules[1];
    draft = changeWaGroup(draft, inner, (group) => withChangedWaRule(group, { ...added, field: 'name', op: 'contains', value: 'As' }));
    expect(fromWaDraft(draft).groups[0].rules[1]).toEqual({ field: 'name', op: 'contains', value: 'As', values: null });
    draft = changeWaGroup(draft, inner, (group) => withoutWaRule(group, added.id));
    expect(draft.groups[0].rules).toHaveLength(1);
    draft = changeWaGroup(draft, draft.root.id, (group) => ({ ...group, match: 'ANY' }));
    expect(fromWaDraft(draft).match).toBe('ANY');
  });

  it('adds and removes groups, up to the limits', () => {
    let draft = toWaDraft(null);
    for (let i = 0; i < WA_FILTER_LIMITS.groups; i += 1) {
      expect(canAddWaGroup(draft)).toBe(true);
      draft = addWaGroup(draft);
    }
    expect(canAddWaGroup(draft)).toBe(false);
    expect(canAddWaRule(draft)).toBe(true);
    while (canAddWaRule(draft)) draft = changeWaGroup(draft, draft.root.id, withWaRule);
    expect(fromWaDraft(draft).rules.length + draft.groups.length).toBe(WA_FILTER_LIMITS.rules);
    draft = removeWaGroup(draft, draft.groups[0].id);
    expect(draft.groups).toHaveLength(WA_FILTER_LIMITS.groups - 1);
  });
});

describe('quick chips', () => {
  it('switches a chip on and off, and drops the one it contradicts', () => {
    expect(toggleWaQuick(['never'], 'duncit')).toEqual(['never', 'duncit']);
    expect(toggleWaQuick(['duncit'], 'notDuncit')).toEqual(['notDuncit']);
    expect(toggleWaQuick(['duncit', 'never'], 'duncit')).toEqual(['never']);
    expect([isWaQuickKey('week'), isWaQuickKey('nope'), isWaQuickKey(3)]).toEqual([true, false, false]);
    expect(new Set(WA_QUICK_FILTERS.map((f) => f.key)).size).toBe(WA_QUICK_FILTERS.length);
  });

  it('adds the chips so that all of them must match, whatever the filter', () => {
    const replied = { field: 'has_replied', op: 'is_true' };
    expect(withWaQuick(null, [])).toBeNull();
    expect(withWaQuick(null, ['replied'])).toEqual({ match: 'ALL', rules: [replied], groups: [] });
    expect(withWaQuick(FILTER, ['replied'])).toEqual({ ...FILTER, rules: [CITY, replied] });
    expect(withWaQuick({ match: 'ANY', rules: [CITY], groups: [] }, ['replied'])).toEqual({ match: 'ALL', rules: [replied], groups: [{ match: 'ANY', rules: [CITY] }] });
  });

  it('leaves a filter that has no room for them alone', () => {
    const any: WaLeadFilter = { ...FILTER, match: 'ANY' };
    expect(waQuickAllowed(any)).toBe(false);
    expect(waQuickAllowed(null)).toBe(true);
    expect(withWaQuick(any, ['replied'])).toBe(any);
  });
});

describe('a filter in words', () => {
  const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}(${String(options.vars.rules)})` : (key.split('.').at(-1) ?? key));
  const words = { t, facets: { groups: [{ value: 'g1@g.us', label: 'Lucknow Foodies' }] }, formatDate: (iso: string) => `on ${iso.slice(0, 10)}` };

  it('names a group by its name, a date by the app’s format and days by their number', () => {
    expect(waRuleText({ field: 'source_group_jids', op: 'in', values: ['g1@g.us', 'g2@g.us'] }, words)).toBe('group in Lucknow Foodies, g2@g.us');
    expect(waRuleText({ field: 'imported_at', op: 'gte', value: '2026-11-30T00:00:00Z' }, words)).toBe('importedAt after on 2026-11-30');
    expect(waRuleText({ field: 'imported_at', op: 'gte', value: 'soon' }, words)).toBe('importedAt after soon');
    expect(waRuleText({ field: 'imported_at', op: 'last_days', value: '7' }, words)).toBe('importedAt lastDays 7');
    expect(waRuleText({ field: 'city', op: 'in', values: ['Pune'] }, { ...words, facets: null })).toBe('city in Pune');
    expect(waRuleText({ field: 'gone', op: 'eq', value: 'x' }, words)).toBe('gone');
  });

  it('says a group as any or all of its rules', () => {
    const rules = [{ field: 'has_replied', op: 'is_true' }, CITY];
    expect(waGroupText({ match: 'ANY', rules }, words)).toBe('crmWaLeads.filter.anyOf(hasReplied yes / city in Lucknow)');
    expect(waGroupText({ match: 'ALL', rules: [CITY] }, words)).toBe('crmWaLeads.filter.allOf(city in Lucknow)');
  });
});

describe('opt-out', () => {
  it('holds until the person writes again', () => {
    expect(isWaOptedOut({})).toBe(false);
    expect(isWaOptedOut({ opted_out_at: '2026-11-01T00:00:00Z' })).toBe(true);
    expect(isWaOptedOut({ opted_out_at: '2026-11-01T00:00:00Z', last_received_at: '2026-11-01T00:00:00Z' })).toBe(true);
    expect(isWaOptedOut({ opted_out_at: '2026-11-01T00:00:00Z', last_received_at: '2026-11-02T00:00:00Z' })).toBe(false);
  });
});
