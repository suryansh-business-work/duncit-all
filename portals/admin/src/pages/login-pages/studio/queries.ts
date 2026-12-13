import { gql } from '@apollo/client';
import type { StudioLoginApp } from '../apps';

/** One studio app's login slider pictures, in order. Empty = the app's own. */
export const STUDIO_LOGIN_SLIDES = gql`
  query StudioLoginSlides($app: AppBuildApp!) {
    studioLoginSlides(app: $app) {
      app
      image_urls
    }
  }
`;

/** Replaces the app's pictures with the list given, in that order. */
export const UPDATE_STUDIO_LOGIN_SLIDES = gql`
  mutation UpdateStudioLoginSlides($app: AppBuildApp!, $image_urls: [String!]!) {
    updateStudioLoginSlides(app: $app, image_urls: $image_urls) {
      app
      image_urls
    }
  }
`;

export interface StudioLoginSlidesData {
  studioLoginSlides: { app: StudioLoginApp; image_urls: string[] } | null;
}
