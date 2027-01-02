import { useQuery } from '@apollo/client/react';
import {
  POD_HISTORY_BOOKING_TICKET,
  POD_HISTORY_PAYMENT,
  type BookingPayment,
  type BookingTicket,
  type PodHistoryItem,
} from '../queries';

/** The door ticket and the recorded payment of a booking. Either may be missing
 * — a free pod has no payment — and the page then simply draws less. */
export function useBookingFacts(item: PodHistoryItem) {
  const podId = item.pod?.id ?? '';
  const ticket = useQuery<{ myEventTicketForPod: BookingTicket | null }>(POD_HISTORY_BOOKING_TICKET, {
    variables: { podId },
    skip: !podId,
  });
  const payment = useQuery<{ myPayment: BookingPayment | null }>(POD_HISTORY_PAYMENT, {
    variables: { id: item.payment_id ?? '' },
    skip: !item.payment_id,
  });
  return {
    ticket: ticket.data?.myEventTicketForPod ?? null,
    payment: payment.data?.myPayment ?? null,
  };
}
