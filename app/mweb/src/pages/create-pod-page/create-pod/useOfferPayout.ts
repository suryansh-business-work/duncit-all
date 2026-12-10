import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import type { QueryVenueOfferQuoteArgs } from '@duncit/gql-types';
import { useUserInfo } from '../../../user-info/useUserInfo';
import { payoutPodTermsOf } from './create-pod.min-paid-guests';
import type { CreatePodForm } from './create-pod.types';
import { offerOfForm } from './useOfferQuote';
import { VENUE_OFFER_PAYOUT } from './venueOffer';

const PAYOUT_DEBOUNCE_MS = 300;

/**
 * The host's own payout for the offer (`venueOfferQuote` with `pod_terms`):
 * what they take home at the minimum paid guests and with every seat sold, as
 * the ticket price and the minimum are typed. Asked apart from the quote, so a
 * ticket price never re-prices the venue; debounced like the quote. Nothing is
 * asked for a free pod or venue, a pod with no price yet, or a minimum that is
 * not valid (the step does not ask it for the host's own venue). Native twin:
 * useOfferPayout.
 */
export function useOfferPayout(form: CreatePodForm) {
  const hostUserId = useUserInfo().me?.user_id;
  const offer = offerOfForm(form);
  form.watch(['pod_type', 'pod_amount', 'min_paid_guests']);
  const values = form.getValues();
  const podTerms = offer && values.venue_id ? payoutPodTermsOf(values) : null;
  const key = podTerms ? JSON.stringify({ venue_id: values.venue_id, offer, pod_terms: podTerms }) : '';
  const [sent, setSent] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setSent(key), PAYOUT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key]);
  const sentVars: QueryVenueOfferQuoteArgs | null = sent ? { ...JSON.parse(sent), host_user_id: hostUserId } : null;
  const { data, loading, error } = useQuery(VENUE_OFFER_PAYOUT, {
    variables: sentVars ?? { venue_id: '', offer: { start_at: '', end_at: '', model: 'FLAT', rate: 0 } },
    skip: !sentVars,
    fetchPolicy: 'cache-first',
  });
  const settled = sent === key && Boolean(key);
  const answer = settled && !error ? data?.venueOfferQuote : undefined;
  return {
    /** Null while nothing is asked, the request is in flight, it failed, or the server refused it. */
    payout: answer?.ok ? (answer.payout ?? null) : null,
    /** The server refused the offer as priced (e.g. the payout comes to nothing); `message` says why when it does. */
    refused: answer?.ok === false,
    message: answer?.message ?? null,
    loading: Boolean(key) && (!settled || loading),
    error: settled ? (error ?? null) : null,
  };
}
