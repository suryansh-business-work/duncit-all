import { z } from 'zod';
import type { ReputationT } from '../../copy';
import { REVIEW_SOURCES } from '../../reputation.rules';

/** A placement's optional label, counted on its own (a table number, a receipt run). */
export const REF_MAX = 40;

/** Where a review QR will be placed, and its optional label. */
export const makeReviewLinkSchema = (t: ReputationT) =>
  z.object({
    source: z.enum(REVIEW_SOURCES),
    ref: z.string().trim().max(REF_MAX, t('venueReputation.links.refTooLong', { vars: { max: REF_MAX } })),
  });

export type ReviewLinkValues = z.infer<ReturnType<typeof makeReviewLinkSchema>>;
