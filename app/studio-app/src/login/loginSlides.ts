import { gql } from '@/generated/graphql';
import type { AuthPicture } from '@/components/AuthBackground/types';
import { AppBuildApp } from '@/generated/graphql/graphql';
import type { StudioAppId } from '@/studio/variant/studioVariants';

/**
 * The Getting started pictures Admin > Login Pages set for one studio app, in order. Public
 * (the sign-in screen has no session yet) and its own query, so an older
 * server that does not know it only costs the bundled pictures.
 */
export const StudioLoginSlidesDocument = gql(`
  query StudioAppLoginSlides($app: AppBuildApp!) {
    studioLoginSlides(app: $app) {
      image_urls
    }
  }
`);

/** The login image and video Admin > Login Pages set for one studio app: its own query, for the same reason. */
export const StudioLoginBackgroundDocument = gql(`
  query StudioAppLoginBackground($app: AppBuildApp!) {
    studioLoginBackground(app: $app) {
      login_background_image_enabled
      login_background_image_url
      login_background_video_enabled
      login_background_video_url
    }
  }
`);

/** Each studio app as the server names it. */
export const STUDIO_BUILD_APP: Readonly<Record<StudioAppId, AppBuildApp>> = {
  venue: AppBuildApp.Venue,
  host: AppBuildApp.Host,
  club: AppBuildApp.Club,
  brand: AppBuildApp.Brand,
  gig: AppBuildApp.Gig,
};

/**
 * The pictures each app ships with (Pexels, credited in assets/login/CREDITS.md),
 * shown until Admin sets its own and whenever the server cannot be asked.
 */
export const BUNDLED_SLIDES: Readonly<Record<StudioAppId, readonly AuthPicture[]>> = {
  venue: [
    require('../../assets/login/venue-1.jpg'),
    require('../../assets/login/venue-2.jpg'),
    require('../../assets/login/venue-3.jpg'),
  ],
  host: [
    require('../../assets/login/host-1.jpg'),
    require('../../assets/login/host-2.jpg'),
    require('../../assets/login/host-3.jpg'),
  ],
  club: [
    require('../../assets/login/club-1.jpg'),
    require('../../assets/login/club-2.jpg'),
    require('../../assets/login/club-3.jpg'),
  ],
  brand: [
    require('../../assets/login/brand-1.jpg'),
    require('../../assets/login/brand-2.jpg'),
    require('../../assets/login/brand-3.jpg'),
  ],
  gig: [
    require('../../assets/login/gig-1.jpg'),
    require('../../assets/login/gig-2.jpg'),
    require('../../assets/login/gig-3.jpg'),
  ],
};

/** The photo each app ships with behind its sign-in screens: portrait, faces high, so the heading's fade leaves them clear. */
export const BUNDLED_BACKGROUND: Readonly<Record<StudioAppId, AuthPicture>> = {
  venue: require('../../assets/login/venue-bg.jpg'),
  host: require('../../assets/login/host-bg.jpg'),
  club: require('../../assets/login/club-bg.jpg'),
  brand: require('../../assets/login/brand-bg.jpg'),
  gig: require('../../assets/login/gig-bg.jpg'),
};
