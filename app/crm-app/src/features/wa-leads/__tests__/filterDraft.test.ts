import { WA_FILTER_LIMITS } from '@duncit/utils';

import {
  addGroup,
  canAddGroup,
  canAddRule,
  changeGroup,
  fromDraft,
  removeGroup,
  toDraft,
  withChangedRule,
  withoutRule,
  withRule,
} from '../filterDraft';

/** Editing the advanced filter: rules and groups keep their place while others come and go. */

describe('filterDraft', () => {
  it('starts with one empty rule, and reads a saved filter back as it was', () => {
    expect(toDraft(null).root.rules).toHaveLength(1);
    const saved = {
      match: 'ANY' as const,
      rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }],
      groups: [{ match: 'ALL' as const, rules: [{ field: 'is_business', op: 'is_true' }] }],
    };
    expect(fromDraft(toDraft(saved))).toEqual({
      match: 'ANY',
      rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }],
      groups: [
        {
          match: 'ALL',
          rules: [{ field: 'is_business', op: 'is_true', value: null, values: null }],
        },
      ],
    });
  });

  it('adds, changes and removes rules in their own group only', () => {
    let draft = addGroup(toDraft(null));
    const [group] = draft.groups;
    if (!group) throw new Error('no group');
    draft = changeGroup(draft, group.id, withRule);
    expect(draft.groups[0]?.rules).toHaveLength(2);
    expect(draft.root.rules).toHaveLength(1);
    const first = draft.groups[0]?.rules[0];
    if (!first) throw new Error('no rule');
    draft = changeGroup(draft, group.id, (now) =>
      withChangedRule(now, { ...first, field: 'name', op: 'is_empty' }),
    );
    expect(draft.groups[0]?.rules[0]).toMatchObject({ id: first.id, field: 'name' });
    draft = changeGroup(draft, group.id, (now) => withoutRule(now, first.id));
    expect(draft.groups[0]?.rules).toHaveLength(1);
    expect(removeGroup(draft, group.id).groups).toEqual([]);
  });

  it('stops at the server’s limits', () => {
    let draft = toDraft(null);
    for (let i = 0; i < WA_FILTER_LIMITS.groups; i += 1) draft = addGroup(draft);
    expect(canAddRule(draft)).toBe(true);
    expect(canAddGroup(draft)).toBe(false);
    while (canAddRule(draft)) draft = changeGroup(draft, draft.root.id, withRule);
    expect(draft.root.rules.length + draft.groups.length).toBe(WA_FILTER_LIMITS.rules);
    expect(canAddGroup({ ...draft, groups: [] })).toBe(true);
  });
});
