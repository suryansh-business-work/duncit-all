import type { StatusChipColor } from '@duncit/ui';
import type { MediaAssetKind } from '../media-library-page/queries';
import type { PodBannerEngine, PodBannerSize } from './queries';

/**
 * The sizes, engines and resource slots Banners renders, mapped to their
 * Localization keys — written out in full so the translation gate can see
 * every key a screen shows.
 */

export const BANNER_SIZES: readonly PodBannerSize[] = ['PORTRAIT', 'SQUARE', 'STORY', 'LANDSCAPE'];

/** Each size with its pixels in the label, so a person knows what they get. */
export const SIZE_LABEL: Record<PodBannerSize, string> = {
  PORTRAIT: 'marketing.banners.sizePortrait',
  SQUARE: 'marketing.banners.sizeSquare',
  STORY: 'marketing.banners.sizeStory',
  LANDSCAPE: 'marketing.banners.sizeLandscape',
};

/** Where each size is used, under the size picker. */
export const SIZE_HINT: Record<PodBannerSize, string> = {
  PORTRAIT: 'marketing.banners.sizePortraitHint',
  SQUARE: 'marketing.banners.sizeSquareHint',
  STORY: 'marketing.banners.sizeStoryHint',
  LANDSCAPE: 'marketing.banners.sizeLandscapeHint',
};

export const ENGINE_LABEL: Record<PodBannerEngine, string> = {
  TEMPLATE: 'marketing.banners.engineTemplate',
  CUSTOM: 'marketing.banners.engineCustom',
};

export const ENGINE_COLOR: Record<PodBannerEngine, StatusChipColor> = {
  TEMPLATE: 'primary',
  CUSTOM: 'info',
};

/** One resource slot of the template: which form field, which Media Library kind fills it, its label and hint. */
export interface ResourceSlot {
  field: 'background_asset_id' | 'photo_asset_id' | 'sticker_asset_id';
  kind: MediaAssetKind;
  label: string;
  hint: string;
}

export const SINGLE_SLOTS: readonly ResourceSlot[] = [
  { field: 'background_asset_id', kind: 'BACKGROUND', label: 'marketing.banners.background', hint: 'marketing.banners.backgroundHint' },
  { field: 'photo_asset_id', kind: 'PHOTO', label: 'marketing.banners.photo', hint: 'marketing.banners.photoHint' },
  { field: 'sticker_asset_id', kind: 'STICKER', label: 'marketing.banners.sticker', hint: 'marketing.banners.stickerHint' },
];

/** The bounds the API holds a template banner to (server crm/marketing/podBanner — PodBannerTemplateInput). */
export const BANNER_LIMITS = { name: 80, headline: 60, cta: 18, logos: 3 } as const;
