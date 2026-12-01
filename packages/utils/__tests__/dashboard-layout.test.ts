import { describe, expect, it } from 'vitest';
import {
  CRM_DASHBOARD_ID,
  CRM_DASHBOARD_LAYOUT,
  compareDashboardSlots,
  crmDashboardDefaults,
  normaliseDashboardSlot,
  resolveDashboardLayout,
  swapDashboardSlots,
  type DashboardLayoutSlot,
} from '../src';

/** One saved arrangement, read by the portal's grid and the CRM app's column alike. */

const A: DashboardLayoutSlot = { id: 'a', x: 0, y: 0, w: 12, h: 2 };
const B: DashboardLayoutSlot = { id: 'b', x: 0, y: 2, w: 8, h: 4 };
const C: DashboardLayoutSlot = { id: 'c', x: 8, y: 2, w: 4, h: 4 };
const order = (items: readonly DashboardLayoutSlot[]) => [...items].sort(compareDashboardSlots).map((item) => item.id);

describe('normaliseDashboardSlot', () => {
  it('keeps a slot inside the grid, whole and at least one cell', () => {
    expect(normaliseDashboardSlot({ x: 10, y: -3, w: 6.4, h: 0 })).toEqual({ x: 6, y: 0, w: 6, h: 1 });
    expect(normaliseDashboardSlot({ x: Number.NaN, y: Number.NaN, w: Number.NaN, h: Number.NaN })).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});

describe('resolveDashboardLayout', () => {
  it('shows the defaults when nothing is saved', () => {
    expect(resolveDashboardLayout([A, B], null)).toEqual([A, B]);
    expect(resolveDashboardLayout([A, B], [])).toEqual([A, B]);
  });

  it('keeps saved slots, drops a widget the build no longer has, and adds a new one below', () => {
    const saved = [{ ...B, y: 0 }, { ...A, y: 4 }, { id: 'gone', x: 0, y: 9, w: 1, h: 1 }];
    const resolved = resolveDashboardLayout([A, B, C], saved);
    expect(order(resolved)).toEqual(['b', 'a', 'c']);
    expect(resolved.find((item) => item.id === 'c')).toEqual({ id: 'c', x: 8, y: 6, w: 4, h: 4 });
  });
});

describe('swapDashboardSlots', () => {
  it('moves a widget one place in reading order and keeps its size', () => {
    const moved = swapDashboardSlots([A, B, C], 'b', -1);
    expect(order(moved)).toEqual(['b', 'a', 'c']);
    expect(moved.find((item) => item.id === 'b')).toEqual({ id: 'b', x: 0, y: 0, w: 8, h: 4 });
    expect(order(swapDashboardSlots([A, B, C], 'b', 1))).toEqual(['a', 'c', 'b']);
  });

  it('leaves the layout alone past either end, or for a widget it does not have', () => {
    expect(swapDashboardSlots([A, B, C], 'a', -1)).toEqual([A, B, C]);
    expect(swapDashboardSlots([A, B, C], 'c', 1)).toEqual([A, B, C]);
    expect(swapDashboardSlots([A, B, C], 'nope', -1)).toEqual([A, B, C]);
  });
});

describe('the CRM dashboard', () => {
  it('reads key numbers, stages, priorities, super categories, services', () => {
    expect(CRM_DASHBOARD_ID).toBe('crm.overview');
    expect(order(crmDashboardDefaults())).toEqual(['kpis', 'stage-chart', 'priority-chart', 'super-category-chart', 'services-chart']);
    expect(CRM_DASHBOARD_LAYOUT.kpis).toEqual({ x: 0, y: 0, w: 12, h: 2 });
  });
});
