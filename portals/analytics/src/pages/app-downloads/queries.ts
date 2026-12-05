import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  DownloadBackfillResult,
  DownloadConversion,
  DownloadDayPage,
  DownloadIntegrationStatus,
  DownloadSummary,
  MutationBackfillDownloadHistoryArgs,
  MutationSyncAppDownloadsArgs,
  PlatformDownloadBreakdown,
  QueryGetAppDownloadsArgs,
  QueryGetDownloadConversionArgs,
  QueryGetDownloadSummaryArgs,
  QueryGetPlatformDownloadBreakdownArgs,
} from '@duncit/gql-types';

export type {
  DownloadConversion,
  DownloadDay,
  DownloadDayPage,
  DownloadIntegrationStatus,
  DownloadPeriod,
  DownloadSlice,
  DownloadStoreIntegration,
  DownloadSummary,
  ObservedDownloadFigures,
  PlatformDownloadBreakdown,
  StoreDownloadFigure,
} from '@duncit/gql-types';
export type { DownloadDataState, DownloadHealth, DownloadPlatform } from '@duncit/gql-types';

/** A store's official figure: the numbers only mean something next to their state. */
const STORE_FIGURE = gql`
  fragment StoreDownloadFigureFields on StoreDownloadFigure {
    platform
    store
    downloads
    first_time
    redownloads
    state
    days_requested
    days_reported
    from
    to
    report_zone
  }
`;

/** What Duncit sees itself — first opens, registrations, verified phones, active users. */
const OBSERVED = gql`
  fragment ObservedDownloadFiguresFields on ObservedDownloadFigures {
    first_opens
    registrations
    phone_verified
    active_users
  }
`;

const INTEGRATION = gql`
  fragment DownloadIntegrationFields on DownloadIntegrationStatus {
    checked_at
    stores {
      platform
      store
      configured
      missing
      status
      health
      last_success_at
      last_error
      reported_through
      report_zone
      data_age_days
      next_sync_at
      setup_url
    }
    observed {
      installs_tracked
      last_first_open_at
    }
  }
`;

/** Both stores' health and the observed tracking — the cards above the dashboard. */
export const DOWNLOAD_STATUS: TypedDocumentNode<{ getAppStoreIntegrationStatus: DownloadIntegrationStatus }> = gql`
  query AppDownloadsStatus {
    getAppStoreIntegrationStatus {
      ...DownloadIntegrationFields
    }
  }
  ${INTEGRATION}
`;

/** Today, yesterday, 7/30/90 days and lifetime. */
export const DOWNLOAD_SUMMARY: TypedDocumentNode<{ getDownloadSummary: DownloadSummary }, QueryGetDownloadSummaryArgs> = gql`
  query AppDownloadsSummary($platform: DownloadPlatform) {
    getDownloadSummary(platform: $platform) {
      zone
      periods {
        key
        from
        to
        store_total
        stores {
          ...StoreDownloadFigureFields
        }
        observed {
          ...ObservedDownloadFiguresFields
        }
      }
      lifetime {
        key
        from
        to
        store_total
        stores {
          ...StoreDownloadFigureFields
        }
        observed {
          ...ObservedDownloadFiguresFields
        }
      }
    }
  }
  ${STORE_FIGURE}
  ${OBSERVED}
`;

/** The days of the dashboard's range, newest first — what the CSV export downloads. */
export const DOWNLOAD_DAYS: TypedDocumentNode<{ getAppDownloads: DownloadDayPage }, QueryGetAppDownloadsArgs> = gql`
  query AppDownloadsDays($from: String, $to: String, $platform: DownloadPlatform, $page: Int, $page_size: Int) {
    getAppDownloads(from: $from, to: $to, platform: $platform, page: $page, page_size: $page_size) {
      zone
      total
      rows {
        day
        stores {
          ...StoreDownloadFigureFields
        }
        observed {
          ...ObservedDownloadFiguresFields
        }
      }
    }
  }
  ${STORE_FIGURE}
  ${OBSERVED}
`;

export const DOWNLOAD_BREAKDOWN: TypedDocumentNode<
  { getPlatformDownloadBreakdown: PlatformDownloadBreakdown },
  QueryGetPlatformDownloadBreakdownArgs
> = gql`
  query AppDownloadsBreakdown($from: String, $to: String, $platform: DownloadPlatform) {
    getPlatformDownloadBreakdown(from: $from, to: $to, platform: $platform) {
      countries {
        platform
        source
        key
        value
      }
      devices {
        platform
        source
        key
        value
      }
    }
  }
`;

export const DOWNLOAD_CONVERSION: TypedDocumentNode<{ getDownloadConversion: DownloadConversion }, QueryGetDownloadConversionArgs> = gql`
  query AppDownloadsConversion($from: String, $to: String, $platform: DownloadPlatform) {
    getDownloadConversion(from: $from, to: $to, platform: $platform) {
      store_first_time
      app_registrations
      first_opens
      signed_in_installs
      registrations
      phone_verified
      download_to_registration_pct
      first_open_to_sign_in_pct
      registration_to_phone_verified_pct
    }
  }
`;

export const SYNC_APP_DOWNLOADS: TypedDocumentNode<
  { syncAppDownloads: DownloadIntegrationStatus },
  MutationSyncAppDownloadsArgs
> = gql`
  mutation SyncAppDownloads($store: AppInsightStore) {
    syncAppDownloads(store: $store) {
      ...DownloadIntegrationFields
    }
  }
  ${INTEGRATION}
`;

export const BACKFILL_DOWNLOADS: TypedDocumentNode<
  { backfillDownloadHistory: DownloadBackfillResult },
  MutationBackfillDownloadHistoryArgs
> = gql`
  mutation BackfillDownloadHistory($store: AppInsightStore, $include_observed: Boolean) {
    backfillDownloadHistory(store: $store, include_observed: $include_observed) {
      stores_started
      skipped
      observed_installs_seeded
      status {
        ...DownloadIntegrationFields
      }
    }
  }
  ${INTEGRATION}
`;

/** Everything the page reads from the stores' data — read again when a sync finishes. */
export const APP_DOWNLOADS_QUERIES = [
  'AppDownloadsSummary',
  'AppDownloadsDays',
  'AppDownloadsBreakdown',
  'AppDownloadsConversion',
  'AppInsightsSyncLogs',
  'EntityAnalytics',
];
