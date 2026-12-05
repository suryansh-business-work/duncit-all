import type { StatusChipColor } from '@duncit/ui';
import type { MediaAssetKind, MediaAssetSource, MediaFolderSource, MediaStorageChoice, MediaStore } from './queries';

/**
 * The kinds and sources the Media Library renders, mapped to their
 * Localization keys — written out in full so the translation gate can see
 * every key a screen shows.
 */

export const MEDIA_KINDS: readonly MediaAssetKind[] = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER', 'VIDEO', 'AUDIO'];

/** The kinds a banner can use: pictures only. */
export const IMAGE_KINDS: readonly MediaAssetKind[] = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER'];

/** What sort of file a kind holds: a picture, a video or a sound file. */
export type MediaFamily = 'image' | 'video' | 'audio';

export const familyOf = (kind: MediaAssetKind): MediaFamily => {
  if (kind === 'VIDEO') return 'video';
  if (kind === 'AUDIO') return 'audio';
  return 'image';
};

export const isImageKind = (kind: MediaAssetKind): boolean => familyOf(kind) === 'image';

/** What a kind's file picker offers. */
export const FAMILY_ACCEPT: Record<MediaFamily, string> = { image: 'image/*', video: 'video/*', audio: 'audio/*' };

export const KIND_LABEL: Record<MediaAssetKind, string> = {
  LOGO: 'marketing.mediaLibrary.kindLogo',
  BACKGROUND: 'marketing.mediaLibrary.kindBackground',
  PHOTO: 'marketing.mediaLibrary.kindPhoto',
  STICKER: 'marketing.mediaLibrary.kindSticker',
  VIDEO: 'marketing.mediaLibrary.kindVideo',
  AUDIO: 'marketing.mediaLibrary.kindAudio',
};

/** What each kind is for, under the kind picker. */
export const KIND_HINT: Record<MediaAssetKind, string> = {
  LOGO: 'marketing.mediaLibrary.kindLogoHint',
  BACKGROUND: 'marketing.mediaLibrary.kindBackgroundHint',
  PHOTO: 'marketing.mediaLibrary.kindPhotoHint',
  STICKER: 'marketing.mediaLibrary.kindStickerHint',
  VIDEO: 'marketing.mediaLibrary.kindVideoHint',
  AUDIO: 'marketing.mediaLibrary.kindAudioHint',
};

export const KIND_COLOR: Record<MediaAssetKind, StatusChipColor> = {
  LOGO: 'primary',
  BACKGROUND: 'info',
  PHOTO: 'success',
  STICKER: 'warning',
  VIDEO: 'secondary',
  AUDIO: 'default',
};

export const SOURCE_LABEL: Record<MediaAssetSource, string> = {
  UPLOAD: 'marketing.mediaLibrary.sourceUpload',
  LINK: 'marketing.mediaLibrary.sourceLink',
  DRIVE: 'marketing.mediaLibrary.sourceDrive',
};

export const FOLDER_SOURCES: readonly MediaFolderSource[] = ['LIBRARY', 'DRIVE'];

export const FOLDER_SOURCE_LABEL: Record<MediaFolderSource, string> = {
  LIBRARY: 'marketing.mediaLibrary.folderLibrary',
  DRIVE: 'marketing.mediaLibrary.folderDrive',
};

export const FOLDER_SOURCE_HINT: Record<MediaFolderSource, string> = {
  LIBRARY: 'marketing.mediaLibrary.folderLibraryHint',
  DRIVE: 'marketing.mediaLibrary.folderDriveHint',
};

export const STORE_LABEL: Record<MediaStore, string> = {
  IMAGEKIT: 'marketing.mediaLibrary.storeImagekit',
  VPS: 'marketing.mediaLibrary.storeVps',
};

export const STORAGE_CHOICES: readonly MediaStorageChoice[] = ['AUTO', 'IMAGEKIT', 'VPS'];

export const STORAGE_LABEL: Record<MediaStorageChoice, string> = {
  AUTO: 'marketing.mediaLibrary.storageAuto',
  IMAGEKIT: 'marketing.mediaLibrary.storeImagekit',
  VPS: 'marketing.mediaLibrary.storeVps',
};

/** Where a browser upload lands for each choice; the server keeps the VPS and ImageKit folders on that store (mediaAsset.service LIBRARY_UPLOAD_FOLDERS). */
export const UPLOAD_FOLDER: Record<MediaStorageChoice, string> = {
  AUTO: '/marketing/media_library',
  IMAGEKIT: '/marketing/media_library/imagekit',
  VPS: '/marketing/media_library/vps',
};

/** The store filter over the list: everything, or one store. The value is the `?storage=` in the address. */
export type StoreFilter = 'all' | MediaStore;

export const STORE_FILTERS: readonly { value: StoreFilter; label: string }[] = [
  { value: 'all', label: 'marketing.mediaLibrary.storeAll' },
  { value: 'IMAGEKIT', label: 'marketing.mediaLibrary.storeImagekit' },
  { value: 'VPS', label: 'marketing.mediaLibrary.storeVps' },
];

export const storeFilterOf = (raw: string | null): StoreFilter => (raw === 'IMAGEKIT' || raw === 'VPS' ? raw : 'all');

/** The library's tabs: every image, then one per kind. The value is the `?selectedtab=` in the address. */
export type MediaTab = 'all' | 'logos' | 'backgrounds' | 'photos' | 'stickers' | 'videos' | 'audio';

export const MEDIA_TABS: readonly { value: MediaTab; label: string }[] = [
  { value: 'all', label: 'marketing.mediaLibrary.tabAll' },
  { value: 'logos', label: 'marketing.mediaLibrary.tabLogos' },
  { value: 'backgrounds', label: 'marketing.mediaLibrary.tabBackgrounds' },
  { value: 'photos', label: 'marketing.mediaLibrary.tabPhotos' },
  { value: 'stickers', label: 'marketing.mediaLibrary.tabStickers' },
  { value: 'videos', label: 'marketing.mediaLibrary.tabVideos' },
  { value: 'audio', label: 'marketing.mediaLibrary.tabAudio' },
];

/** The kind each tab lists; null for All. */
export const TAB_KIND: Record<MediaTab, MediaAssetKind | null> = {
  all: null,
  logos: 'LOGO',
  backgrounds: 'BACKGROUND',
  photos: 'PHOTO',
  stickers: 'STICKER',
  videos: 'VIDEO',
  audio: 'AUDIO',
};

/** The tab that lists each kind, for links into the library. */
export const KIND_TAB: Record<MediaAssetKind, MediaTab> = {
  LOGO: 'logos',
  BACKGROUND: 'backgrounds',
  PHOTO: 'photos',
  STICKER: 'stickers',
  VIDEO: 'videos',
  AUDIO: 'audio',
};

/** The library page, opened on one kind's tab. */
export const mediaLibraryPath = (kind: MediaAssetKind): string => `/studio/media?selectedtab=${KIND_TAB[kind]}`;

/** The bounds the API holds an image to (server crm/marketing/mediaAsset — AddMediaAssetInput / UpdateMediaAssetInput). */
export const MEDIA_LIMITS = { name: 80, tags: 10, tag: 30 } as const;

/** The bounds the API holds a folder to (server mediaAsset.types FOLDER_LIMITS). */
export const FOLDER_LIMITS = { name: 60 } as const;

/** The folder the page has open, kept in the address so a link opens the same place. */
export const FOLDER_PARAM = 'folder';
export const STORE_PARAM = 'storage';
