/** Pure derivations for the post-create venue-approval waiting screen — kept
 * out of the components so every branch is unit-testable. mWeb twin (rule 27). */

import { coverImageUrl, type HostVenueRequestKind } from '@duncit/utils';

import { fallbackT, type Translate } from '@/i18n/fallback';

export interface PendingMedia {
  url: string;
  type: string;
}

/** The pod card's still, or null when the cover carries no image to show. */
export function pendingPodImage(media: readonly PendingMedia[]): string | null {
  return coverImageUrl(media) ?? null;
}

export type ApprovalTone = 'warning' | 'success' | 'error';

export type ApprovalIcon = 'schedule' | 'check-circle' | 'cancel';

export interface ApprovalBadge {
  label: string;
  icon: ApprovalIcon;
  tone: ApprovalTone;
}

/** Venue-card badge for the slot decision. The screen stays reachable after
 * the venue decides, so every enum value maps to a badge. */
export function approvalBadge(
  status?: string | null,
  t: Translate = fallbackT,
  update?: HostVenueRequestKind,
): ApprovalBadge {
  if (status === 'APPROVED') {
    return { label: t('mweb.podPending.approvalApproved'), icon: 'check-circle', tone: 'success' };
  }
  if (status === 'DECLINED') {
    const key = update === 'EXPIRED' ? 'mweb.podPending.approvalExpired' : 'mweb.podPending.approvalDeclined';
    return { label: t(key), icon: 'cancel', tone: 'error' };
  }
  return { label: t('mweb.podPending.approvalPending'), icon: 'schedule', tone: 'warning' };
}

/** The banner only ever shows a decision, never the clock the venue badge
 * uses — a pod still waiting keeps the same tick, just in amber. */
export type PendingBannerIcon = 'check-circle' | 'cancel' | 'swap-horiz' | 'timer-off';

export interface PendingBannerState {
  title: string;
  body: string;
  icon: PendingBannerIcon;
  tone: ApprovalTone;
}

/** The top banner follows the venue's decision too — a host who refreshes after
 * an approval must see the amber tick turn green, not the same waiting copy. */
export function pendingBannerState(
  status?: string | null,
  t: Translate = fallbackT,
  update?: HostVenueRequestKind,
): PendingBannerState {
  if (update === 'COUNTERED' && status === 'PENDING') {
    return {
      title: t('mweb.podPending.bannerCounteredTitle'),
      body: t('mweb.podPending.bannerCounteredBody'),
      icon: 'swap-horiz',
      tone: 'warning',
    };
  }
  if (update === 'EXPIRED' && status === 'DECLINED') {
    return {
      title: t('mweb.podPending.bannerExpiredTitle'),
      body: t('mweb.podPending.bannerExpiredBody'),
      icon: 'timer-off',
      tone: 'error',
    };
  }
  if (status === 'PENDING') {
    return {
      title: t('mweb.podPending.bannerTitle'),
      body: t('mweb.podPending.bannerBody'),
      icon: 'check-circle',
      tone: 'warning',
    };
  }
  if (status === 'DECLINED') {
    return {
      title: t('mweb.podPending.bannerDeclinedTitle'),
      body: t('mweb.podPending.bannerDeclinedBody'),
      icon: 'cancel',
      tone: 'error',
    };
  }
  return {
    title: t('mweb.podPending.bannerApprovedTitle'),
    body: t('mweb.podPending.bannerApprovedBody'),
    icon: 'check-circle',
    tone: 'success',
  };
}

/** Pod-card "current status" line derived from the venue decision. */
export function podPendingStatus(
  status?: string | null,
  t: Translate = fallbackT,
  update?: HostVenueRequestKind,
): string {
  if (status === 'PENDING') return t('mweb.podPending.statusAwaitingVenue');
  if (status === 'DECLINED') {
    return t(update === 'EXPIRED' ? 'mweb.podPending.statusExpired' : 'mweb.podPending.statusVenueDeclined');
  }
  return t('mweb.podPending.statusLive');
}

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

export const telUrl = (phone: string): string => `tel:${phone}`;

export const mailtoUrl = (email: string): string => `mailto:${email}`;

/** wa.me chat link — WhatsApp accepts digits only, so the "+<ext> <number>"
 * contact format is stripped down. Null when no digits remain. */
export function whatsappUrl(number: string): string | null {
  const digits = number.replaceAll(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}
