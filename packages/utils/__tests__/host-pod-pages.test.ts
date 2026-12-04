import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOST_POD_FILTERS,
  HOST_POD_TABS,
  activeHostPodFilterCount,
  hostPodTab,
  hostPodTableFilters,
} from '../src/host-pod-pages';

describe('HOST_POD_TABS', () => {
  it('splits Your Pods by time: Upcoming and Live are published pods, Past adds settled ones', () => {
    expect(HOST_POD_TABS.pods.map((tab) => [tab.key, tab.statuses, tab.lifecycle])).toEqual([
      ['upcoming', ['ACTIVE'], 'UPCOMING'],
      ['live', ['ACTIVE'], 'ONGOING'],
      ['past', ['ACTIVE', 'COMPLETED'], 'COMPLETED'],
    ]);
  });

  it('keeps pods waiting on a venue and pods turned down on Requested Pods, saved drafts on Draft Pods', () => {
    expect(HOST_POD_TABS.requested.map((tab) => [tab.key, tab.statuses])).toEqual([
      ['waiting', ['AWAITING_VENUE']],
      ['rejected', ['VENUE_REJECTED']],
    ]);
    expect(HOST_POD_TABS.drafts.map((tab) => [tab.key, tab.statuses])).toEqual([['saved', ['DRAFT']]]);
  });

  it('never lists one status on two pages, so the three pages never count a pod twice', () => {
    const seen = Object.values(HOST_POD_TABS).flatMap((tabs) => tabs.flatMap((tab) => tab.statuses.map((s) => `${s}:${tab.lifecycle}`)));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('gives every tab its label and empty line', () => {
    for (const tabs of Object.values(HOST_POD_TABS)) {
      for (const tab of tabs) {
        expect(tab.labelKey).toMatch(/^studioMenu\.pods\./);
        expect(tab.emptyKey).toMatch(/^studioMenu\.pods\.empty/);
      }
    }
  });
});

describe('hostPodTab', () => {
  it('opens the tab the URL names, and the first tab for anything else', () => {
    expect(hostPodTab('pods', 'past').key).toBe('past');
    expect(hostPodTab('requested', 'rejected').key).toBe('rejected');
    expect(hostPodTab('pods', 'nonsense').key).toBe('upcoming');
    expect(hostPodTab('drafts', null).key).toBe('saved');
    expect(hostPodTab('requested', undefined).key).toBe('waiting');
  });
});

describe('hostPodTableFilters', () => {
  it('sends nothing for the default view', () => {
    expect(hostPodTableFilters(DEFAULT_HOST_POD_FILTERS)).toEqual([]);
    expect(activeHostPodFilterCount(DEFAULT_HOST_POD_FILTERS)).toBe(0);
  });

  it('treats physical as not virtual, so a pod saved before pod_mode still counts', () => {
    expect(hostPodTableFilters({ type: 'PHYSICAL', price: 'ALL' })).toEqual([{ field: 'pod_mode', op: 'ne', value: 'VIRTUAL' }]);
    expect(hostPodTableFilters({ type: 'VIRTUAL', price: 'ALL' })).toEqual([{ field: 'pod_mode', op: 'eq', value: 'VIRTUAL' }]);
  });

  it('filters by price and counts each filter set', () => {
    const both = { type: 'VIRTUAL', price: 'FREE' } as const;
    expect(hostPodTableFilters(both)).toEqual([
      { field: 'pod_mode', op: 'eq', value: 'VIRTUAL' },
      { field: 'pod_type', op: 'eq', value: 'FREE' },
    ]);
    expect(activeHostPodFilterCount(both)).toBe(2);
    expect(activeHostPodFilterCount({ type: 'ALL', price: 'PAID' })).toBe(1);
  });
});
