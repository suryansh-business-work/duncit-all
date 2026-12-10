import { useEffect, useRef, useState } from 'react';

import type { CounterQuoteResult } from '@/components/venue-offer/offer-format';
import type { VenueOfferPodTermsInput, VenueOfferTermsInput } from '@/generated/graphql/graphql';
import { EditCounterQuoteDocument, HostCounterQuoteDocument } from '@/graphql/venue-offer';
import { VenueCounterQuoteDocument } from '@/graphql/venue-slot-requests';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

/**
 * Who prices a counter: the venue for its booking (`venueCounterQuote`), the
 * host for their pod (`hostCounterQuote`), or either side editing its own
 * latest counter on the pod (`editCounterQuote`).
 */
export type CounterQuoteTarget =
  | { side: 'VENUE'; slotId: string }
  | { side: 'HOST'; podId: string }
  | { side: 'EDIT'; podId: string };

/** Long enough that typing an amount does not fire a quote per keystroke. */
const QUOTE_DEBOUNCE_MS = 600;

interface QuoteState {
  result: CounterQuoteResult | null;
  error: string | null;
  isLoading: boolean;
}

const IDLE: QuoteState = { result: null, error: null, isLoading: false };

/** What a counter is priced with: its terms and, for the host, any pod terms changed beside it. */
interface CounterQuoteInput {
  terms: VenueOfferTermsInput;
  podTerms: VenueOfferPodTermsInput | null;
}

async function askQuote(
  target: CounterQuoteTarget,
  { terms, podTerms }: CounterQuoteInput,
): Promise<CounterQuoteResult> {
  if (target.side === 'VENUE') {
    const data = await graphqlRequest(
      VenueCounterQuoteDocument,
      { slot_id: target.slotId, terms },
      { auth: true },
    );
    return data.venueCounterQuote;
  }
  if (target.side === 'EDIT') {
    const data = await graphqlRequest(
      EditCounterQuoteDocument,
      { pod_id: target.podId, terms },
      { auth: true },
    );
    return data.editCounterQuote;
  }
  const data = await graphqlRequest(
    HostCounterQuoteDocument,
    { pod_id: target.podId, terms, ...(podTerms ? { pod_terms: podTerms } : {}) },
    { auth: true },
  );
  return data.hostCounterQuote;
}

/**
 * The server's price for a counter as it is typed, for the booking's own
 * window, at the most and the fewest guests — the only place a price is
 * computed. Debounced, and a late answer for older terms is dropped. `terms`
 * null = nothing to price yet (the form is not valid). `podTerms` — the
 * host's changed ticket price or minimum paid guests — reprices the host's own
 * payout; only a host's counter (`side: HOST`) sends them. mWeb twin: useCounterQuote.
 */
export function useCounterQuote(
  target: CounterQuoteTarget,
  terms: VenueOfferTermsInput | null,
  failedText: string,
  podTerms: VenueOfferPodTermsInput | null = null,
): QuoteState {
  const asked: CounterQuoteInput | null = terms ? { terms, podTerms } : null;
  const settled = useDebouncedValue(JSON.stringify(asked), QUOTE_DEBOUNCE_MS);
  const [state, setState] = useState<QuoteState>(IDLE);
  // The latest target, read when the terms settle: `targetKey` already says when it changed.
  const targetRef = useRef(target);
  targetRef.current = target;
  const targetKey =
    target.side === 'VENUE' ? `VENUE:${target.slotId}` : `${target.side}:${target.podId}`;

  useEffect(() => {
    const input: CounterQuoteInput | null = JSON.parse(settled);
    if (!input) {
      setState(IDLE);
      return undefined;
    }
    let active = true;
    setState((prev) => ({ ...prev, isLoading: true }));
    askQuote(targetRef.current, input)
      .then((result) => {
        if (active) setState({ result, error: null, isLoading: false });
      })
      .catch((e: unknown) => {
        if (active)
          setState({ result: null, error: toErrorMessage(e, failedText), isLoading: false });
      });
    return () => {
      active = false;
    };
  }, [settled, targetKey, failedText]);

  return state;
}
