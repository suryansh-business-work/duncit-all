import { useMemo } from 'react';
import type { VenueOfferPodTermsInput } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { makePodTermsSchema, podTermsInputOf, type PodTermsSource, type PodTermsValues } from '../pod-terms/pod-terms';
import { useLiveQuote, type LiveQuoteSource } from '../useLiveQuote';
import { HOST_ACCEPT_QUOTE, type HostAcceptQuoteResult } from './queries';

type AcceptInput = { pod_terms: VenueOfferPodTermsInput | null };

const acceptSource = (podId: string): LiveQuoteSource<AcceptInput> => ({
  document: HOST_ACCEPT_QUOTE,
  field: 'hostAcceptQuote',
  variables: ({ pod_terms }) => (pod_terms ? { pod_id: podId, pod_terms } : { pod_id: podId }),
});

/**
 * Whether the host can accept the venue's counter with the pod terms as typed,
 * and their own payout if they do (`hostAcceptQuote`) — asked live, debounced,
 * before they confirm. A null source (a free pod, or a reject) and pod terms
 * that are not valid yet ask nothing. `blocked`: the server would refuse the
 * accept (e.g. the host would earn ₹0 or less at the minimum), so it is not offered.
 */
export function useHostAcceptCheck(podId: string, source: PodTermsSource | null, typed: Readonly<PodTermsValues>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makePodTermsSchema(t, source), [t, source]);
  const valid = source !== null && schema.safeParse(typed).success;
  const live = useLiveQuote<AcceptInput, HostAcceptQuoteResult>(acceptSource(podId), valid ? { pod_terms: podTermsInputOf(source, typed) } : null);
  return { result: live.answer, loading: live.loading, error: live.error, blocked: live.answer?.ok === false };
}
