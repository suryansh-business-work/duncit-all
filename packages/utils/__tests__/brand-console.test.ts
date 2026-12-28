import { describe, expect, it } from 'vitest';

import {
  BRAND_ANALYTICS_WINDOWS,
  DEFAULT_BRAND_ANALYTICS_WINDOW,
  actionOptions,
  actorOptions,
  brandAnalyticsTiles,
  brandLogCard,
  brandTrendSummary,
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

describe('what a phone shows of it', () => {
  const said = (key: string, options?: { vars?: Record<string, string | number> }) =>
    options ? `${key} ${JSON.stringify(options.vars)}` : key;
  const figures = {
    days: 7,
    orders: 1200,
    units_sold: 3,
    gross_revenue: 150000,
    net_earnings: 0,
    average_order_value: 125,
    product_views: 9,
    product_clicks: 4,
    live_products: 2,
    total_products: 5,
    trend: [day('2026-12-01', 2), day('2026-12-02', 1000)],
  };

  it('writes counts and rupees the Indian way, zeros included', () => {
    const tiles = Object.fromEntries(brandAnalyticsTiles(said, figures).map(({ id, value }) => [id, value]));
    expect(tiles).toEqual({
      orders: '1,200',
      units: '3',
      gross: '₹1,50,000',
      net: '₹0',
      aov: '₹125',
      views: '9',
      clicks: '4',
      live: 'shell.brandConsole.liveOf {"live":"2","total":"5"}',
    });
  });

  it('says the trend in one sentence', () => {
    expect(brandTrendSummary(said, figures)).toBe(
      'shell.brandConsole.trendSummary {"days":7,"orders":"1,200","peak":"1,000"}',
    );
  });

  const change = {
    field: 'tagline',
    field_label: 'Tagline',
    old_value: 'Old',
    new_value: 'New',
    action: 'UPDATE',
    actor_type: 'OWNER',
    actor_name: 'Asha',
    source: 'NATIVE',
  };

  it('reads a change as its field, both values, and who made it from where', () => {
    expect(brandLogCard(t, change)).toEqual({
      title: 'Tagline',
      action: 'shell.brandConsole.actionUpdate',
      tone: 'moving',
      oldValue: 'Old',
      newValue: 'New',
      by: 'Asha · shell.brandConsole.actorOwner · shell.brandConsole.sourceNative',
    });
  });

  it('falls back to the field path, a dash and the raw action for what is missing or new', () => {
    const bare = { ...change, field_label: '', old_value: '', new_value: '', action: 'MERGE', actor_name: '' };
    expect(brandLogCard(t, bare)).toMatchObject({
      title: 'tagline',
      action: 'MERGE',
      tone: 'neutral',
      oldValue: '—',
      newValue: '—',
      by: 'shell.brandConsole.actorOwner · shell.brandConsole.sourceNative',
    });
  });
});
