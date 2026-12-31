/** A picture drawn from the web, or one the build ships with (a `require`d asset). */
export type AuthPicture = number | { uri: string };

/** What a sign-in screen draws behind its heading. A video wins; the picture shows until it plays. */
export interface AuthHeroMedia {
  videoUrl: string;
  picture: AuthPicture | null;
  hasHero: boolean;
}

/** The two switches, each with its asset, as every app's login background is stored. */
export interface LoginBackgroundFields {
  login_background_image_enabled?: boolean | null;
  login_background_image_url?: string | null;
  login_background_video_enabled?: boolean | null;
  login_background_video_url?: string | null;
}

/**
 * A hero is its switch AND its asset — an admin who turns one off keeps the URL
 * they picked, so the URL alone must not draw anything. With neither, `shipped`
 * (a picture in the build) stands in, or nothing.
 */
export function authHeroMediaOf(
  fields: LoginBackgroundFields | null | undefined,
  shipped: AuthPicture | null = null,
): AuthHeroMedia {
  const videoUrl =
    (fields?.login_background_video_enabled && fields.login_background_video_url) || '';
  const imageUrl =
    (fields?.login_background_image_enabled && fields.login_background_image_url) || '';
  const picture = imageUrl ? { uri: imageUrl } : shipped;
  return { videoUrl, picture, hasHero: videoUrl !== '' || picture !== null };
}
