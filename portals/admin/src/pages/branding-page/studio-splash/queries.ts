import { gql } from '@apollo/client';
import type { StudioLoginApp } from '../../login-pages/apps';
import type { StudioSplashValues } from './studio-splash.types';

const SPLASH_FIELDS = `
  app
  splash_url
  splash_type
  splash_fold_url
  splash_fold_type
`;

/** One studio app's own boot splash. Blank addresses = the app's own mark. */
export const STUDIO_SPLASH = gql`
  query StudioSplash($app: AppBuildApp!) {
    studioSplash(app: $app) {
      ${SPLASH_FIELDS}
    }
  }
`;

export const UPDATE_STUDIO_SPLASH = gql`
  mutation UpdateStudioSplash($app: AppBuildApp!, $input: StudioSplashInput!) {
    updateStudioSplash(app: $app, input: $input) {
      ${SPLASH_FIELDS}
    }
  }
`;

export interface StudioSplashData {
  studioSplash: (StudioSplashValues & { app: StudioLoginApp }) | null;
}
