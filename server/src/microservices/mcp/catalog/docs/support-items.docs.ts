import { ORDER_ITEM_ISSUE_LIMITS } from '@modules/support/ticket/ticket.orderItem.model';
import type { FieldDocs } from '../field-docs';

/** Problem reports about a bought pod-shop item: the buyer's side and the Support console's E-commerce queue. */

const { descriptionMin, descriptionMax, photosMax } = ORDER_ITEM_ISSUE_LIMITS;

export const SUPPORT_ITEM_DOCS: FieldDocs = {
  'MUTATION:createOrderItemTicket': {
    summary:
      "Reports a broken, faulty or wrong item from one of the signed-in person's own pod-shop orders. Refused for a cancelled order, and while a ticket for that item is still open. Use only the person's own words and photos.",
    args: {
      input: 'The item and what is wrong with it.',
      'input.order_id': "One of the person's own pod-shop orders, an id from their product orders. Pet-store orders have their own desk.",
      'input.product_id': 'The product_id of the order line with the problem.',
      'input.variant_id': 'The variant_id of that line; leave it out for a product without variants.',
      'input.issue_type': 'What kind of problem it is.',
      'input.description': { text: `What is wrong, ${descriptionMin} to ${descriptionMax} characters.`, minLength: descriptionMin },
      'input.photos': `1 to ${photosMax} https links to photos of the item, already uploaded. Ask the person for them.`,
    },
  },
  'QUERY:myOrderItemTickets': {
    summary: "The signed-in buyer's own tickets about items of one order, newest first.",
    args: { order_id: "One of the person's own pod-shop orders." },
  },
  'QUERY:tickets': {
    args: { order_items_only: "true lists only tickets about a bought item: the Support console's E-commerce queue." },
  },
};
