import { BANNER_DIMENSIONS } from '../podPromo/banner/banner.theme';

/**
 * Pod banners — every name the module shares, in one place.
 *
 * A banner is one image made for one pod and kept in Marketing › Banners.
 * TEMPLATE banners are a Duncit banner style filled with the pod's details
 * and the Media Library images a person picked; CUSTOM banners are a layout
 * somebody wrote (usually an AI chat over MCP) that the server draws.
 */
export const POD_BANNER_SIZES = ['PORTRAIT', 'SQUARE', 'STORY', 'LANDSCAPE'] as const;
export type PodBannerSize = (typeof POD_BANNER_SIZES)[number];

export const POD_BANNER_ENGINES = ['TEMPLATE', 'CUSTOM'] as const;
export type PodBannerEngine = (typeof POD_BANNER_ENGINES)[number];

/** Pixel sizes; Portrait and Square are the Pod Promos carousel's own. */
export const POD_BANNER_DIMENSIONS: Record<PodBannerSize, { width: number; height: number }> = {
  PORTRAIT: BANNER_DIMENSIONS.PORTRAIT,
  SQUARE: BANNER_DIMENSIONS.SQUARE,
  STORY: { width: 1080, height: 1920 },
  LANDSCAPE: { width: 1200, height: 628 },
};

/** The size's name in a banner's default name ("Jam night · Story"). */
export const SIZE_LABELS: Record<PodBannerSize, string> = {
  PORTRAIT: 'Portrait',
  SQUARE: 'Square',
  STORY: 'Story',
  LANDSCAPE: 'Landscape',
};

/** The bounds a banner is held to; the portal form mirrors them. */
export const BANNER_LIMITS = {
  name: 80,
  /** The cover title's own limit (COPY_LIMITS.title). */
  headline: 60,
  /** The cover button's own limit (COPY_LIMITS.cta). */
  cta: 18,
  logos: 3,
  pod: 2048,
  design_chars: 100_000,
  layers: 60,
  text: 400,
  pod_photos: 20,
} as const;

/** Who reads banners and who makes them: the Pod Promos banner roles. */
export { READ_ROLES, EDIT_ROLES } from '../podPromo/podPromo.types';
