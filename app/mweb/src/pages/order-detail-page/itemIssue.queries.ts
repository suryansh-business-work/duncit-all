import { gql, type TypedDocumentNode } from '@apollo/client';
import type { OrderItemTicketInput, OrderItemTicketRef } from '@duncit/utils';

/** The buyer's tickets about items of one order. Native twin: graphql/item-issue. */
export const MY_ORDER_ITEM_TICKETS: TypedDocumentNode<
  { myOrderItemTickets: OrderItemTicketRef[] },
  { order_id: string }
> = gql`
  query MyOrderItemTickets($order_id: ID!) {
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
`;

export const CREATE_ORDER_ITEM_TICKET: TypedDocumentNode<
  { createOrderItemTicket: { id: string } },
  { input: OrderItemTicketInput }
> = gql`
  mutation CreateOrderItemTicket($input: CreateOrderItemTicketInput!) {
    createOrderItemTicket(input: $input) {
      id
    }
  }
`;
