import { useLeadsView } from '../viewStore';
import { quickAllowed, toggleQuick, withQuick } from '../leadsView';

/** The quick chips, and how they join the advanced filter. */

const CITY = { field: 'city', op: 'in', value: null, values: ['Pune'] };
const all = (rules = [CITY]) => ({ match: 'ALL' as const, rules, groups: [] });
const any = (groups: { match: 'ALL' | 'ANY'; rules: (typeof CITY)[] }[] = []) => ({
  match: 'ANY' as const,
  rules: [CITY],
  groups,
});

beforeEach(() => useLeadsView.getState().clear());

describe('quick filters', () => {
  it('switches a chip on and off, and drops the one that contradicts it', () => {
    expect(toggleQuick([], 'never')).toEqual(['never']);
    expect(toggleQuick(['never'], 'never')).toEqual([]);
    expect(toggleQuick(['duncit', 'week'], 'notDuncit')).toEqual(['week', 'notDuncit']);
  });

  it('adds its rules to a filter that matches all', () => {
    expect(withQuick(null, [])).toBeNull();
    expect(withQuick(null, ['week'])).toEqual({
      match: 'ALL',
      rules: [{ field: 'imported_at', op: 'last_days', value: '7' }],
      groups: [],
    });
    expect(withQuick(all(), ['replied'])?.rules).toEqual([
      CITY,
      { field: 'has_replied', op: 'is_true' },
    ]);
  });

  it('keeps an any-of filter as a group of its own, so the chip still narrows it', () => {
    expect(withQuick(any(), ['noName'])).toEqual({
      match: 'ALL',
      rules: [{ field: 'name', op: 'is_empty' }],
      groups: [{ match: 'ANY', rules: [CITY] }],
    });
  });

  it('cannot join a filter that matches any of several groups', () => {
    const several = any([{ match: 'ALL', rules: [CITY] }]);
    expect(quickAllowed(several)).toBe(false);
    expect(withQuick(several, ['week'])).toBe(several);
    expect(quickAllowed(null)).toBe(true);
  });
});

describe('useLeadsView', () => {
  it('keeps only finished rules, and drops the chips a filter has no room for', () => {
    const view = useLeadsView.getState();
    view.toggle('week');
    view.setFilter({ ...all([CITY, { ...CITY, values: [] }]) });
    expect(useLeadsView.getState().filter?.rules).toEqual([CITY]);
    expect(useLeadsView.getState().quick).toEqual(['week']);
    view.setFilter(any([{ match: 'ALL', rules: [CITY] }]));
    expect(useLeadsView.getState().quick).toEqual([]);
    view.setFilter(null);
    expect(useLeadsView.getState().filter).toBeNull();
  });

  it('opens a list with all of its leads', () => {
    const view = useLeadsView.getState();
    view.setFilter(all());
    view.toggle('never');
    view.openList('l1');
    expect(useLeadsView.getState()).toMatchObject({ filter: null, quick: [], listId: 'l1' });
    view.setListId('');
    expect(useLeadsView.getState().listId).toBe('');
  });
});
