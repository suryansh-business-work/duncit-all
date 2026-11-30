import type { StatusChipColor } from '@duncit/ui';
import type { MediaAssetKind, MediaAssetSource } from './queries';

/**
 * The kinds and sources the Media Library renders, mapped to their
 * Localization keys — written out in full so the translation gate can see
 * every key a screen shows.
 */

export const MEDIA_KINDS: readonly MediaAssetKind[] = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER'];

export const KIND_LABEL: Record<MediaAssetKind, string> = {
  LOGO: 'marketing.mediaLibrary.kindLogo',
  BACKGROUND: 'marketing.mediaLibrary.kindBackground',
  PHOTO: 'marketing.mediaLibrary.kindPhoto',
  STICKER: 'marketing.mediaLibrary.kindSticker',
};

/** What each kind is for, under the kind picker. */
export const KIND_HINT: Record<MediaAssetKind, string> = {
  LOGO: 'marketing.mediaLibrary.kindLogoHint',
  BACKGROUND: 'marketing.mediaLibrary.kindBackgroundHint',
  PHOTO: 'marketing.mediaLibrary.kindPhotoHint',
  STICKER: 'marketing.mediaLibrary.kindStickerHint',
};

export const KIND_COLOR: Record<MediaAssetKind, StatusChipColor> = {
  LOGO: 'primary',
  BACKGROUND: 'info',
  PHOTO: 'success',
  STICKER: 'warning',
};

export const SOURCE_LABEL: Record<MediaAssetSource, string> = {
  UPLOAD: 'marketing.mediaLibrary.sourceUpload',
  LINK: 'marketing.mediaLibrary.sourceLink',
};

/** The library's tabs: every image, then one per kind. The value is the `?selectedtab=` in the address. */
export type MediaTab = 'all' | 'logos' | 'backgrounds' | 'photos' | 'stickers';

export const MEDIA_TABS: readonly { value: MediaTab; label: string }[] = [
  { value: 'all', label: 'marketing.mediaLibrary.tabAll' },
  { value: 'logos', label: 'marketing.mediaLibrary.tabLogos' },
  { value: 'backgrounds', label: 'marketing.mediaLibrary.tabBackgrounds' },
  { value: 'photos', label: 'marketing.mediaLibrary.tabPhotos' },
  { value: 'stickers', label: 'marketing.mediaLibrary.tabStickers' },
];

/** The kind each tab lists; null for All. */
export const TAB_KIND: Record<MediaTab, MediaAssetKind | null> = {
  all: null,
  logos: 'LOGO',
  backgrounds: 'BACKGROUND',
  photos: 'PHOTO',
  stickers: 'STICKER',
};

/** The tab that lists each kind, for links into the library. */
export const KIND_TAB: Record<MediaAssetKind, MediaTab> = {
  LOGO: 'logos',
  BACKGROUND: 'backgrounds',
  PHOTO: 'photos',
  STICKER: 'stickers',
};

/** The library page, opened on one kind's tab. */
export const mediaLibraryPath = (kind: MediaAssetKind): string => `/studio/media?selectedtab=${KIND_TAB[kind]}`;

/** The bounds the API holds an image to (server crm/marketing/mediaAsset — AddMediaAssetInput / UpdateMediaAssetInput). */
export const MEDIA_LIMITS = { name: 80, tags: 10, tag: 30 } as const;
