/**
 * The Marketing Media Library — every name the module shares, in one place.
 *
 * An asset is one file a marketer gave: an image for banners (a logo, a
 * background, a photo or a sticker), or a video or sound file for reels. The
 * file always lives in the Duncit media store — ImageKit or the VPS — and a
 * link from anywhere else (a public link, a Google Drive file) is copied there
 * first, so nothing depends on a host we do not run. Files can be filed in
 * folders (mediaFolder.*); a Drive folder is a link to a Google Drive folder
 * that is read live, never copied.
 */
export const MEDIA_ASSET_KINDS = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER', 'VIDEO', 'AUDIO'] as const;
export type MediaAssetKind = (typeof MEDIA_ASSET_KINDS)[number];

/** The kinds that are pictures — the only ones a banner can draw. */
export const IMAGE_ASSET_KINDS: readonly MediaAssetKind[] = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER'];
export const isImageKind = (kind: MediaAssetKind): boolean => IMAGE_ASSET_KINDS.includes(kind);

/** The media family a kind holds: what the stored file's real type must start with. */
export const familyOf = (kind: MediaAssetKind): 'image' | 'video' | 'audio' => {
  if (kind === 'VIDEO') return 'video';
  if (kind === 'AUDIO') return 'audio';
  return 'image';
};

/** Each family in words, for refusals. */
export const FAMILY_WORDS = { image: 'a picture', video: 'a video', audio: 'a sound file' } as const;

export const MEDIA_ASSET_SOURCES = ['UPLOAD', 'LINK', 'DRIVE'] as const;
export type MediaAssetSource = (typeof MEDIA_ASSET_SOURCES)[number];

/** Where a library file is kept. */
export const MEDIA_ASSET_STORES = ['IMAGEKIT', 'VPS'] as const;
export type MediaAssetStore = (typeof MEDIA_ASSET_STORES)[number];

/** Where a new file goes: AUTO is ImageKit up to its 20 MB ceiling, the VPS above. */
export const MEDIA_STORAGE_CHOICES = ['AUTO', 'IMAGEKIT', 'VPS'] as const;
export type MediaStorageChoice = (typeof MEDIA_STORAGE_CHOICES)[number];

/** LIBRARY: holds files kept in the media store. DRIVE: a Google Drive folder, read live. */
export const MEDIA_FOLDER_SOURCES = ['LIBRARY', 'DRIVE'] as const;
export type MediaFolderSource = (typeof MEDIA_FOLDER_SOURCES)[number];

/** The bounds a folder is held to; the portal form mirrors them. */
export const FOLDER_LIMITS = { name: 60, depth: 6, per_parent: 200 } as const;

/** The bounds an asset is held to; the portal form mirrors them. */
export const MEDIA_LIMITS = {
  name: 80,
  tags: 10,
  tag: 30,
  url: 2048,
  /** Files moved to another folder in one go. */
  move: 100,
  bytes: 10 * 1024 * 1024,
  min_side: 16,
  max_side: 10_000,
} as const;

/** The formats sharp reports for the images a banner can draw; SVG is refused (it can reference other files). */
export const MEDIA_FORMATS: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/** Who reads the library and who changes it: the same people who read and make pod banners. */
export { READ_ROLES, EDIT_ROLES } from '../podPromo/podPromo.types';
