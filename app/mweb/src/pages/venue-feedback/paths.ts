/** Where a review QR lands: `${mwebUrl}/review/<venueId>?src=…&ref=…`, built by the server. */
export const VENUE_REVIEW_ROUTE = '/review/:venueId';

/** The feedback form for a venue, signed in. Sits beside the venue page (/venue/:venueId). */
export const VENUE_FEEDBACK_ROUTE = '/venue/:venueId/feedback';

/** Every venue feedback the person gave, signed in. */
export const VENUE_FEEDBACK_HISTORY_PATH = '/venue-feedback';

export const venueFeedbackPath = (venueId: string): string => `/venue/${encodeURIComponent(venueId)}/feedback`;
