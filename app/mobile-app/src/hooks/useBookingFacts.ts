import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { PodBookingPaymentDocument, PodBookingTicketDocument } from '@/graphql/pod-history';
import { graphqlRequest } from '@/services/graphql.client';

export type BookingTicket = NonNullable<
  ResultOf<typeof PodBookingTicketDocument>['myEventTicketForPod']
>;
export type BookingPayment = NonNullable<ResultOf<typeof PodBookingPaymentDocument>['myPayment']>;

/** The door ticket and the recorded payment of a booking — mWeb's
 * useBookingFacts. Either may be missing (a free pod has no payment), and a
 * read that fails leaves it missing: the booking then simply draws less. */
export function useBookingFacts(podId?: string | null, paymentId?: string | null) {
  const [ticket, setTicket] = useState<BookingTicket | null>(null);
  const [payment, setPayment] = useState<BookingPayment | null>(null);

  useEffect(() => {
    let active = true;
    setTicket(null);
    if (podId) {
      graphqlRequest(PodBookingTicketDocument, { podId }, { auth: true })
        .then((data) => {
          if (active) setTicket(data.myEventTicketForPod ?? null);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [podId]);

  useEffect(() => {
    let active = true;
    setPayment(null);
    if (paymentId) {
      graphqlRequest(PodBookingPaymentDocument, { id: paymentId }, { auth: true })
        .then((data) => {
          if (active) setPayment(data.myPayment ?? null);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [paymentId]);

  return { ticket, payment };
}
