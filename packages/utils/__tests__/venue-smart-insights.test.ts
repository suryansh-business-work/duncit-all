import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/csv';
import {
  isVenueInsightRangeTooLong,
  VENUE_INSIGHT_RANGE_MAX_MS,
  venueAverageOrder,
  venueFootfallHourlyBars,
  venueReportCsv,
  venueReportLines,
  venueReportText,
  venueSalesTrend,
} from '../src/venue-smart-insights';

const SALES = 'venueSmartCameras.insights.sales';
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;
const money = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
const sales = {
  total_paise: 1_234_500,
  refunds_paise: 5000,
  paid_orders: 7,
  average_order_paise: 176_400,
  vs_previous_pct: 12.4,
  by_method: [
    { method: 'UPI', paise: 1_234_500 },
    { method: 'CASH', paise: 0 },
  ],
};

const hour = (local_hour: number, count: number) => ({ local_hour, in: count });

describe('venue smart reports', () => {
  it('adds up the same hour across days and fills quiet hours between the first and last busy one', () => {
    expect(venueFootfallHourlyBars([hour(8, 0), hour(10, 4), hour(10, 2), hour(13, 1)])).toEqual([
      { hour: 10, value: 6 },
      { hour: 11, value: 0 },
      { hour: 12, value: 0 },
      { hour: 13, value: 1 },
    ]);
  });

  it('draws no bars when nobody came in', () => {
    expect(venueFootfallHourlyBars([hour(9, 0)])).toEqual([]);
    expect(venueFootfallHourlyBars([])).toEqual([]);
  });

  it('says how sales moved against what came before', () => {
    expect(venueSalesTrend(t, 12.4, 'before')).toBe(`${SALES}.before.up:{"pct":12}`);
    expect(venueSalesTrend(t, -5, 'yesterday')).toBe(`${SALES}.yesterday.down:{"pct":5}`);
    expect(venueSalesTrend(t, -0.3, 'yesterday')).toBe(`${SALES}.yesterday.same`);
    expect(venueSalesTrend(t, null, 'before')).toBe(`${SALES}.before.none`);
  });

  it('shows the average order as money, or says there is none yet', () => {
    expect(venueAverageOrder(t, sales, money)).toBe('₹1,764');
    expect(venueAverageOrder(t, { average_order_paise: null }, money)).toBe(`${SALES}.noAverage`);
  });

  it('reports sales, each payment method used and refunds, then visitors and tables', () => {
    const lines = venueReportLines(
      t,
      { sales, footfall: { total_in: 64, total_out: 50 }, floor: { visits: 9, average_stay_minutes: 30 } },
      money,
    );
    expect(lines).toEqual([
      { label: `${SALES}.total`, value: '₹12,345' },
      { label: `${SALES}.paidOrders`, value: '7' },
      { label: `${SALES}.average`, value: '₹1,764' },
      { label: `${SALES}.method.UPI`, value: '₹12,345' },
      { label: `${SALES}.refunds`, value: '₹50' },
      { label: 'venueSmartCameras.insights.footfall.in', value: '64' },
      { label: 'venueSmartCameras.insights.footfall.out', value: '50' },
      { label: 'venueSmartCameras.insights.floor.visits', value: '9' },
      { label: 'venueSmartCameras.insights.floor.averageStay', value: 'venueSmartCameras.insights.floor.minutes:{"count":30}' },
    ]);
  });

  it('leaves out what is off, and says when no guest has left a table yet', () => {
    const labels = venueReportLines(t, { sales, footfall: null, floor: null }, money).map((line) => line.label);
    expect(labels).not.toContain('venueSmartCameras.insights.footfall.in');
    expect(labels).not.toContain('venueSmartCameras.insights.floor.visits');
    expect(venueReportLines(t, { sales, floor: { visits: 0, average_stay_minutes: null } }, money).at(-1)?.value).toBe(
      'venueSmartCameras.insights.floor.noStays',
    );
  });

  it('shares as text under its title and downloads as a file Excel reads as UTF-8', () => {
    const lines = [
      { label: 'Sales', value: '₹12,345' },
      { label: 'Paid orders', value: '7' },
    ];
    expect(venueReportText('Report for 18 Dec', lines)).toBe('Report for 18 Dec\n\nSales: ₹12,345\nPaid orders: 7');
    const csv = venueReportCsv(t, 'Report for 18 Dec', lines);
    expect(csv.codePointAt(0)).toBe(0xfeff);
    expect(parseCsv(csv.slice(1))).toEqual([
      ['Report for 18 Dec', 'venueSmartCameras.insights.report.value'],
      ['Sales', '₹12,345'],
      ['Paid orders', '7'],
    ]);
  });

  it('allows 92 days and no more', () => {
    const from = '2026-01-01T00:00:00.000Z';
    const to = (ms: number) => new Date(Date.parse(from) + ms).toISOString();
    expect(VENUE_INSIGHT_RANGE_MAX_MS).toBe(92 * 86_400_000);
    expect(isVenueInsightRangeTooLong({ from, to: to(VENUE_INSIGHT_RANGE_MAX_MS) })).toBe(false);
    expect(isVenueInsightRangeTooLong({ from, to: to(VENUE_INSIGHT_RANGE_MAX_MS + 1) })).toBe(true);
  });
});
