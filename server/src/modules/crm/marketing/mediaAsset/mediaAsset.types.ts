/**
 * The Marketing Media Library — every name the module shares, in one place.
 *
 * An asset is one image a marketer gave for banners: a logo, a background, a
 * photo or a sticker. The file always lives on the Duncit CDN; a link from
 * anywhere else is copied there first, so a banner never depends on a host we
 * do not run.
 */
export const MEDIA_ASSET_KINDS = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER'] as const;
export type MediaAssetKind = (typeof MEDIA_ASSET_KINDS)[number];

export const MEDIA_ASSET_SOURCES = ['UPLOAD', 'LINK'] as const;
export type MediaAssetSource = (typeof MEDIA_ASSET_SOURCES)[number];

/** The bounds an asset is held to; the portal form mirrors them. */
export const MEDIA_LIMITS = {
  name: 80,
  tags: 10,
  tag: 30,
  url: 2048,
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
