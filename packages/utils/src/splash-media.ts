/**
 * Width ÷ height from which a screen is "wide": an unfolded phone or a tablet
 * held upright (about 0.65–1), or any screen on its side. Ordinary phones are
 * about 0.45–0.56, so a portrait splash fills them with little cropped away.
 */
export const WIDE_SPLASH_RATIO = 0.6;

/** Where a full-screen crop is anchored, as a percentage down the picture. */
export const SPLASH_FOCUS = {
  /** The screen has the picture's own shape (or close): keep its middle. */
  centre: 50,
  /** A wide screen borrowing the tall phone art: keep the logo near the top. */
  wideBorrowed: 20,
} as const;

/** How the boot splash moves and how long it stays, in ms (mWeb + native). */
export const SPLASH_TIMING = {
  /** Counted from the moment the art is on screen. */
  imageHold: 1600,
  videoHold: 4000,
  /** A slow or dead network never holds the app back longer than this. */
  max: 6000,
  /** One loader icon's turn. */
  step: 320,
  /** One loading line's time on screen. */
  caption: 1100,
  /** The art's slow push in: its length and how far it goes. */
  zoom: 6000,
  zoomTo: 1.04,
} as const;

/** The loader's icons, in the order they light up: meet, plan, find, party. */
export const SPLASH_STEPS = ['people', 'plans', 'places', 'party'] as const;
export type SplashStep = (typeof SPLASH_STEPS)[number];

/** The loading lines the splash turns through; the first one stays under reduced motion. */
export const SPLASH_CAPTION_KEYS = [
  'mweb.splash.finding',
  'mweb.splash.planning',
  'mweb.splash.joining',
] as const;

export interface SplashAsset {
  url?: string | null;
  type?: string | null;
}

/**
 * Which of Admin > Branding's two boot splashes a screen of this size shows: the
 * fold one on a wide screen when it is set, otherwise the ordinary one. No url
 * means none is set and the app draws its logo. A type nobody chose is an image.
 * `focusY` is where to anchor the full-screen crop so the logo is never cut.
 */
export function splashMediaFor(
  screen: Readonly<{ width: number; height: number }>,
  phone: Readonly<SplashAsset>,
  fold: Readonly<SplashAsset>,
): { url: string; isVideo: boolean; focusY: number } {
  const wide = screen.width >= screen.height * WIDE_SPLASH_RATIO;
  const ownFoldArt = wide && Boolean(fold.url);
  const asset = ownFoldArt ? fold : phone;
  const url = asset.url ?? '';
  return {
    url,
    isVideo: url !== '' && asset.type === 'VIDEO',
    focusY: wide && !ownFoldArt ? SPLASH_FOCUS.wideBorrowed : SPLASH_FOCUS.centre,
  };
}
