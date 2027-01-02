import { Schema, type Types } from 'mongoose';

/** The limits both apps' forms enforce too (@duncit/utils order-item-issue). */
export const ORDER_ITEM_ISSUE_LIMITS = { descriptionMin: 10, descriptionMax: 2000, photosMax: 5 } as const;

/** What can be wrong with an item bought from the pod shop. */
export const ORDER_ITEM_ISSUE_TYPES = ['DAMAGED', 'DEFECTIVE', 'WRONG_ITEM', 'MISSING_PARTS', 'OTHER'] as const;
export type OrderItemIssueType = (typeof ORDER_ITEM_ISSUE_TYPES)[number];

/**
 * The order line an item ticket is about, copied when the ticket is raised: the
 * agent must still read what was bought after the product is renamed or removed.
 * Where the order stands now is read live (see ticket.orderItem.ts).
 */
export interface ITicketOrderItem {
  order_id: Types.ObjectId;
  order_no: string;
  product_id: Types.ObjectId;
  variant_id: string;
  name: string;
  variant_label: string;
  image_url: string;
  qty: number;
  unit_cost: number;
  currency_symbol: string;
  brand_id: Types.ObjectId | null;
  brand_name: string;
  issue_type: OrderItemIssueType;
}

export const ticketOrderItemSchema = new Schema<ITicketOrderItem>(
  {
    order_id: { type: Schema.Types.ObjectId, ref: 'ProductOrder', required: true },
    order_no: { type: String, required: true },
    product_id: { type: Schema.Types.ObjectId, ref: 'InventoryProduct', required: true },
    variant_id: { type: String, default: '' },
    name: { type: String, required: true },
    variant_label: { type: String, default: '' },
    image_url: { type: String, default: '' },
    qty: { type: Number, required: true, min: 1 },
    unit_cost: { type: Number, required: true, min: 0 },
    currency_symbol: { type: String, default: '₹' },
    brand_id: { type: Schema.Types.ObjectId, ref: 'EcommBrand', default: null },
    brand_name: { type: String, default: '' },
    issue_type: { type: String, enum: ORDER_ITEM_ISSUE_TYPES, required: true },
  },
  { _id: false }
);
