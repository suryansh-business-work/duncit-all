/**
 * Width ÷ height from which a screen is "wide": an unfolded phone or a tablet
 * held upright (about 0.65–1), or any screen on its side. Ordinary phones are
 * about 0.45–0.56, so a portrait splash fills them with little cropped away.
 */
export const WIDE_SPLASH_RATIO = 0.6;

export interface SplashAsset {
  url?: string | null;
  type?: string | null;
}

/**
 * Which of Admin > Branding's two boot splashes a screen of this size shows: the
 * fold one on a wide screen when it is set, otherwise the ordinary one. No url
 * means none is set and the app draws its logo. A type nobody chose is an image.
 */
export function splashMediaFor(
  screen: Readonly<{ width: number; height: number }>,
  phone: Readonly<SplashAsset>,
  fold: Readonly<SplashAsset>,
): { url: string; isVideo: boolean } {
  const wide = screen.width >= screen.height * WIDE_SPLASH_RATIO;
  const asset = wide && fold.url ? fold : phone;
  const url = asset.url ?? '';
  return { url, isVideo: url !== '' && asset.type === 'VIDEO' };
}
