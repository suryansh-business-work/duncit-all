import { gql } from '@/generated/graphql';

/** The buyer's tickets about items of one order — RN twin of mWeb's
 * order-detail-page/itemIssue.queries. */
export const MyOrderItemTicketsDocument = gql(`
  query MobileMyOrderItemTickets($order_id: ID!) {
    myOrderItemTickets(order_id: $order_id) {
      id
      ticket_no
      status
      order_item {
        product_id
        variant_id
      }
    }
  }
`);

export const CreateOrderItemTicketDocument = gql(`
  mutation MobileCreateOrderItemTicket($input: CreateOrderItemTicketInput!) {
    createOrderItemTicket(input: $input) {
      id
    }
  }
`);
