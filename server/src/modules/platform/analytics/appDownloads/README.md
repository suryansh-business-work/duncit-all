# App Downloads (Analytics › App Downloads)

How many people downloaded Duncit, and what happened next. Two kinds of number
sit side by side and are **never added together**:

| Kind | Where it comes from | Days |
|---|---|---|
| Store downloads (official) | Google Play bulk reports and App Store Analytics Reports, synced by `../appInsights` | each store's own calendar day (Play: America/Los_Angeles, Apple: UTC) |
| Observed by Duncit | `app_installs` (first opens), `users` (registrations, verified phones), `app_sessions` (active users) | the admin's zone (Admin › Settings, Asia/Kolkata) |

## Definitions

- **Google Play downloads** = Daily Device Installs (reinstalls included);
  first-time = Daily User Installs; redownloads are not reported by Google (null).
- **App Store downloads** = first-time downloads + redownloads (restores and
  pre-orders left out).
- **First opens** = devices (the install's DUID, kept in Keychain / secure
  storage) seen opening the iOS or Android app for the first time. Needs
  analytics consent; a download never opened never counts. Filled by the
  session rollup (`appInstall.record.ts`), seeded from stored sessions by a
  backfill with `include_observed`.
- **Registrations** = accounts created; per platform, accounts that have used
  that app. **Phone verified** = those whose phone is verified now.
- **Active users / installations** = signed-in members / devices with an iOS or
  Android session in the period.

## Data states

Every store figure carries a state (`appDownloads.coverage.ts`): REPORTED,
PARTIAL, NOT_YET_REPORTED, NO_HISTORY, NOT_CONFIGURED, INTEGRATION_ERROR. A
REPORTED day with no row is a real 0; anything not published is null with its
state, never 0. Combined totals and the download → registration estimate exist
only when every store asked for is REPORTED.

## Health

`appDownloads.health.ts`: OK, STALE (newest published day older than 4 days
for Play, 5 for Apple), FAILING (last sync failed), WAITING (nothing published
yet), NOT_CONFIGURED.

## API and MCP

All require `SUPER_ADMIN` or `ANALYTICS_MANAGER`, checked first. Each field is
also an MCP tool (category `analytics`):

| GraphQL | MCP tool |
|---|---|
| `getAppDownloads` (paged days) | `analytics_get_app_downloads` |
| `getTodayDownloads` | `analytics_get_today_downloads` |
| `getDownloadSummary` | `analytics_get_download_summary` |
| `getDownloadTrends` | `analytics_get_download_trends` |
| `getPlatformDownloadBreakdown` | `analytics_get_platform_download_breakdown` |
| `getDownloadConversion` | `analytics_get_download_conversion` |
| `getAppStoreIntegrationStatus` | `analytics_get_app_store_integration_status` |
| `getDownloadSyncLogs` | `analytics_get_download_sync_logs` |
| `syncAppDownloads` | `analytics_sync_app_downloads` |
| `backfillDownloadHistory` (asks for confirmation) | `analytics_backfill_download_history` |

## Notifications

The `APP_DOWNLOADS` entity dashboard (`../entity/appDownloads.analytics.ts`)
feeds the existing Analytics mails and alerts: new download data and
registrations in the scheduled digests, stale data through `ad_store_data_age`
and failing integrations through `ad_stores_not_ok`, each alert with its own
recipients, channels and once-a-day reminder.
