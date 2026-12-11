import { gql, type TypedDocumentNode } from '@apollo/client';
import type { AppUpdateNotice, AppUpdateNoticeInput, InstalledVersions } from '@duncit/gql-types';
import type { AppBuildApp, AppBuildPlatform } from '../../app-builds/queries';

export type { AppUpdateNotice, InstalledVersionRow, InstalledVersions, InstalledVersionState } from '@duncit/gql-types';

/** The windows a person picks from; the server takes any whole number of days from 1 to 365. */
export const ACTIVE_DAY_CHOICES = [7, 30, 90] as const;
export const DEFAULT_ACTIVE_DAYS = 30;

/** Which versions people run on one platform, against what its store hands out now. */
export const INSTALLED_APP_VERSIONS: TypedDocumentNode<
  { installedAppVersions: InstalledVersions },
  { app: AppBuildApp; platform: AppBuildPlatform; active_days: number; refresh?: boolean }
> = gql`
  query InstalledAppVersions($app: AppBuildApp!, $platform: AppBuildPlatform!, $active_days: Int, $refresh: Boolean) {
    installedAppVersions(app: $app, platform: $platform, active_days: $active_days, refresh: $refresh) {
      app
      platform
      active_days
      devices
      users
      outdated_devices
      outdated_users
      not_reported_devices
      can_notify
      rows { version state devices users last_seen_at }
      store { configured error fetched_at live_version store_url }
      recent_notices { id live_version status users delivered failed error sent_by created_at }
    }
  }
`;

/** One push and inbox message to everyone still on an older version. */
export const NOTIFY_OUTDATED_APP_USERS: TypedDocumentNode<
  { notifyOutdatedAppUsers: AppUpdateNotice },
  { app: AppBuildApp; platform: AppBuildPlatform; input: AppUpdateNoticeInput }
> = gql`
  mutation NotifyOutdatedAppUsers($app: AppBuildApp!, $platform: AppBuildPlatform!, $input: AppUpdateNoticeInput!) {
    notifyOutdatedAppUsers(app: $app, platform: $platform, input: $input) {
      id
      live_version
      status
      users
      delivered
      failed
      error
      sent_by
      created_at
    }
  }
`;
