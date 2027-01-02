/** What the venue-approval waiting page says, and its contact links. Shared by mWeb and the app. */
import type { HostVenueRequestKind } from './host-venue-requests';

type PodPendingTranslate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

export type ApprovalTone = 'warning' | 'success' | 'error';

export type ApprovalIcon = 'schedule' | 'check-circle' | 'cancel';

export interface ApprovalBadge {
  label: string;
  icon: ApprovalIcon;
  tone: ApprovalTone;
}

/** Venue-card badge for the slot decision. The page stays reachable after the
 * venue decides, so every enum value maps to a badge. */
export function approvalBadge(
  status: string | null | undefined,
  t: PodPendingTranslate,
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
export type PendingBannerIcon = 'check-circle' | 'cancel' | 'swap' | 'timer-off';

export interface PendingBannerState {
  title: string;
  body: string;
  icon: PendingBannerIcon;
  tone: ApprovalTone;
}

/** The top banner follows the venue's decision too — a host who refreshes after
 * an approval must see the amber tick turn green, not the same waiting copy. */
export function pendingBannerState(
  status: string | null | undefined,
  t: PodPendingTranslate,
  update?: HostVenueRequestKind,
): PendingBannerState {
  if (update === 'COUNTERED' && status === 'PENDING') {
    return {
      title: t('mweb.podPending.bannerCounteredTitle'),
      body: t('mweb.podPending.bannerCounteredBody'),
      icon: 'swap',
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
  status: string | null | undefined,
  t: PodPendingTranslate,
  update?: HostVenueRequestKind,
): string {
  if (status === 'PENDING') return t('mweb.podPending.statusAwaitingVenue');
  if (status === 'DECLINED') {
    return t(update === 'EXPIRED' ? 'mweb.podPending.statusExpired' : 'mweb.podPending.statusVenueDeclined');
  }
  return t('mweb.podPending.statusLive');
}

export const telUrl = (phone: string): string => `tel:${phone}`;

export const mailtoUrl = (email: string): string => `mailto:${email}`;

/** wa.me chat link — WhatsApp accepts digits only, so the "+<ext> <number>"
 * contact format is stripped down. Null when no digits remain. */
export function whatsappUrl(number: string): string | null {
  // `replaceAll` needs lib ES2021 and one consumer targets ES2020, so the global regex stays.
  const digits = number.replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}

/** The three readers bound to an app's fallback strings, for callers with no translator of their own. */
export function podPendingReaders(fallback: PodPendingTranslate) {
  return {
    approvalBadge: (status?: string | null, t: PodPendingTranslate = fallback, update?: HostVenueRequestKind) =>
      approvalBadge(status, t, update),
    pendingBannerState: (status?: string | null, t: PodPendingTranslate = fallback, update?: HostVenueRequestKind) =>
      pendingBannerState(status, t, update),
    podPendingStatus: (status?: string | null, t: PodPendingTranslate = fallback, update?: HostVenueRequestKind) =>
      podPendingStatus(status, t, update),
  };
}
