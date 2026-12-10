import type { ResultOf, VariablesOf } from '@graphql-typed-document-node/core';

import { VenueOfferPayoutDocument } from '@/graphql/venue-offer';
import { useSettledQuery } from '@/hooks/useSettledQuery';
import { graphqlRequest } from '@/services/graphql.client';

type PayoutVars = VariablesOf<typeof VenueOfferPayoutDocument>;
export type OfferPayoutAnswer = ResultOf<typeof VenueOfferPayoutDocument>['venueOfferQuote'];

/**
 * Create Pod's payout for the host's offer: what they take home at the
 * minimum paid guests and with every seat sold, with the ticket price and the
 * minimum typed so far (`venueOfferQuote` with `pod_terms`). Asked on its own,
 * so typing a ticket price never re-prices the venue's quote; `vars` null (no
 * complete offer, a free pod, no price yet) asks nothing. mWeb twin:
 * useOfferPayout.
 */
export function useOfferPayout(vars: PayoutVars | null, failedText: string) {
  return useSettledQuery<PayoutVars, OfferPayoutAnswer>(
    vars,
    async (settled) => {
      const data = await graphqlRequest(VenueOfferPayoutDocument, settled, { auth: true });
      return data.venueOfferQuote;
    },
    failedText,
    'useOfferPayout',
  );
}
