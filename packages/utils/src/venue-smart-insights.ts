import { toCsv } from './csv';

/**
 * Venue Smart's reports — sales, visitors by hour and how the tables were used —
 * read the same way by the Venue Studio app and the Partners portal.
 * Framework-free.
 */

/** The longest range the server reads counts over (INSIGHT_RANGE_MAX_DAYS), in milliseconds. */
export const VENUE_INSIGHT_RANGE_MAX_MS = 92 * 86_400_000;

/** True when the server would refuse the range (ISO instants) as too long. */
export const isVenueInsightRangeTooLong = (range: Readonly<{ from: string; to: string }>): boolean =>
  Date.parse(range.to) - Date.parse(range.from) > VENUE_INSIGHT_RANGE_MAX_MS;

type ReportTranslate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** What the Sales cards read from venueSalesReport (a period) and venueTodaySummary (today). */
export interface VenueSalesLike {
  total_paise: number;
  refunds_paise: number;
  paid_orders: number;
  average_order_paise?: number | null;
  vs_previous_pct?: number | null;
  by_method: readonly Readonly<{ method: string; paise: number }>[];
}

/**
 * Sales against the days before: "Up 12% on …", "Down 5% on …", "The same as …"
 * or "Nothing to compare yet". `against` names what came before.
 */
export function venueSalesTrend(t: ReportTranslate, pct: number | null | undefined, against: 'yesterday' | 'before'): string {
  const base = `venueSmartCameras.insights.sales.${against}`;
  if (typeof pct !== 'number') return t(`${base}.none`);
  const rounded = Math.round(Math.abs(pct));
  if (rounded === 0) return t(`${base}.same`);
  return t(pct > 0 ? `${base}.up` : `${base}.down`, { vars: { pct: rounded } });
}

/** The average order as money, or the words for a period with no paid order. */
export const venueAverageOrder = (
  t: ReportTranslate,
  sales: Readonly<Pick<VenueSalesLike, 'average_order_paise'>>,
  money: (paise: number) => string,
): string =>
  typeof sales.average_order_paise === 'number'
    ? money(sales.average_order_paise)
    : t('venueSmartCameras.insights.sales.noAverage');

/** What a shared report holds; a part whose feature is off is left out. */
export interface VenueReportParts {
  sales: Readonly<VenueSalesLike>;
  footfall?: Readonly<{ total_in: number; total_out: number }> | null;
  floor?: Readonly<{ visits: number; average_stay_minutes?: number | null }> | null;
}

export interface VenueReportLine {
  label: string;
  value: string;
}

const salesReportLines = (t: ReportTranslate, sales: Readonly<VenueSalesLike>, money: (paise: number) => string): VenueReportLine[] => [
  { label: t('venueSmartCameras.insights.sales.total'), value: money(sales.total_paise) },
  { label: t('venueSmartCameras.insights.sales.paidOrders'), value: String(sales.paid_orders) },
  { label: t('venueSmartCameras.insights.sales.average'), value: venueAverageOrder(t, sales, money) },
  ...sales.by_method
    .filter((row) => row.paise !== 0)
    .map((row) => ({ label: t(`venueSmartCameras.insights.sales.method.${row.method}`), value: money(row.paise) })),
  { label: t('venueSmartCameras.insights.sales.refunds'), value: money(sales.refunds_paise) },
];

function floorReportLines(t: ReportTranslate, floor: NonNullable<VenueReportParts['floor']>): VenueReportLine[] {
  const minutes = floor.average_stay_minutes;
  return [
    { label: t('venueSmartCameras.insights.floor.visits'), value: String(floor.visits) },
    {
      label: t('venueSmartCameras.insights.floor.averageStay'),
      value:
        typeof minutes === 'number'
          ? t('venueSmartCameras.insights.floor.minutes', { vars: { count: minutes } })
          : t('venueSmartCameras.insights.floor.noStays'),
    },
  ];
}

/** The report's figures as "name, value" lines: sales first, then visitors and tables when they are counted. */
export function venueReportLines(t: ReportTranslate, parts: Readonly<VenueReportParts>, money: (paise: number) => string): VenueReportLine[] {
  const { sales, footfall, floor } = parts;
  return [
    ...salesReportLines(t, sales, money),
    ...(footfall
      ? [
          { label: t('venueSmartCameras.insights.footfall.in'), value: String(footfall.total_in) },
          { label: t('venueSmartCameras.insights.footfall.out'), value: String(footfall.total_out) },
        ]
      : []),
    ...(floor ? floorReportLines(t, floor) : []),
  ];
}

/** The report as a message to share: its title, then one figure per line. */
export const venueReportText = (title: string, lines: readonly Readonly<VenueReportLine>[]): string =>
  [title, '', ...lines.map((line) => `${line.label}: ${line.value}`)].join('\n');

/** Tells Excel the file is UTF-8, so the currency symbol reads right. */
const EXCEL_UTF8_MARK = String.fromCodePoint(0xfeff);

/** The report as a spreadsheet: the period's title over two columns, figure and value. */
export function venueReportCsv(t: ReportTranslate, title: string, lines: readonly Readonly<VenueReportLine>[]): string {
  const value = t('venueSmartCameras.insights.report.value');
  return EXCEL_UTF8_MARK + toCsv([title, value], lines.map((line) => ({ [title]: line.label, [value]: line.value })));
}

/** People in by hour of the day over the whole range, from the first busy hour to the last. */
export function venueFootfallHourlyBars(
  hourly: readonly Readonly<{ local_hour: number; in: number }>[],
): { hour: number; value: number }[] {
  const byHour = new Map<number, number>();
  for (const row of hourly) byHour.set(row.local_hour, (byHour.get(row.local_hour) ?? 0) + row.in);
  const busy = [...byHour.entries()].filter(([, value]) => value > 0).map(([hour]) => hour);
  if (busy.length === 0) return [];
  const first = Math.min(...busy);
  const last = Math.max(...busy);
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    hour: first + index,
    value: byHour.get(first + index) ?? 0,
  }));
}
