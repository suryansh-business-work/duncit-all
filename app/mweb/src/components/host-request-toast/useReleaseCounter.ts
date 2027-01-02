import { useCallback, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { REJECT_VENUE_COUNTER_OFFER_SDL, venueRequestsChanged } from '@duncit/utils';
import { gql } from '@apollo/client';

import { useTranslation } from '../../i18n/useTranslation';
import { HOST_REREQUEST_CHECK } from './queries';

const REJECT = gql(REJECT_VENUE_COUNTER_OFFER_SDL);

/**
 * A pod whose venue countered still holds that venue's time: before it can ask
 * another, the counter is declined. The new venue is checked first, so nothing
 * is given up for a request that could not be sent; and once declined, a retry
 * does not decline again. `released` says the counter is gone.
 */
export function useReleaseCounter(podId: string, countered: boolean) {
  const client = useApolloClient();
  const { t } = useTranslation();
  const done = useRef(false);
  const [released, setReleased] = useState(false);

  const release = useCallback(
    async (input: Readonly<{ venue_id: string; venue_offer: unknown }>) => {
      if (!countered || done.current) return;
      const checked = await client.query({
        query: HOST_REREQUEST_CHECK,
        variables: { venue_id: input.venue_id, offer: input.venue_offer },
        fetchPolicy: 'no-cache',
      });
      const quote = checked.data?.venueOfferQuote;
      if (!quote?.ok) throw new Error(quote?.message ?? t('mweb.hostRequestToast.checkFailed'));
      await client.mutate({ mutation: REJECT, variables: { pod_id: podId } });
      done.current = true;
      setReleased(true);
      venueRequestsChanged();
    },
    [client, countered, podId, t]
  );

  return { release, released };
}
