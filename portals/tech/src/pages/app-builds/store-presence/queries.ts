import { gql, type TypedDocumentNode } from '@apollo/client';
import type { MobileStorePresence } from '@duncit/gql-types';
import type { AppBuildApp, AppBuildPlatform } from '../queries';

export type { MobileStoreBuild, MobileStorePresence } from '@duncit/gql-types';

/** What Google Play or App Store Connect hands out right now; the server keeps it five minutes. */
export const MOBILE_STORE_PRESENCE: TypedDocumentNode<
  { mobileStorePresence: MobileStorePresence },
  { app: AppBuildApp; platform: AppBuildPlatform; refresh?: boolean }
> = gql`
  query MobileStorePresence($app: AppBuildApp!, $platform: AppBuildPlatform!, $refresh: Boolean) {
    mobileStorePresence(app: $app, platform: $platform, refresh: $refresh) {
      app
      platform
      configured
      error
      fetched_at
      live_version
      store_url
      live { version build_number track rollout_pct build_no }
      testing { version build_number track rollout_pct build_no }
    }
  }
`;
