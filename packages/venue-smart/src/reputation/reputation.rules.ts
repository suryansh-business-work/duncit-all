import type { VenueComplaintStatus, VenueGoogleState, VenueReplyStatus, VenueReplyStyle, VenueReviewSource } from '@duncit/gql-types';
import type { ReputationT } from './copy';

/**
 * Reviews & ratings' plain rules, the same on the web and in the Venue Studio
 * app: the periods the dashboard reads, when Google's own numbers may show
 * (never added to Duncit's), and the choices each filter offers.
 */

/** The dashboard's periods, in days back from now. */
export const REPUTATION_PERIOD_DAYS = [7, 30, 90] as const;
export type ReputationPeriod = (typeof REPUTATION_PERIOD_DAYS)[number];
export const DEFAULT_REPUTATION_PERIOD: ReputationPeriod = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The `from` and `to` (ISO date-times) of the last `days` days up to `now`. */
export function reputationWindow(days: number, now: Date): { from: string; to: string } {
  return { from: new Date(now.getTime() - days * DAY_MS).toISOString(), to: now.toISOString() };
}

/** Google's rating may show only while the profile is connected, or was and did not answer the last check. */
export const showsGoogleNumbers = (state: VenueGoogleState): boolean => state === 'CONNECTED' || state === 'SYNC_FAILED';

/** Connect for a venue that never connected; Connect again for every other state. */
export const connectKey = (state: VenueGoogleState): string => (state === 'NOT_CONNECTED' ? 'venueReputation.google.connect' : 'venueReputation.google.reconnect');

export const REVIEW_SOURCES = ['VENUE', 'TABLE', 'POS_RECEIPT', 'POD_COMPLETION', 'VISIT', 'NFC'] as const satisfies readonly VenueReviewSource[];
export const REPLY_STYLES = ['PROFESSIONAL', 'FRIENDLY', 'CONCISE'] as const satisfies readonly VenueReplyStyle[];
export const REPLY_STATUSES = ['PENDING_APPROVAL', 'PUBLISHED', 'REJECTED'] as const satisfies readonly VenueReplyStatus[];
export const COMPLAINT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const satisfies readonly VenueComplaintStatus[];
/** The star filters, best first; '' is every rating. */
export const STAR_FILTERS = ['5', '4', '3', '2', '1'] as const;

/** A guest's quick note in words: its venueFeedback label when one exists, else the tag as the server sent it. */
export function themeLabel(t: ReputationT, has: (key: string) => boolean, tag: string): string {
  const key = `venueFeedback.tags.${tag}`;
  return has(key) ? t(key) : tag;
}

/** "4.3 out of 5". */
export const ratingText = (t: ReputationT, value: number): string => t('venueReputation.common.outOf', { vars: { value: value.toFixed(1) } });

/** What the Google sign-in's return (`?google=`) says, and how loudly. */
export function googleReturnNotice(t: ReputationT, result: string, error: string | null): { text: string; severity: 'success' | 'info' | 'error' } | null {
  if (result === 'connected') return { text: t('venueReputation.google.connected'), severity: 'success' };
  if (result === 'cancelled') return { text: t('venueReputation.google.cancelled'), severity: 'info' };
  if (result === 'failed') return { text: error || t('venueReputation.google.failed'), severity: 'error' };
  return null;
}

/** A Google action only the venue owner may take: a refusal says so instead of the server's words. */
export const OWNER_ONLY = { FORBIDDEN: 'venueReputation.google.ownerOnly' } as const;
/** Only the venue approves or removes its reply: Duncit staff are refused. */
export const VENUE_ONLY = { FORBIDDEN: 'venueReputation.approvals.staffCannotApprove' } as const;
