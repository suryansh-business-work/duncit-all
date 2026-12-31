import Constants from 'expo-constants';

import { studioVariantOf, type StudioVariant } from '@/studio/variant/studioVariants';

/**
 * The studio app this build is, from the app config's `extra.studioApp`
 * (app.config.js writes it from STUDIO_APP at build time). Read on each call,
 * so a test can set the config and see the matching app.
 */
export const currentStudio = (): StudioVariant =>
  studioVariantOf(Constants.expoConfig?.extra?.studioApp);
