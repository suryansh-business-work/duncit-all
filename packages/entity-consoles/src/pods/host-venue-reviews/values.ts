import type { HostVenueGoogleStatus, HostVenueReviewStatus } from './queries';

type Translate = (key: string, opts?: { vars?: Record<string, string | number> }) => string;
type Tone = 'success' | 'warning' | 'error' | 'default';

/** A venue photo tile, for the host's uploads and Google's alike. */
export const PHOTO_SX = { width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 1, display: 'block' } as const;

/** Google's business states that a reviewer must notice; any other reads as open. */
export const CLOSED_KEYS: Record<string, string> = {
  CLOSED_TEMPORARILY: 'admin.hostVenueReviews.closedTemporarily',
  CLOSED_PERMANENTLY: 'admin.hostVenueReviews.closedPermanently',
};

export const STATUS_TONE: Record<HostVenueReviewStatus, Tone> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

export const GOOGLE_TONE: Record<HostVenueGoogleStatus, Tone> = {
  FOUND: 'success',
  NOT_FOUND: 'error',
  UNAVAILABLE: 'default',
};

export const statusLabels = (t: Translate): Record<HostVenueReviewStatus, string> => ({
  PENDING: t('admin.hostVenueReviews.status.pending'),
  APPROVED: t('admin.hostVenueReviews.status.approved'),
  REJECTED: t('admin.hostVenueReviews.status.rejected'),
});

export const googleLabels = (t: Translate): Record<HostVenueGoogleStatus, string> => ({
  FOUND: t('admin.hostVenueReviews.google.found'),
  NOT_FOUND: t('admin.hostVenueReviews.google.notFound'),
  UNAVAILABLE: t('admin.hostVenueReviews.google.unavailable'),
});

/** Null is a check that has not answered yet. */
export const googleLabel = (status: HostVenueGoogleStatus | null, t: Translate): string =>
  status ? googleLabels(t)[status] : t('admin.hostVenueReviews.notChecked');

export const confidenceText = (confidence: number | null, t: Translate): string =>
  confidence === null
    ? t('admin.hostVenueReviews.notScored')
    : t('admin.hostVenueReviews.confidenceValue', { vars: { score: confidence } });
