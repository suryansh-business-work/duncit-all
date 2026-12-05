import type { ChipProps } from '@mui/material';
import type { DownloadDataState, DownloadHealth, DownloadPlatform, StoreDownloadFigure } from './queries';

/**
 * The page's words for the server's enums. Every key is written out literally,
 * once, because the localization gate finds keys by searching the source.
 */

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

export const PLATFORM_LABEL: Record<DownloadPlatform, string> = {
  ANDROID: 'analytics.appDownloads.platform.android',
  IOS: 'analytics.appDownloads.platform.ios',
};

export const STATE_LABEL: Record<DownloadDataState, string> = {
  REPORTED: 'analytics.appDownloads.state.reported',
  PARTIAL: 'analytics.appDownloads.state.partial',
  NOT_YET_REPORTED: 'analytics.appDownloads.state.notYetReported',
  NO_HISTORY: 'analytics.appDownloads.state.noHistory',
  NOT_CONFIGURED: 'analytics.appDownloads.state.notConfigured',
  INTEGRATION_ERROR: 'analytics.appDownloads.state.integrationError',
};

export const HEALTH_LOOK: Record<DownloadHealth, { label: string; color: ChipProps['color'] }> = {
  OK: { label: 'analytics.appDownloads.health.ok', color: 'success' },
  STALE: { label: 'analytics.appDownloads.health.stale', color: 'warning' },
  FAILING: { label: 'analytics.appDownloads.health.failing', color: 'error' },
  WAITING: { label: 'analytics.appDownloads.health.waiting', color: 'info' },
  NOT_CONFIGURED: { label: 'analytics.appDownloads.health.notConfigured', color: 'default' },
};

export const PERIOD_LABEL: Partial<Record<string, string>> = {
  TODAY: 'analytics.appDownloads.summary.today',
  YESTERDAY: 'analytics.appDownloads.summary.yesterday',
  LAST_7_DAYS: 'analytics.appDownloads.summary.last7',
  LAST_30_DAYS: 'analytics.appDownloads.summary.last30',
  LAST_90_DAYS: 'analytics.appDownloads.summary.last90',
  LIFETIME: 'analytics.appDownloads.summary.lifetime',
};

/** A store figure's field, or — when the store has not published those days — the reason, never a 0. */
export function figureText(
  figure: StoreDownloadFigure | undefined,
  field: 'downloads' | 'first_time' | 'redownloads',
  t: Translate,
  formatNumber: (value: number) => string
): string {
  if (!figure) return '';
  const value = figure[field];
  if (value === null || value === undefined) {
    return figure.state === 'REPORTED' || figure.state === 'PARTIAL' ? '' : t(STATE_LABEL[figure.state]);
  }
  const shown = formatNumber(value);
  return figure.state === 'PARTIAL'
    ? t('analytics.appDownloads.state.partialValue', {
        vars: { value: shown, reported: figure.days_reported, requested: figure.days_requested },
      })
    : shown;
}

/** The figure of one platform in a list of store figures. */
export const figureOf = (figures: readonly StoreDownloadFigure[], platform: DownloadPlatform) =>
  figures.find((figure) => figure.platform === platform);
