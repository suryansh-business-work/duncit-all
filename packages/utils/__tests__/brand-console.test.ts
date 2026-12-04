import { describe, expect, it } from 'vitest';

import {
  BRAND_ANALYTICS_WINDOWS,
  DEFAULT_BRAND_ANALYTICS_WINDOW,
  actionOptions,
  actorOptions,
  labelOf,
  sourceOptions,
  trendBarPercents,
  trendPeak,
} from '../src/brand-console';

const t = (key: string) => key;
const day = (date: string, orders: number) => ({ date, orders, gross_revenue: orders * 100 });

describe('brand analytics', () => {
  it('offers 7, 30 and 90 days, opening on 30', () => {
    expect(BRAND_ANALYTICS_WINDOWS).toEqual([7, 30, 90]);
    expect(DEFAULT_BRAND_ANALYTICS_WINDOW).toBe(30);
  });

  it('sizes each day against the busiest one', () => {
    const trend = [day('2026-12-01', 2), day('2026-12-02', 4), day('2026-12-03', 1)];
    expect(trendPeak(trend)).toBe(4);
    expect(trendBarPercents(trend)).toEqual([50, 100, 25]);
  });

  it('draws flat bars, and no peak, when nothing sold or there are no days', () => {
    expect(trendPeak([])).toBe(0);
    expect(trendBarPercents([day('2026-12-01', 0), day('2026-12-02', 0)])).toEqual([0, 0]);
  });
});

describe('brand log options', () => {
  it('labels every action, actor and source with its key', () => {
    expect(actionOptions(t).map((o) => o.value)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
    expect(actorOptions(t).map((o) => o.label)).toEqual([
      'shell.brandConsole.actorOwner',
      'shell.brandConsole.actorAdmin',
      'shell.brandConsole.actorSystem',
    ]);
    expect(sourceOptions(t)).toHaveLength(5);
  });

  it('reads a known value by its label and a new one as sent', () => {
    expect(labelOf(sourceOptions(t), 'NATIVE')).toBe('shell.brandConsole.sourceNative');
    expect(labelOf(sourceOptions(t), 'KIOSK')).toBe('KIOSK');
  });
});
