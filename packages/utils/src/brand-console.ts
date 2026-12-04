/**
 * A brand's Analytics and Logs tabs — the framework-free half, shared by the
 * Partner and Products consoles (@duncit/shell's BrandAnalyticsPanel /
 * BrandLogsPanel) and the native Brand Studio. Labels are literal keys so the
 * localization gate sees them; nothing is frozen at module scope.
 */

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
