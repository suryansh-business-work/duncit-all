import { isBrandColorEntry, type BannerKitValues } from '@duncit/forms/schemas';

/** Whose kit it is: a venue's photos are its space, a host's are portraits plus past events. */
export type BannerKitEntity = 'VENUE' | 'HOST';

export type BannerKitPhotoList = 'photos' | 'event_photos';

/** `BannerKit` as the API answers it. */
export interface BannerKitData extends BannerKitValues {
  suggested_photos: readonly string[];
}

/** Where a kit's uploads are filed — the venue's own folder, or the host's (the Partner app's). */
export const BANNER_KIT_FOLDER: Readonly<Record<BannerKitEntity, string>> = {
  VENUE: '/venues',
  HOST: '/hosts/photo',
};

const copyPhotos = (photos: readonly { url: string; caption: string }[]) =>
  photos.map(({ url, caption }) => ({ url, caption }));

/** The kit as the form edits it: what the API answered, minus what it only suggests. */
export function toBannerKitValues(kit: BannerKitData): BannerKitValues {
  return {
    logo_url: kit.logo_url,
    instagram_handle: kit.instagram_handle,
    collab_opt_in: kit.collab_opt_in,
    photos: copyPhotos(kit.photos),
    event_photos: copyPhotos(kit.event_photos),
    tagline: kit.tagline,
    bio: kit.bio,
    brand_color: kit.brand_color,
  };
}

/**
 * A photo list after the upload field changed its URLs: the URLs in their new
 * order, each keeping the caption it already had.
 */
export function photosForUrls(
  current: readonly { url: string; caption: string }[],
  urls: readonly string[],
) {
  const captions = new Map(current.map((photo) => [photo.url, photo.caption]));
  return urls.map((url) => ({ url, caption: captions.get(url) ?? '' }));
}

/**
 * The preview slide's fill: the partner's colour (their DATA, not a design
 * value) once a full #rrggbb is typed, the theme's primary until then — a
 * half-typed colour is not drawn while the form is still saying so.
 */
export const previewBackground = (brandColor: string): string =>
  brandColor && isBrandColorEntry(brandColor) ? brandColor : '$primary';
