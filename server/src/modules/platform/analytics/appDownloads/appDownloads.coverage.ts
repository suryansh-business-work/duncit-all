import { AppInsightDayModel, AppInsightStateModel, type IAppInsightState } from '../appInsights/appInsights.model';
import { STORE_REPORT_ZONES, type AppInsightStore } from '../appInsights/appInsights.metrics';
import { readAppleInsightsConfig, readPlayInsightsConfig } from '../appInsights/appInsights.config';
import { reportedThroughOf, statusOf, type AppInsightStatus } from '../appInsights/appInsights.status';
import { daysIn, type DayRange } from './appDownloads.days';

/**
 * How far each store's official numbers can be trusted, day by day — so a
 * figure is never a bare number but a number with its state:
 *
 * REPORTED — every day asked for is published; a day with no row is a real 0.
 * PARTIAL — some days are published, the rest are not yet (or before history).
 * NOT_YET_REPORTED — none of the days is published yet (the stores lag).
 * NO_HISTORY — the days are before the first day the history holds.
 * NOT_CONFIGURED — the store's credentials are not set (Tech > Environment Variables).
 * INTEGRATION_ERROR — the days are not published here because the last sync failed.
 */

export type DownloadPlatform = 'ANDROID' | 'IOS';
export const DOWNLOAD_PLATFORMS: readonly DownloadPlatform[] = ['ANDROID', 'IOS'];
export const STORE_OF: Readonly<Record<DownloadPlatform, AppInsightStore>> = { ANDROID: 'GOOGLE_PLAY', IOS: 'APP_STORE' };

export type DownloadDataState =
  | 'REPORTED'
  | 'PARTIAL'
  | 'NOT_YET_REPORTED'
  | 'NO_HISTORY'
  | 'NOT_CONFIGURED'
  | 'INTEGRATION_ERROR';

export interface StoreCoverage {
  platform: DownloadPlatform;
  store: AppInsightStore;
  configured: boolean;
  status: AppInsightStatus;
  /** First day the history holds; null before any data. */
  firstDay: string | null;
  /** Newest store day published (zeros included); null when nothing is. */
  reportedThrough: string | null;
  zone: string;
  lastSuccessAt: Date | null;
  lastAttemptAt: Date | null;
  lastError: string;
  missing: string[];
}

const CONFIG_READERS = { GOOGLE_PLAY: readPlayInsightsConfig, APP_STORE: readAppleInsightsConfig } as const;

async function coverageOf(platform: DownloadPlatform): Promise<StoreCoverage> {
  const store = STORE_OF[platform];
  const [config, state, first] = await Promise.all([
    CONFIG_READERS[store](),
    AppInsightStateModel.findOne({ store }).lean<IAppInsightState>(),
    AppInsightDayModel.findOne({ store, dimension: 'TOTAL' }).sort({ day: 1 }).select('day').lean<{ day: string }>(),
  ]);
  const configured = Boolean(config.config);
  return {
    platform,
    store,
    configured,
    status: statusOf(configured, state),
    firstDay: first?.day ?? null,
    reportedThrough: reportedThroughOf(store, state),
    zone: STORE_REPORT_ZONES[store],
    lastSuccessAt: state?.last_success_at ?? null,
    lastAttemptAt: state?.last_attempt_at ?? null,
    lastError: state?.last_error ?? '',
    missing: config.missing,
  };
}

/** Both stores' coverage, Android first. */
export const loadCoverage = (): Promise<StoreCoverage[]> => Promise.all(DOWNLOAD_PLATFORMS.map(coverageOf));

export interface RangeState {
  state: DownloadDataState;
  /** The published part of the range, or null when none is. */
  covered: DayRange | null;
  daysRequested: number;
  daysReported: number;
}

/** What a store can say about a range of its days. */
export function rangeState(coverage: StoreCoverage, range: DayRange): RangeState {
  const daysRequested = daysIn(range);
  const none = (state: DownloadDataState): RangeState => ({ state, covered: null, daysRequested, daysReported: 0 });
  if (!coverage.configured) return none('NOT_CONFIGURED');
  const unpublished = coverage.status === 'ERROR' ? 'INTEGRATION_ERROR' : 'NOT_YET_REPORTED';
  if (!coverage.reportedThrough || range.from > coverage.reportedThrough) return none(unpublished);
  if (!coverage.firstDay || range.to < coverage.firstDay) return none('NO_HISTORY');
  const covered = {
    from: range.from > coverage.firstDay ? range.from : coverage.firstDay,
    to: range.to < coverage.reportedThrough ? range.to : coverage.reportedThrough,
  };
  const daysReported = daysIn(covered);
  return { state: daysReported === daysRequested ? 'REPORTED' : 'PARTIAL', covered, daysRequested, daysReported };
}
