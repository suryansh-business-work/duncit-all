/**
 * "Report a problem with this item" — a pod-shop buyer's ticket about one line
 * of their own order. The rules mWeb, the native app and the Support console
 * share; framework-free, so the copy comes back as literal bundle keys.
 * The server holds the same limits (support/ticket/ticket.orderItem.ts).
 */

export const ORDER_ITEM_ISSUE_TYPES = ['DAMAGED', 'DEFECTIVE', 'WRONG_ITEM', 'MISSING_PARTS', 'OTHER'] as const;
export type OrderItemIssueType = (typeof ORDER_ITEM_ISSUE_TYPES)[number];

export const ORDER_ITEM_ISSUE_KEYS: Readonly<Record<OrderItemIssueType, string>> = {
  DAMAGED: 'mweb.itemIssue.typeDamaged',
  DEFECTIVE: 'mweb.itemIssue.typeDefective',
  WRONG_ITEM: 'mweb.itemIssue.typeWrongItem',
  MISSING_PARTS: 'mweb.itemIssue.typeMissingParts',
  OTHER: 'mweb.itemIssue.typeOther',
};

export const ORDER_ITEM_ISSUE_DESCRIPTION_MIN = 10;
export const ORDER_ITEM_ISSUE_DESCRIPTION_MAX = 2000;
export const ORDER_ITEM_ISSUE_PHOTOS_MAX = 5;

/** The order line a problem is about. */
export interface ReportableLine {
  product_id: string;
  /** Left off by an order line with no variant. */
  variant_id?: string;
  name: string;
  variant_label?: string;
}

/** One of the buyer's tickets on an order, as the order screen reads it. */
export interface OrderItemTicketRef {
  id: string;
  ticket_no: string;
  status: string;
  order_item?: { product_id: string; variant_id: string } | null;
}

export interface OrderItemIssueFormValues {
  issue_type: string;
  description: string;
  photos: string[];
}

export const orderItemIssueDefaults: OrderItemIssueFormValues = { issue_type: '', description: '', photos: [] };

/** A cancelled order never reached the buyer, so nothing on it can be faulty. */
export function canReportItemIssue(order: Readonly<{ fulfilment_status: string; cancelled_at?: string | null }>): boolean {
  return !order.cancelled_at && order.fulfilment_status !== 'CANCELLED';
}

/** The ticket still being worked for this line; a resolved one lets the buyer report again. */
export function openItemTicket<T extends OrderItemTicketRef>(
  tickets: readonly T[],
  line: Readonly<Pick<ReportableLine, 'product_id' | 'variant_id'>>,
): T | null {
  return (
    tickets.find(
      (ticket) =>
        (ticket.status === 'OPEN' || ticket.status === 'PENDING') &&
        ticket.order_item?.product_id === line.product_id &&
        ticket.order_item.variant_id === (line.variant_id || ''),
    ) ?? null
  );
}

/** The server's `CreateOrderItemTicketInput`. */
export function toOrderItemTicketInput(orderId: string, line: ReportableLine, values: OrderItemIssueFormValues) {
  return {
    order_id: orderId,
    product_id: line.product_id,
    variant_id: line.variant_id || '',
    issue_type: values.issue_type as OrderItemIssueType,
    description: values.description.trim(),
    photos: values.photos,
  };
}

export type OrderItemTicketInput = ReturnType<typeof toOrderItemTicketInput>;
