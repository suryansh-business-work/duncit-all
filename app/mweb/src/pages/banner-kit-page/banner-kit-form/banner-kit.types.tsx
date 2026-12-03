import type { Control } from 'react-hook-form';
import { isBrandColorEntry, type BannerKitValues } from '@duncit/forms/schemas';
import type { BannerKitData } from '../queries';

/**
 * The banner kit form's values and rules come from @duncit/forms, shared with
 * the Partner app and the native app (rules 27 + 56); what is here is mWeb's
 * own wiring around them.
 */
export { BANNER_KIT_LIMITS, makeBannerKitSchema, normalizeInstagramHandle, type BannerKitValues } from '@duncit/forms/schemas';

/** Whose kit it is: a venue's photos are its space, a host's are portraits plus past events. */
export type BannerKitEntity = 'VENUE' | 'HOST';

export type BannerKitPhotoList = 'photos' | 'event_photos';

export type BannerKitControl = Control<BannerKitValues>;

/** Where a kit's uploads are filed — the venue's own folder, or the host's (as the Partner app files them). */
export const BANNER_KIT_FOLDER: Readonly<Record<BannerKitEntity, string>> = {
  VENUE: '/venues',
  HOST: '/hosts/photo',
};

const copyPhotos = (photos: readonly { url: string; caption: string }[]) => photos.map(({ url, caption }) => ({ url, caption }));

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
 * The preview slide's fill: the partner's colour (their DATA, not a design
 * value) once a full #rrggbb is typed, the theme's primary until then — a
 * half-typed colour is not drawn while the form is still saying so.
 */
export const previewBackground = (brandColor: string): string =>
  brandColor && isBrandColorEntry(brandColor) ? brandColor : 'primary.main';
