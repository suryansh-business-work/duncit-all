import { describe, it, expect } from 'vitest';
import type { AppNavItem } from '../src/types';
import { matches, groupActive, bestChild, filterNav, splitPinned } from '../src/chrome/AppSidebar/helpers';

describe('matches', () => {
  it('returns false without a target', () => {
    expect(matches('/x')).toBe(false);
  });

  it('handles the root path exactly', () => {
    expect(matches('/', '/')).toBe(true);
    expect(matches('/x', '/')).toBe(false);
  });

  it('matches exact and prefix segments', () => {
    expect(matches('/host-leads', '/host-leads')).toBe(true);
    expect(matches('/host-leads/services', '/host-leads')).toBe(true);
    expect(matches('/host-leadsx', '/host-leads')).toBe(false);
  });
});

describe('groupActive', () => {
  it('is true when a direct child matches', () => {
    const item: AppNavItem = { label: 'G', children: [{ label: 'C', to: '/c' }] };
    expect(groupActive('/c', item)).toBe(true);
  });

  it('recurses into nested groups', () => {
    const item: AppNavItem = {
      label: 'G',
      children: [{ label: 'Sub', children: [{ label: 'Deep', to: '/deep' }] }],
    };
    expect(groupActive('/deep', item)).toBe(true);
  });

  it('is false with no matching descendant or no children', () => {
    expect(groupActive('/x', { label: 'G', children: [{ label: 'C', to: '/c' }] })).toBe(false);
    expect(groupActive('/x', { label: 'Leaf', to: '/leaf' })).toBe(false);
  });
});

describe('bestChild', () => {
  const children: AppNavItem[] = [
    { label: 'noTo' },
    { label: 'A', to: '/host-leads' },
    { label: 'B', to: '/host-leads/services' },
    { label: 'C', to: '/other' },
  ];

  it('returns the longest matching prefix', () => {
    expect(bestChild('/host-leads/services', children)?.label).toBe('B');
  });

  it('returns null when nothing matches', () => {
    expect(bestChild('/nope', children)).toBeNull();
  });

  // A dashboard at /campaigns beside a group of /campaigns/… pages.
  const campaigns: AppNavItem[] = [
    { label: 'Dashboard', to: '/campaigns' },
    { label: 'App', children: [{ label: 'Popups', to: '/campaigns/app/popups' }] },
    { label: 'Settings', to: '/campaigns/settings' },
  ];

  it('prefers the group that holds the page over a sibling leaf above it', () => {
    expect(bestChild('/campaigns/app/popups/p1', campaigns)?.label).toBe('App');
  });

  it('still picks the leaf for its own pages', () => {
    expect(bestChild('/campaigns', campaigns)?.label).toBe('Dashboard');
    expect(bestChild('/campaigns/settings', campaigns)?.label).toBe('Settings');
  });
});

describe('filterNav', () => {
  const nav: AppNavItem[] = [
    { label: 'Dashboard', to: '/' },
    { label: 'Sales', children: [{ label: 'Leads', to: '/leads' }, { label: 'Deals', to: '/deals' }] },
  ];

  it('returns items unchanged for an empty query', () => {
    expect(filterNav(nav, '')).toBe(nav);
  });

  it('keeps the whole subtree when the group label matches', () => {
    const out = filterNav(nav, 'sales');
    expect(out).toHaveLength(1);
    expect(out[0].children).toHaveLength(2);
  });

  it('keeps only matching descendants', () => {
    const out = filterNav(nav, 'leads');
    expect(out).toHaveLength(1);
    expect(out[0].children).toEqual([{ label: 'Leads', to: '/leads' }]);
  });

  it('drops non-matching items', () => {
    expect(filterNav(nav, 'zzz')).toEqual([]);
  });

  it('also matches an item by one of its search words, case-insensitively', () => {
    const money: AppNavItem[] = [
      { label: 'Finance', children: [{ label: 'Withdrawal', to: '/wallet', keywords: ['payout', 'bank'] }, { label: 'Earnings', to: '/earnings' }] },
    ];
    expect(filterNav(money, 'PAYOUT')).toEqual([
      { label: 'Finance', children: [{ label: 'Withdrawal', to: '/wallet', keywords: ['payout', 'bank'] }] },
    ]);
    expect(filterNav(money, 'upi')).toEqual([]);
  });
});

describe('splitPinned', () => {
  it('separates the entries pinned to the foot, keeping the order within each block', () => {
    const items: AppNavItem[] = [
      { label: 'A', to: '/a' },
      { label: 'Earn', to: '/earn', pinBottom: true },
      { label: 'B', to: '/b' },
      { label: 'Legal', to: '/legal', pinBottom: true },
    ];
    const { main, pinned } = splitPinned(items);
    expect(main.map((item) => item.label)).toEqual(['A', 'B']);
    expect(pinned.map((item) => item.label)).toEqual(['Earn', 'Legal']);
  });

  it('leaves a nav with nothing pinned whole', () => {
    const items: AppNavItem[] = [{ label: 'A', to: '/a' }];
    expect(splitPinned(items)).toEqual({ main: items, pinned: [] });
  });
});
