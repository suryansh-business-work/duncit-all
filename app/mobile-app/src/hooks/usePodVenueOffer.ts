import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';
import type { VenueOfferTerms } from '@duncit/forms/schemas';

import { offerTermsInput } from '@/components/venue-offer/offer-terms-input';
import type { VenueOfferPodTermsInput } from '@/generated/graphql/graphql';
import {
  AcceptVenueCounterOfferDocument,
  CounterVenueOfferAsHostDocument,
  PodVenueOfferDocument,
  RejectVenueCounterOfferDocument,
} from '@/graphql/venue-offer';
import { useOfferAnswer, type OfferAnswerState } from '@/hooks/useOfferAnswer';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The live offer with the pod's own ticket price and minimum paid guests and, once agreed, the agreement. */
export type PodVenueOffer = NonNullable<ResultOf<typeof PodVenueOfferDocument>['podVenueOffer']>;

/** The pod terms an answer carries: only what the host changed (null/absent = the pod's own). */
type PodTerms = VenueOfferPodTermsInput | null | undefined;
const podTermsVar = (podTerms: PodTerms) => (podTerms ? { pod_terms: podTerms } : {});

/**
 * The host's three answers to the venue's counter, each sent for the round
 * they read; an accept or a counter may carry pod terms the host changed
 * beside it (ticket price, minimum paid guests).
 */
export interface HostOfferAnswers extends OfferAnswerState {
  accept: (round: number, podTerms?: PodTerms) => Promise<boolean>;
  reject: (reason: string, round: number) => Promise<boolean>;
  counter: (
    terms: VenueOfferTerms,
    note: string,
    round: number,
    podTerms?: PodTerms,
  ) => Promise<boolean>;
}

/**
 * A pod's live offer to its venue (`podVenueOffer`) — its host's pending screen
 * and both sides of the venue chat read it; null for a pod without one, and
 * once an offer is declined or ran out. `refresh` re-reads it; `host` holds the
 * host's answers to a venue counter — accept (the booking is confirmed), reject
 * (the hold is released) or counter back — each re-reading the offer, then
 * `onAnswered`. mWeb twin: @duncit/availability-calendar usePodVenueOffer +
 * HostOfferActions' mutations.
 */
export function usePodVenueOffer(podId: string, onAnswered?: () => unknown) {
  const { t } = useTranslation();
  const [offer, setOffer] = useState<PodVenueOffer | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    if (!podId) return;
    try {
      const res = await graphqlRequest(PodVenueOfferDocument, { pod_id: podId }, { auth: true });
      setOffer(res.podVenueOffer ?? null);
      setFailed(false);
    } catch (err: unknown) {
      // The card keeps what it showed; the next refresh tries again.
      setFailed(true);
      logs.mobileApp.warn('usePodVenueOffer', 'load', { error: err, pod_id: podId });
    }
  }, [podId]);

  useEffect(() => {
    fireAndForget(refresh());
  }, [refresh]);

  const reread = useCallback(async () => {
    await refresh();
    await onAnswered?.();
  }, [refresh, onAnswered]);
  const { run, ...state } = useOfferAnswer(reread, 'usePodVenueOffer');

  const host: HostOfferAnswers = {
    ...state,
    accept: (round, podTerms) =>
      run(
        () =>
          graphqlRequest(
            AcceptVenueCounterOfferDocument,
            { pod_id: podId, round, ...podTermsVar(podTerms) },
            { auth: true },
          ),
        t('availability.offers.hostAnswer.accepted'),
      ),
    reject: (reason, round) =>
      run(
        () =>
          graphqlRequest(
            RejectVenueCounterOfferDocument,
            { pod_id: podId, reason: reason || null, round },
            { auth: true },
          ),
        t('availability.offers.hostAnswer.rejected'),
      ),
    counter: (terms, note, round, podTerms) =>
      run(
        () =>
          graphqlRequest(
            CounterVenueOfferAsHostDocument,
            {
              pod_id: podId,
              terms: offerTermsInput(terms),
              note: note || null,
              round,
              ...podTermsVar(podTerms),
            },
            { auth: true },
          ),
        t('availability.offers.hostAnswer.countered'),
      ),
  };

  return { offer, failed, refresh, host };
}
