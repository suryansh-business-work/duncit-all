import { useEffect } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { logs } from '@duncit/logs';

import type { SplashSource } from '@/components/SplashOverlay/types';
import { gql } from '@/generated/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from '@/stores/create-query-store';
import type { StudioAppId } from '@/studio/variant/studioVariants';
import { STUDIO_BUILD_APP } from '@studio/login/loginSlides';
import { currentStudio } from '@studio/variant/currentStudio';

/**
 * The boot splash Admin > Branding set for one studio app. Public (it is drawn
 * before the session is read) and its own query, so an older server that does
 * not know it only costs the art.
 */
export const StudioSplashDocument = gql(`
  query StudioAppSplash($app: AppBuildApp!) {
    studioSplash(app: $app) {
      splash_url
      splash_type
      splash_fold_url
      splash_fold_type
    }
  }
`);

/** Each app's OS-splash mark (variants.js gives every app its own assets folder). */
export const LAUNCH_MARKS: Readonly<Record<StudioAppId, ImageSourcePropType>> = {
  venue: require('../../assets/splash-icon.png'),
  host: require('../../assets/host/splash-icon.png'),
  club: require('../../assets/club/splash-icon.png'),
  brand: require('../../assets/brand/splash-icon.png'),
  gig: require('../../assets/gig/splash-icon.png'),
};
/** app.json's expo-splash-screen `imageWidth`, which all five apps keep. */
const LAUNCH_MARK_SIZE = 200;

export const useStudioSplashStore = createQueryStore(() =>
  graphqlRequest(StudioSplashDocument, { app: STUDIO_BUILD_APP[currentStudio().id] }),
);

/**
 * What `@/components/SplashOverlay/useSplashSource` means inside the studio
 * apps: this app's own splash, not the Duncit app's. With none set, or while the
 * server is not answering, the app's own mark stays on the brand colour.
 */
export function useSplashSource(): SplashSource {
  const splash = useStudioSplashStore((s) => s.data?.studioSplash);
  const error = useStudioSplashStore((s) => s.error);
  const fetch = useStudioSplashStore((s) => s.fetch);

  useEffect(() => {
    fetch();
  }, [fetch]);

  useEffect(() => {
    if (error) logs.mobileApp.warn('studio-splash', 'studioSplash', { error });
  }, [error]);

  return {
    answered: Boolean(splash),
    failed: Boolean(error),
    phone: { url: splash?.splash_url, type: splash?.splash_type },
    fold: { url: splash?.splash_fold_url, type: splash?.splash_fold_type },
    launch: LAUNCH_MARKS[currentStudio().id],
    launchSize: LAUNCH_MARK_SIZE,
    brandLogo: false,
  };
}
