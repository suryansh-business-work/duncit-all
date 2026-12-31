import { gql } from '@apollo/client';
import type { StudioLoginApp } from '../apps';
import type { DuncitLoginValues } from '../duncit/duncit-login.types';

/** One studio app's Getting started pictures, in order. Empty = the app's own. */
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

const BACKGROUND_FIELDS = `
  app
  login_background_image_enabled
  login_background_image_url
  login_background_video_enabled
  login_background_video_url
`;

/** One studio app's own login image and video. */
export const STUDIO_LOGIN_BACKGROUND = gql`
  query StudioLoginBackground($app: AppBuildApp!) {
    studioLoginBackground(app: $app) {
      ${BACKGROUND_FIELDS}
    }
  }
`;

export const UPDATE_STUDIO_LOGIN_BACKGROUND = gql`
  mutation UpdateStudioLoginBackground($app: AppBuildApp!, $input: StudioLoginBackgroundInput!) {
    updateStudioLoginBackground(app: $app, input: $input) {
      ${BACKGROUND_FIELDS}
    }
  }
`;

export interface StudioLoginBackgroundData {
  studioLoginBackground: (DuncitLoginValues & { app: StudioLoginApp }) | null;
}
