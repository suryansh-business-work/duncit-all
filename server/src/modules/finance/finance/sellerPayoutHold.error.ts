import { GraphQLError } from 'graphql';

const REASON = 'SELLER_PAYOUT_HELD';

/** A seller payout that may not be approved yet (or not for this much). The release stays PENDING. */
export const sellerPayoutHeld = (detail: string) =>
  new GraphQLError(`Seller payout held: ${detail}`, { extensions: { code: 'CONFLICT', reason: REASON } });

export const isSellerPayoutHeld = (error: unknown): error is GraphQLError =>
  error instanceof GraphQLError && error.extensions.reason === REASON;
