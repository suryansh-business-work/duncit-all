import { gql } from '@/generated/graphql';

/**
 * The five studio apps and their store pages — public, no sign-in. The same
 * fields as `STUDIO_APPS_QUERY` in @duncit/utils (mWeb's); always pass the
 * answer through `studioAppPromo`.
 */
export const MobileStudioAppsDocument = gql(`
  query MobileStudioApps {
    studioApps {
      studio
      name
      mode
      play_store_url
      app_store_url
    }
  }
`);
