import { mapSearchUrl } from '@duncit/location';
import { coverImageUrl, podPendingReaders } from '@duncit/utils';
import { fallbackT } from '../../i18n/fallback';
import type { PendingMedia, PodPendingVenue } from './queries';

/** Pure derivations for the post-create venue-approval waiting page — kept out
 * of the components so every branch is unit-testable. Native twin lives in
 * app/mobile-app/src/utils/pod-pending.ts (rule 27). */

/** The pod card's still, or null when the cover carries no image to show. */
export function pendingPodImage(media: readonly PendingMedia[]): string | null {
  return coverImageUrl(media) ?? null;
}

export const { approvalBadge, pendingBannerState, podPendingStatus } = podPendingReaders(fallbackT);

export {
  mailtoUrl,
  telUrl,
  whatsappUrl,
  type ApprovalBadge,
  type ApprovalIcon,
  type ApprovalTone,
  type PendingBannerIcon,
  type PendingBannerState,
} from '@duncit/utils';

/** Google-Maps deep link — `lat,lng` when the venue is geocoded, else its name
 * + address. Null when neither is available. */
export function venueMapUrl(venue: Readonly<PodPendingVenue>): string | null {
  const geocoded = venue.lat != null && venue.lng != null;
  const query = geocoded
    ? `${venue.lat},${venue.lng}`
    : [venue.venue_name, venue.address].filter(Boolean).join(', ');
  if (!query) return null;
  return mapSearchUrl(query);
}
