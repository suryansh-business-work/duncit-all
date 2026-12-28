/**
 * A brand's Analytics and Logs tabs — the framework-free half, shared by the
 * Partner and Products consoles (@duncit/shell's BrandAnalyticsPanel /
 * BrandLogsPanel) and the native Brand Studio. Labels are literal keys so the
 * localization gate sees them; nothing is frozen at module scope.
 */

import { formatCount } from './club-admin-dashboard';
import { formatINR } from './format-money';
import type { FulfilmentTone } from './product-orders';

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** The windows the analytics selector offers, in days. */
export const BRAND_ANALYTICS_WINDOWS = [7, 30, 90] as const;
export type BrandAnalyticsWindow = (typeof BRAND_ANALYTICS_WINDOWS)[number];
export const DEFAULT_BRAND_ANALYTICS_WINDOW: BrandAnalyticsWindow = 30;

/** One day of the analytics trend: a 'yyyy-MM-dd' day, oldest first, zero-filled. */
export interface BrandAnalyticsPoint {
  date: string;
  orders: number;
  gross_revenue: number;
}

/** The most orders any single day of the window took; 0 when nothing sold. */
export const trendPeak = (trend: readonly BrandAnalyticsPoint[]): number =>
  Math.max(0, ...trend.map((point) => point.orders));

/** Each day's bar as a whole percentage of the busiest day; all zeros when nothing sold. */
export function trendBarPercents(trend: readonly BrandAnalyticsPoint[]): number[] {
  const peak = trendPeak(trend);
  return trend.map((point) => (peak === 0 ? 0 : Math.round((point.orders / peak) * 100)));
}

export type BrandChangeAction = 'CREATE' | 'UPDATE' | 'DELETE';
export type BrandChangeActorType = 'OWNER' | 'ADMIN' | 'SYSTEM';
export type BrandChangeSource = 'NATIVE' | 'MWEB' | 'ADMIN_PORTAL' | 'PORTAL' | 'SERVER';

/** How one enum value of the brand log reads (and filters). */
export interface BrandLogOption {
  value: string;
  label: string;
}

export const actionOptions = (t: Translate): BrandLogOption[] => [
  { value: 'CREATE', label: t('shell.brandConsole.actionCreate') },
  { value: 'UPDATE', label: t('shell.brandConsole.actionUpdate') },
  { value: 'DELETE', label: t('shell.brandConsole.actionDelete') },
];

export const actorOptions = (t: Translate): BrandLogOption[] => [
  { value: 'OWNER', label: t('shell.brandConsole.actorOwner') },
  { value: 'ADMIN', label: t('shell.brandConsole.actorAdmin') },
  { value: 'SYSTEM', label: t('shell.brandConsole.actorSystem') },
];

export const sourceOptions = (t: Translate): BrandLogOption[] => [
  { value: 'NATIVE', label: t('shell.brandConsole.sourceNative') },
  { value: 'MWEB', label: t('shell.brandConsole.sourceMweb') },
  { value: 'ADMIN_PORTAL', label: t('shell.brandConsole.sourceAdminPortal') },
  { value: 'PORTAL', label: t('shell.brandConsole.sourcePortal') },
  { value: 'SERVER', label: t('shell.brandConsole.sourceServer') },
];

/** The label for a stored enum value, or the raw value when the server sends a new one. */
export const labelOf = (options: BrandLogOption[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;

/** The figures the analytics tiles and the trend sentence read. */
export interface BrandAnalyticsFigures {
  days: number;
  orders: number;
  units_sold: number;
  gross_revenue: number;
  net_earnings: number;
  average_order_value: number;
  product_views: number;
  product_clicks: number;
  live_products: number;
  total_products: number;
  trend: readonly BrandAnalyticsPoint[];
}

export interface BrandAnalyticsTile {
  id: string;
  label: string;
  value: string;
}

/** The headline figures, zeros included — an empty window still reads as one. */
export const brandAnalyticsTiles = (t: Translate, figures: Readonly<BrandAnalyticsFigures>): BrandAnalyticsTile[] => [
  { id: 'orders', label: t('shell.brandConsole.kpiOrders'), value: formatCount(figures.orders) },
  { id: 'units', label: t('shell.brandConsole.kpiUnits'), value: formatCount(figures.units_sold) },
  { id: 'gross', label: t('shell.brandConsole.kpiGross'), value: formatINR(figures.gross_revenue) },
  { id: 'net', label: t('shell.brandConsole.kpiNet'), value: formatINR(figures.net_earnings) },
  { id: 'aov', label: t('shell.brandConsole.kpiAov'), value: formatINR(figures.average_order_value) },
  { id: 'views', label: t('shell.brandConsole.kpiViews'), value: formatCount(figures.product_views) },
  { id: 'clicks', label: t('shell.brandConsole.kpiClicks'), value: formatCount(figures.product_clicks) },
  {
    id: 'live',
    label: t('shell.brandConsole.kpiLive'),
    value: t('shell.brandConsole.liveOf', {
      vars: { live: formatCount(figures.live_products), total: formatCount(figures.total_products) },
    }),
  },
];

/** The daily strip in one sentence: what a screen reader hears instead of the bars. */
export const brandTrendSummary = (
  t: Translate,
  figures: Readonly<Pick<BrandAnalyticsFigures, 'days' | 'orders' | 'trend'>>,
): string =>
  t('shell.brandConsole.trendSummary', {
    vars: { days: figures.days, orders: formatCount(figures.orders), peak: formatCount(trendPeak(figures.trend)) },
  });

/** One changed field, as the server logs it. */
export interface BrandLogSource {
  field: string;
  field_label: string;
  old_value: string;
  new_value: string;
  action: string;
  actor_type: string;
  actor_name: string;
  source: string;
}

const LOG_TONES: Readonly<Record<string, FulfilmentTone>> = { CREATE: 'done', UPDATE: 'moving', DELETE: 'failed' };
const EMPTY_SIDE = '—';

/** One log row as a phone card reads it: the field, both values, what happened, and who did it from where. */
export function brandLogCard(t: Translate, row: Readonly<BrandLogSource>) {
  return {
    title: row.field_label || row.field,
    action: labelOf(actionOptions(t), row.action),
    tone: LOG_TONES[row.action] ?? 'neutral',
    oldValue: row.old_value || EMPTY_SIDE,
    newValue: row.new_value || EMPTY_SIDE,
    by: [row.actor_name, labelOf(actorOptions(t), row.actor_type), labelOf(sourceOptions(t), row.source)]
      .filter(Boolean)
      .join(' · '),
  };
}
