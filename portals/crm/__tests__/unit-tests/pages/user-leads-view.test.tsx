import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import type { TableQueryState } from '@duncit/table';
import type { WaLeadFilter } from '@duncit/utils';
import { leadsPageInput, leadsSetQuery, quickAllowed, toggleQuick, withQuick } from '@/pages/user-leads/leads/leadsView';
import { useLeadSelection } from '@/pages/user-leads/leads/useLeadSelection';
import { forgetSavedView, useLeadsView } from '@/pages/user-leads/leads/useLeadsView';
import { isOptedOut, toEditInput, toEditValues } from '@/pages/user-leads/detail/leadRules';
import { leadDetail, leadRow } from '../fixtures/waLeads';

const rule = (field: string) => ({ field, op: 'is_not_empty', value: null, values: [] });
const all: WaLeadFilter = { match: 'ALL', rules: [rule('city')], groups: [] };
const any: WaLeadFilter = { match: 'ANY', rules: [rule('city'), rule('area')], groups: [] };
const anyWithGroups: WaLeadFilter = { ...any, groups: [{ match: 'ALL', rules: [rule('state')] }] };
const query: TableQueryState = {
  search: 'asha',
  page: 3,
  pageSize: 50,
  sortBy: 'city',
  sortDir: 'asc',
  filters: [{ field: 'stage', op: 'in', values: ['NEW'] }],
};

beforeEach(() => {
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('quick chips', () => {
  it('turn on and off, and one of two opposites replaces the other', () => {
    expect(toggleQuick([], 'replied')).toEqual(['replied']);
    expect(toggleQuick(['replied'], 'replied')).toEqual([]);
    expect(toggleQuick(['replied', 'duncit'], 'notDuncit')).toEqual(['replied', 'notDuncit']);
    expect(toggleQuick(['notDuncit'], 'duncit')).toEqual(['duncit']);
  });

  it('alone are a filter of their own', () => {
    expect(withQuick(null, [])).toBeNull();
    expect(withQuick(null, ['week', 'never'])).toEqual({
      match: 'ALL',
      rules: [
        { field: 'last_sent_at', op: 'is_empty' },
        { field: 'imported_at', op: 'last_days', value: '7' },
      ],
      groups: [],
    });
  });

  it('narrow a filter whose rules must all match', () => {
    expect(withQuick(all, ['noCampaign'])).toEqual({ ...all, rules: [rule('city'), { field: 'do_not_campaign', op: 'is_true' }] });
  });

  it('keep "any of" together, so a chip can only narrow it', () => {
    expect(withQuick(any, ['replied'])).toEqual({
      match: 'ALL',
      rules: [{ field: 'has_replied', op: 'is_true' }],
      groups: [{ match: 'ANY', rules: any.rules }],
    });
  });

  it('are left out where the server has no room for them', () => {
    expect(quickAllowed(null)).toBe(true);
    expect(quickAllowed(all)).toBe(true);
    expect(quickAllowed(any)).toBe(true);
    expect(quickAllowed(anyWithGroups)).toBe(false);
    expect(withQuick(anyWithGroups, ['replied'])).toBe(anyWithGroups);
  });
});

describe('the server query of a view', () => {
  it('names the set with everything that narrows it', () => {
    expect(leadsSetQuery(query, { advanced: all, listId: 'm1' })).toEqual({
      search: 'asha',
      filters: [{ field: 'stage', op: 'in', value: null, values: ['NEW'] }],
      advanced: all,
      list_id: 'm1',
    });
    expect(leadsSetQuery({ ...query, search: '', filters: [] }, { advanced: null, listId: '' })).toEqual({ search: null, filters: [], advanced: null, list_id: null });
  });

  it('adds the page and the order to read one page of it', () => {
    expect(leadsPageInput(query, { advanced: null, listId: '' })).toMatchObject({ page: 3, page_size: 50, sort_by: 'city', sort_dir: 'asc' });
  });
});

describe('useLeadsView', () => {
  const at = (entry: string) =>
    renderHook(() => ({ view: useLeadsView(), search: useLocation().search }), {
      wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>,
    });

  it('keeps the filter and the chips over a refresh, and the list in the URL', () => {
    const first = at('/user-leads?selectedtab=leads');
    act(() => first.result.current.view.setFilter(all));
    act(() => first.result.current.view.toggle('replied'));
    act(() => first.result.current.view.setListId('m1'));
    expect(first.result.current.search).toBe('?selectedtab=leads&list=m1');
    first.unmount();

    const again = at('/user-leads?list=m1');
    expect(again.result.current.view.filter).toEqual(all);
    expect(again.result.current.view.quick).toEqual(['replied']);
    expect(again.result.current.view.scope).toEqual({ advanced: { ...all, rules: [...all.rules, { field: 'has_replied', op: 'is_true' }] }, listId: 'm1' });
  });

  it('drops unfinished rules, and an empty filter entirely', () => {
    const { result } = at('/user-leads');
    act(() => result.current.view.setFilter({ match: 'ALL', rules: [rule('city'), { field: 'area', op: 'in', values: [] }], groups: [] }));
    expect(result.current.view.filter?.rules).toEqual([rule('city')]);
    act(() => result.current.view.setFilter({ match: 'ALL', rules: [], groups: [] }));
    expect(result.current.view.filter).toBeNull();
  });

  it('drops the chips once the filter leaves no room for them', () => {
    const { result } = at('/user-leads');
    act(() => result.current.view.toggle('replied'));
    act(() => result.current.view.setFilter(anyWithGroups));
    expect(result.current.view.quick).toEqual([]);
  });

  it('clears the filter, the chips and the list together', () => {
    const { result } = at('/user-leads?list=m1');
    act(() => result.current.view.setFilter(all));
    act(() => result.current.view.clear());
    expect(result.current.view.scope).toEqual({ advanced: null, listId: '' });
    expect(result.current.search).toBe('');
  });

  it('forgets the filter for a list that should open whole', () => {
    const first = at('/user-leads');
    act(() => first.result.current.view.setFilter(all));
    first.unmount();
    forgetSavedView();
    expect(at('/user-leads').result.current.view.filter).toBeNull();
  });

  it.each(['not json', '{"quick":"replied","filter":{"rules":[{"field":"password","op":"in","values":["x"]}]}}', '{"quick":["nonsense"]}'])(
    'starts empty from storage it cannot use: %s',
    (stored) => {
      window.sessionStorage.setItem('crm.whatsapp-leads.view', stored);
      expect(at('/user-leads').result.current.view.scope).toEqual({ advanced: null, listId: '' });
    },
  );

  it('still filters when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = at('/user-leads');
    act(() => result.current.view.setFilter(all));
    expect(result.current.view.filter).toEqual(all);
  });
});

describe('useLeadSelection', () => {
  const scope = { advanced: null, listId: '' };

  it('covers the ticked rows, by id', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    act(() => result.current.onSelect([leadRow(), leadRow({ id: 'l2' })]));
    expect(result.current).toMatchObject({ all: false, count: 2, ids: ['l1', 'l2'], selection: { ids: ['l1', 'l2'] } });
  });

  it('covers every lead the view matches, named by its query', () => {
    const { result } = renderHook(() => useLeadSelection({ advanced: all, listId: 'm1' }));
    act(() => result.current.onQueryChange({ query, total: 840 }));
    act(() => result.current.selectAll());
    expect(result.current).toMatchObject({ all: true, count: 840 });
    expect(result.current.selection).toEqual({ all_matching: true, query: leadsSetQuery(query, { advanced: all, listId: 'm1' }) });
  });

  it('starts over when the search changes, so nobody is written to unseen', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    act(() => result.current.onQueryChange({ query, total: 840 }));
    act(() => result.current.selectAll());
    act(() => result.current.onQueryChange({ query: { ...query, search: 'ravi' }, total: 12 }));
    expect(result.current).toMatchObject({ all: false, count: 0, total: 12 });
  });

  it('starts over when the advanced filter changes', () => {
    const { result, rerender } = renderHook((props: { advanced: WaLeadFilter | null; listId: string }) => useLeadSelection(props), { initialProps: scope as { advanced: WaLeadFilter | null; listId: string } });
    act(() => result.current.selectAll());
    expect(result.current.all).toBe(true);
    rerender({ advanced: all, listId: '' });
    expect(result.current.all).toBe(false);
  });

  it('stays on every matching lead while only the page or the order changes', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    act(() => result.current.onQueryChange({ query, total: 840 }));
    act(() => result.current.selectAll());
    act(() => result.current.onQueryChange({ query: { ...query, page: 4, sortBy: 'name' }, total: 840 }));
    expect(result.current.all).toBe(true);
  });

  it('covers rows From to To, with the sort they are counted in', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    const untick = vi.fn();
    result.current.clearRef.current = untick;
    act(() => result.current.onQueryChange({ query: { ...query, sortBy: 'name', sortDir: 'asc' }, total: 840 }));
    act(() => result.current.selectAll());
    act(() => result.current.selectRows({ from: 51, to: 400 }));
    expect(untick).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ all: false, count: 350, range: { from: 51, to: 400 } });
    expect(result.current.selection).toEqual({
      query: { ...leadsSetQuery(query, scope), sort_by: 'name', sort_dir: 'asc' },
      row_from: 51,
      row_to: 400,
    });
  });

  it('keeps a row range over a page turn, and drops it for a new order or a tick', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    act(() => result.current.onQueryChange({ query, total: 840 }));
    act(() => result.current.selectRows({ from: 1, to: 10 }));
    act(() => result.current.onQueryChange({ query: { ...query, page: 3 }, total: 840 }));
    act(() => result.current.onSelect([]));
    expect(result.current.count).toBe(10);
    act(() => result.current.onQueryChange({ query: { ...query, sortBy: 'name' }, total: 840 }));
    expect(result.current).toMatchObject({ range: null, count: 0 });
    act(() => result.current.selectRows({ from: 1, to: 10 }));
    act(() => result.current.onSelect([leadRow()]));
    expect(result.current).toMatchObject({ range: null, count: 1, selection: { ids: ['l1'] } });
  });

  it('lets "all matching" replace a row range', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    act(() => result.current.onQueryChange({ query, total: 840 }));
    act(() => result.current.selectRows({ from: 1, to: 10 }));
    act(() => result.current.selectAll());
    expect(result.current).toMatchObject({ all: true, range: null, count: 840 });
  });

  it('clears the ticks of the table too', () => {
    const { result } = renderHook(() => useLeadSelection(scope));
    const untick = vi.fn();
    result.current.clearRef.current = untick;
    act(() => result.current.onSelect([leadRow()]));
    act(() => result.current.clear());
    expect(untick).toHaveBeenCalledTimes(1);
    expect(result.current.count).toBe(0);
  });
});

describe('a lead that asked to stop', () => {
  it('is blocked until they write again', () => {
    const stopped = '2026-11-10T10:00:00.000Z';
    expect(isOptedOut({ opted_out_at: null, last_received_at: null })).toBe(false);
    expect(isOptedOut({ opted_out_at: stopped, last_received_at: null })).toBe(true);
    expect(isOptedOut({ opted_out_at: stopped, last_received_at: stopped })).toBe(true);
    expect(isOptedOut({ opted_out_at: stopped, last_received_at: '2026-11-11T10:00:00.000Z' })).toBe(false);
  });
});

describe('what one save of a lead sends', () => {
  const lead = leadDetail({ do_not_campaign: true, do_not_campaign_reason: 'Asked', stage: 'SOMETHING_OLD', city: null });

  it('fills every field of the form, and reads an unknown stage as new', () => {
    expect(toEditValues(lead)).toMatchObject({ name: 'Asha Rao', city: '', stage: 'NEW', list_ids: ['m1'], do_not_campaign: true, do_not_campaign_reason: 'Asked' });
  });

  it('leaves the campaign flag alone unless it changed, so who set it and when is kept', () => {
    const same = toEditInput(toEditValues(lead), lead, ['m1']);
    expect(same).not.toHaveProperty('do_not_campaign');
    expect(same).not.toHaveProperty('do_not_campaign_reason');
    expect(toEditInput({ ...toEditValues(lead), do_not_campaign_reason: 'New reason' }, lead, ['m1'])).toMatchObject({ do_not_campaign: true, do_not_campaign_reason: 'New reason' });
    expect(toEditInput({ ...toEditValues(lead), do_not_campaign: false }, lead, ['m1'])).toMatchObject({ do_not_campaign: false });
  });

  it('sends only lists that exist, and none when they could not be read', () => {
    expect(toEditInput({ ...toEditValues(lead), list_ids: ['m1', 'gone'] }, lead, ['m1'])).toMatchObject({ list_ids: ['m1'] });
    expect(toEditInput(toEditValues(lead), lead, null)).not.toHaveProperty('list_ids');
  });
});
