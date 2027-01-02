/** The set reasons a reviewer rejects a venue with, and what each is called. */
export const REJECT_REASONS = ['NOT_ENOUGH_DETAILS', 'NO_PHOTOS', 'UNSUITABLE', 'NOT_FOUND', 'OTHER'] as const;

export type HostVenueRejectReason = (typeof REJECT_REASONS)[number];

const KEYS: Record<HostVenueRejectReason, string> = {
  NOT_ENOUGH_DETAILS: 'admin.hostVenueReviews.reasons.notEnoughDetails',
  NO_PHOTOS: 'admin.hostVenueReviews.reasons.noPhotos',
  UNSUITABLE: 'admin.hostVenueReviews.reasons.unsuitable',
  NOT_FOUND: 'admin.hostVenueReviews.reasons.notFound',
  OTHER: 'admin.hostVenueReviews.reasons.other',
};

export const reasonNames = (codes: readonly HostVenueRejectReason[], t: (key: string) => string): string =>
  codes.map((code) => t(KEYS[code])).join(', ');

export const reasonLabel = (code: HostVenueRejectReason, t: (key: string) => string): string => t(KEYS[code]);
