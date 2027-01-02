import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { BOOKING_TERMS_SDL, type BookingTerms } from '@duncit/utils';

const BOOKING_TERMS = gql(BOOKING_TERMS_SDL);

/** The terms of one booking or cart. Apollo answers every reader from one query. */
export function useBookingTerms(podId?: string, productIds?: string[]): BookingTerms | undefined {
  const { data } = useQuery<{ bookingTerms: BookingTerms }>(BOOKING_TERMS, { variables: { podId, productIds } });
  return data?.bookingTerms;
}
