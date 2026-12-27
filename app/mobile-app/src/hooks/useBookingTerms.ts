import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import type { BookingTerms } from '@duncit/utils';

import { BookingTermsDocument } from '@/graphql/booking-terms';
import { graphqlRequest } from '@/services/graphql.client';
import { useRefreshRegistration } from '@/components/PullToRefresh';

/** The terms of one pod, of a list of products, or of both. Undefined until they load. */
export function useBookingTerms(podId?: string, productIds?: string[]): BookingTerms | undefined {
  const [terms, setTerms] = useState<BookingTerms>();
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);
  // The ids, not the array: a caller builds a new array on every render.
  const products = productIds?.join(',');

  useEffect(() => {
    let alive = true;
    graphqlRequest<{ bookingTerms: BookingTerms }, { podId?: string; productIds?: string[] }>(
      BookingTermsDocument,
      { podId, productIds: products?.split(',') },
    )
      .then((data) => alive && setTerms(data.bookingTerms))
      .catch((error: unknown) => logs.mobileApp.warn('booking-terms', 'load', { error }));
    return () => {
      alive = false;
    };
  }, [podId, products, attempt]);

  useRefreshRegistration(refetch);
  return terms;
}
