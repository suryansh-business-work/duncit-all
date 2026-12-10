import type { ResultOf } from '@graphql-typed-document-node/core';

import type { VenueOfferPodTermsInput } from '@/generated/graphql/graphql';
import { HostAcceptQuoteDocument } from '@/graphql/venue-offer';
import { useSettledQuery } from '@/hooks/useSettledQuery';
import { graphqlRequest } from '@/services/graphql.client';

export type HostAcceptQuote = ResultOf<typeof HostAcceptQuoteDocument>['hostAcceptQuote'];

interface AcceptQuoteVars {
  pod_id: string;
  pod_terms: VenueOfferPodTermsInput | null;
}

/**
 * Whether the host can accept the venue's counter with the ticket price and
 * minimum paid guests on screen (`podTerms`: only what they changed; null =
 * the pod's own), and their own payout at the minimum and with every seat sold
 * — asked before the accept is confirmed, so a loss is refused with its reason
 * first. `ready` false (the fields are not usable yet) asks nothing. mWeb twin:
 * useHostAcceptQuote.
 */
export function useHostAcceptQuote(
  podId: string,
  podTerms: VenueOfferPodTermsInput | null,
  ready: boolean,
  failedText: string,
) {
  const vars: AcceptQuoteVars | null =
    ready && podId ? { pod_id: podId, pod_terms: podTerms } : null;
  return useSettledQuery<AcceptQuoteVars, HostAcceptQuote>(
    vars,
    async (settled) => {
      const data = await graphqlRequest(
        HostAcceptQuoteDocument,
        { pod_id: settled.pod_id, ...(settled.pod_terms ? { pod_terms: settled.pod_terms } : {}) },
        { auth: true },
      );
      return data.hostAcceptQuote;
    },
    failedText,
    'useHostAcceptQuote',
  );
}
