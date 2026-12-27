import type { ImageFit } from '../../lib/image-fit';
import type { SectionKind } from './queries';

/** The two pictures a home-section item can carry. */
export interface ItemImagePreset {
  image: ImageFit;
  /** Only the kinds that draw a separate phone picture have one. */
  mobile?: ImageFit;
}

/** A blog post's cover, whole on its card. */
export const BLOG_COVER_FIT: ImageFit = { width: 1200, height: 800, mode: 'contain' };

/**
 * The size each storefront slot draws its picture at: an upload is resized to
 * it first, whole. The store never cuts a picture, so a clear background (PNG
 * or WebP) suits both the light and the dark look.
 */
export const ITEM_IMAGE_PRESETS: Partial<Record<SectionKind, ItemImagePreset>> = {
  HERO_SLIDER: {
    image: { width: 1600, height: 1240, mode: 'contain' },
    mobile: { width: 1000, height: 1000, mode: 'contain' },
  },
  PROMO_BANNERS: {
    image: { width: 932, height: 980, mode: 'contain' },
    mobile: { width: 900, height: 900, mode: 'contain' },
  },
  CATEGORY_ICONS: { image: { width: 480, height: 480, mode: 'contain' } },
  TRUST_BAND: { image: { width: 160, height: 160, mode: 'contain' } },
  VIDEO: { image: { width: 1280, height: 720, mode: 'contain' } },
  USP_STRIP: { image: { width: 160, height: 160, mode: 'contain' } },
  PET_TYPES: { image: { width: 1256, height: 840, mode: 'contain' } },
  RANGE_SHOWCASE: { image: { width: 1200, height: 640, mode: 'contain' } },
  EARN_PROMO: { image: { width: 1200, height: 640, mode: 'contain' } },
};

/** A payment method's mark in the store footer. */
export const PAYMENT_BADGE_FIT: ImageFit = { width: 160, height: 64, mode: 'contain' };
