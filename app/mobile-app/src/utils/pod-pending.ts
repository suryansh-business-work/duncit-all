/** Pure derivations for the post-create venue-approval waiting screen — kept
 * out of the components so every branch is unit-testable. mWeb twin (rule 27). */

import { coverImageUrl, podPendingReaders, type HostVenueRequestKind } from '@duncit/utils';

import { fallbackT, type Translate } from '@/i18n/fallback';

export interface PendingMedia {
  url: string;
  type: string;
}

/** The pod card's still, or null when the cover carries no image to show. */
export function pendingPodImage(media: readonly PendingMedia[]): string | null {
  return coverImageUrl(media) ?? null;
}

const readers = podPendingReaders(fallbackT);

export const { approvalBadge, podPendingStatus } = readers;

/** The shared banner, with this platform's name for the swap icon. */
export function pendingBannerState(
  status?: string | null,
  t: Translate = fallbackT,
  update?: HostVenueRequestKind,
) {
  const banner = readers.pendingBannerState(status, t, update);
  return { ...banner, icon: banner.icon === 'swap' ? ('swap-horiz' as const) : banner.icon };
}

export {
  mailtoUrl,
  telUrl,
  whatsappUrl,
  type ApprovalBadge,
  type ApprovalIcon,
  type ApprovalTone,
} from '@duncit/utils';

/** Google-Maps deep link — `lat,lng` when the venue is geocoded, else its name
 * + address. Same URL grammar as @duncit/location's mapSearchUrl (web twin —
 * that package is MUI/web-only, so the native app mirrors the format here). */
export function venueMapUrl(
  venue: Readonly<{
    venue_name: string;
    address?: string | null;
    lat?: number | null;
    lng?: number | null;
  }>,
): string | null {
  const query =
    venue.lat != null && venue.lng != null
      ? `${venue.lat},${venue.lng}`
      : [venue.venue_name, venue.address].filter(Boolean).join(', ');
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
