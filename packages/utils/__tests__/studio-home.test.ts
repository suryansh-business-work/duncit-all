import { describe, expect, it } from 'vitest';
import {
  STUDIO_HOMES,
  STUDIO_OPTION_LIST,
  STUDIO_TABS,
  VENUE_SMART_FLAGS,
  studioActivityBars,
  studioBarHeight,
  studioEarningsOfBrand,
  studioEarningsOfSection,
  studioHomeTabs,
  studioMoreRows,
  studioPathOfRoute,
  studioQuickActions,
  type PartnerStudioMode,
  type StudioEarningBar,
} from '../src';

const MODES = Object.keys(STUDIO_OPTION_LIST) as PartnerStudioMode[];
const names = (tabs: readonly { name: string }[]) => tabs.map((tab) => tab.name);

describe('STUDIO_HOMES', () => {
  it.each(MODES)('%s: every quick action is an option of its own catalogue', (mode) => {
    const { quickActions } = STUDIO_HOMES[mode];
    const picked = studioQuickActions(STUDIO_OPTION_LIST[mode], quickActions);
    expect(picked.map((item) => item.key)).toEqual([...quickActions]);
  });

  it('keeps the app order whatever order the menu lists them in, and drops one switched off', () => {
    const items = [...STUDIO_OPTION_LIST.VENUE].reverse().filter((item) => item.key !== 'calendar');
    const picked = studioQuickActions(items, STUDIO_HOMES.VENUE.quickActions);
    expect(picked.map((item) => item.key)).toEqual(['slot-requests', 'pods', 'food-orders', 'earnings', 'settings']);
  });
});

describe('studioHomeTabs', () => {
  it('gives every studio Dashboard, Studio and Account', () => {
    for (const mode of MODES) expect(studioHomeTabs(STUDIO_HOMES[mode].id, () => false)).toBe(STUDIO_TABS);
    expect(names(STUDIO_TABS)).toEqual(['HomeTab', 'StudioTab', 'AccountTab']);
  });

  it('turns a venue with a Venue Smart feature on into Home, what is on, and More; never another studio', () => {
    const isOn = (flag: string) => flag === VENUE_SMART_FLAGS.POS || flag === VENUE_SMART_FLAGS.TABLES;
    expect(names(studioHomeTabs('venue', isOn))).toEqual(['HomeTab', 'PosTab', 'TablesTab', 'MoreTab']);
    expect(studioHomeTabs('host', isOn)).toBe(STUDIO_TABS);
  });
});

describe('studioMoreRows', () => {
  const keys = (rows: readonly { key: string }[]) => rows.map((row) => row.key);

  it('lists the switched-on settings, then the plan, the studio and the account', () => {
    expect(keys(studioMoreRows((flag) => flag === VENUE_SMART_FLAGS.DEVICES))).toEqual(
      expect.arrayContaining(['devices', 'plans', 'studio', 'account']),
    );
    expect(keys(studioMoreRows(() => false))).toEqual(['plans', 'studio', 'account']);
  });

  it('leaves out what needs an account on a paired device', () => {
    expect(keys(studioMoreRows(() => true, true))).toEqual(['live-desk', 'cameras', 'devices', 'insights', 'reputation', 'pos-settings']);
  });

  it('opens only pages the catalogue has, so mWeb can link every one', () => {
    for (const { target } of studioMoreRows(() => true)) {
      if ('stack' in target) expect(studioPathOfRoute(target.stack)).toMatch(/^\/venues\//);
    }
    expect(studioPathOfRoute('Nowhere')).toBeUndefined();
  });
});

describe('a studio’s earnings', () => {
  const bar = { start: '2026-10-01', unit: 'MONTH' as const, earning: 900 };

  it('reads a partner section, and nothing at all as zero', () => {
    expect(studioEarningsOfSection('₹', { total_earning: 900, number_of_pods: 3, trend: [{ ...bar, pods: 3 }] })).toEqual({
      currency: '₹',
      total: 900,
      pods: 3,
      bars: [{ ...bar, pods: 3, orders: 0 }],
    });
    expect(studioEarningsOfSection('₹', null)).toEqual({ currency: '₹', total: 0, pods: 0, bars: [] });
  });

  it('reads a brand as what it keeps, with the orders and items behind it', () => {
    const stats = { net_earnings: 80, gross_revenue: 100, total_orders: 4, total_items_sold: 6, trend: [{ ...bar, orders: 4 }] };
    expect(studioEarningsOfBrand('₹', stats)).toEqual({
      currency: '₹',
      total: 80,
      gross: 100,
      orders: 4,
      items: 6,
      bars: [{ ...bar, pods: 0, orders: 4 }],
    });
  });

  it('counts orders for a brand and pods for the rest', () => {
    const bars: StudioEarningBar[] = [{ ...bar, pods: 2, orders: 5 }];
    expect(studioActivityBars('brand', bars)[0]).toEqual({ start: bar.start, unit: 'MONTH', value: 5 });
    expect(studioActivityBars('club', bars)[0]?.value).toBe(2);
  });

  it('draws nothing for nothing, and a small figure as a sliver', () => {
    expect(studioBarHeight(0, 0)).toBe(0);
    expect(studioBarHeight(1, 1000)).toBe(4);
    expect(studioBarHeight(50, 100)).toBe(50);
  });
});
