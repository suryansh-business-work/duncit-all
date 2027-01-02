import { useCallback, useRef, useState } from 'react';
import { venueRequestsChanged } from '@duncit/utils';

import type { VenueOfferInput } from '@/generated/graphql/graphql';
import { HostRerequestCheckDocument } from '@/graphql/host-request-toast';
import { RejectVenueCounterOfferDocument } from '@/graphql/venue-offer';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * A pod whose venue countered still holds that venue's time: before it can ask
 * another, the counter is declined. The new venue is checked first, so nothing
 * is given up for a request that could not be sent; and once declined, a retry
 * does not decline again. `released` says the counter is gone. mWeb twin.
 */
export function useReleaseCounter(podId: string, countered: boolean) {
  const { t } = useTranslation();
  const done = useRef(false);
  const [released, setReleased] = useState(false);

  const release = useCallback(
    async (input: Readonly<{ venue_id: string; venue_offer: unknown }>) => {
      if (!countered || done.current) return;
      const checked = await graphqlRequest(
        HostRerequestCheckDocument,
        // The form built this offer; the shared fast-mode contract only passes it through.
        { venue_id: input.venue_id, offer: input.venue_offer as VenueOfferInput },
        { auth: true },
      );
      const quote = checked.venueOfferQuote;
      if (!quote.ok) throw new Error(quote.message ?? t('mweb.hostRequestToast.checkFailed'));
      await graphqlRequest(
        RejectVenueCounterOfferDocument,
        { pod_id: podId, reason: null, round: null },
        { auth: true },
      );
      done.current = true;
      setReleased(true);
      venueRequestsChanged();
    },
    [countered, podId, t],
  );

  return { release, released };
}
