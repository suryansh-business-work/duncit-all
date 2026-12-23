import { matchPages } from '@duncit/utils';

import type { NavItem } from '@/navigation/crmNav';
import { appPages } from '../pages';

const t = (key: string) => `T:${key}`;
const nav: NavItem[] = [
  {
    key: 'dashboard',
    labelKey: 'a.dashboard',
    icon: { set: 'material', name: 'dashboard' },
    target: { type: 'screen', screen: 'Dashboard' },
  },
  {
    key: 'leads',
    labelKey: 'a.leads',
    icon: { set: 'material', name: 'groups' },
    children: [
      {
        key: 'venue',
        labelKey: 'a.venue',
        icon: { set: 'material', name: 'groups' },
        target: { type: 'leads', kind: 'VENUE_LEAD' },
      },
      {
        key: 'settings',
        labelKey: 'a.settings',
        icon: { set: 'material', name: 'settings' },
        children: [
          {
            key: 'stages',
            labelKey: 'a.stages',
            icon: { set: 'material', name: 'timeline' },
            target: { type: 'screen', screen: 'LeadStages' },
          },
        ],
      },
    ],
  },
];

describe('appPages', () => {
  it('lists every page that opens something, at any depth, with the menu path above it', () => {
    expect(appPages(t, nav).map(({ key, label, section }) => ({ key, label, section }))).toEqual([
      { key: 'dashboard', label: 'T:a.dashboard', section: undefined },
      { key: 'venue', label: 'T:a.venue', section: 'T:a.leads' },
      { key: 'stages', label: 'T:a.stages', section: 'T:a.leads › T:a.settings' },
    ]);
  });

  it("skips a group that opens nothing itself and keeps each page's target", () => {
    const pages = appPages(t, nav);
    expect(pages.find((page) => page.key === 'leads')).toBeUndefined();
    expect(pages.find((page) => page.key === 'stages')?.target).toEqual({
      type: 'screen',
      screen: 'LeadStages',
    });
  });

  it('is found by the shared matcher through the menu path', () => {
    expect(matchPages(appPages(t, nav), 'settings', 5).map((page) => page.key)).toEqual(['stages']);
  });

  it("reads the app's own menu when none is given", () => {
    const pages = appPages(t);
    expect(pages.length).toBeGreaterThan(10);
    expect(
      pages.some((page) => page.key === 'leadStages' && page.section?.includes('shell.nav.leads')),
    ).toBe(true);
  });
});
