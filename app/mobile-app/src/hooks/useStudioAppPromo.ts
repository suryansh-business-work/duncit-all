import { useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { logs } from '@duncit/logs';
import {
  studioAppPromo,
  type StudioAppListing,
  type StudioAppPromo,
  type StudioAppTarget,
} from '@duncit/utils';

import { MobileStudioAppsDocument } from '@/graphql/studio-apps';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * Whether this build IS a studio app (app/studio-app sets `extra.studioApp`):
 * it reuses the member screens, and must not advertise itself or a sibling.
 */
export function isStudioAppBuild(): boolean {
  return Boolean(Constants.expoConfig?.extra?.studioApp);
}

/**
 * The "Get the <app> app" card a screen shows (@duncit/utils studioAppPromo),
 * read once when the screen opens. Public — sent without a token. Null while
 * loading, inside a studio app, when the app is on no store yet, and on a
 * failure, which is logged: an optional promo never shows an error.
 */
export function useStudioAppPromo(target: StudioAppTarget): StudioAppPromo | null {
  const [apps, setApps] = useState<readonly StudioAppListing[] | null>(null);
  const inStudioApp = isStudioAppBuild();
  useEffect(() => {
    if (inStudioApp) return undefined;
    let mounted = true;
    graphqlRequest(MobileStudioAppsDocument)
      .then((data) => {
        if (mounted) setApps(data.studioApps);
      })
      .catch((error: unknown) => {
        logs.mobileApp.error('studio-apps', 'promo', { error });
      });
    return () => {
      mounted = false;
    };
  }, [inStudioApp]);
  // Inside a studio app nothing is fetched, so `apps` stays null and so does the card.
  return studioAppPromo(apps, target);
}
