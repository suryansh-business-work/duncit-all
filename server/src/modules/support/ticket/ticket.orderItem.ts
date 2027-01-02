import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { ticketNo } from '@microservices/chat/support/unifiedTickets.service';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { TicketModel } from './ticket.model';
import type { ITicketOrderItem, OrderItemIssueType } from './ticket.orderItem.model';

/** The limits both apps' forms enforce too (@duncit/utils order-item-issue). */
const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 2000;
const PHOTOS_MAX = 5;

export interface OrderItemTicketInput {
  order_id: string;
  product_id: string;
  variant_id?: string | null;
  issue_type: OrderItemIssueType;
  description: string;
  photos: string[];
}

function fail(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

const isHttpsUrl = (value: string) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/** The buyer's words and photos, as the ticket stores them. */
export function checkedIssue(input: Pick<OrderItemTicketInput, 'description' | 'photos'>) {
  const description = input.description.trim();
  if (description.length < DESCRIPTION_MIN) {
    fail('BAD_USER_INPUT', `Describe the problem in at least ${DESCRIPTION_MIN} characters`);
  }
  if (description.length > DESCRIPTION_MAX) {
    fail('BAD_USER_INPUT', `Keep the description within ${DESCRIPTION_MAX} characters`);
  }
  const { photos } = input;
  if (photos.length === 0) fail('BAD_USER_INPUT', 'Add at least one photo of the item');
  if (photos.length > PHOTOS_MAX) fail('BAD_USER_INPUT', `Add at most ${PHOTOS_MAX} photos`);
  if (!photos.every(isHttpsUrl)) fail('BAD_USER_INPUT', 'Each photo must be an uploaded https link');
  return { description, photos };
}

/**
 * The line of the caller's own pod-shop order a ticket is about. Someone else's
 * order, a pet-store order (its team has its own desk) and a bad id are all
 * "not found", so ids cannot be probed.
 */
export async function ownOrderItem(
  userId: string,
  input: Pick<OrderItemTicketInput, 'order_id' | 'product_id' | 'variant_id' | 'issue_type'>
): Promise<ITicketOrderItem> {
  const order = Types.ObjectId.isValid(input.order_id)
    ? await ProductOrderModel.findOne({
        _id: new Types.ObjectId(input.order_id),
        buyer_id: new Types.ObjectId(userId),
        channel: { $ne: 'PET_STORE' },
      }).lean()
    : null;
  if (!order) fail('NOT_FOUND', 'Order not found');
  if (order.cancelled_at || order.fulfilment_status === 'CANCELLED') {
    fail('BAD_USER_INPUT', 'This order was cancelled, so a problem cannot be reported for it');
  }
  const variantId = input.variant_id ?? '';
  const line = order.line_items.find(
    (item) => String(item.product_id) === input.product_id && (item.variant_id ?? '') === variantId
  );
  if (!line) fail('NOT_FOUND', 'That item is not on this order');
  const brand = line.brand_id ? await EcommBrandModel.findById(line.brand_id).select('brand_name').lean() : null;
  return {
    order_id: order._id as Types.ObjectId,
    order_no: order.order_no,
    product_id: line.product_id,
    variant_id: variantId,
    name: line.name,
    variant_label: line.variant_label ?? '',
    image_url: line.image_url ?? '',
    qty: line.qty,
    unit_cost: line.unit_cost,
    currency_symbol: order.currency_symbol,
    brand_id: line.brand_id ?? null,
    brand_name: brand?.brand_name ?? '',
    issue_type: input.issue_type,
  };
}

/** One ticket per item at a time: the buyer replies on the open one instead. */
export async function assertNoOpenItemTicket(userId: string, item: ITicketOrderItem): Promise<void> {
  const open = await TicketModel.findOne({
    user_id: new Types.ObjectId(userId),
    'order_item.order_id': item.order_id,
    'order_item.product_id': item.product_id,
    'order_item.variant_id': item.variant_id,
    status: { $in: ['OPEN', 'PENDING'] },
  })
    .select('_id')
    .lean();
  if (open) {
    const no = ticketNo('ST', open._id as Types.ObjectId);
    fail('BAD_USER_INPUT', `You already have an open ticket (${no}) for this item. Reply on it instead.`);
  }
}

/** Where the order stands now, for the agent reading an item ticket. */
export async function ticketOrderSummary(orderId: string) {
  const order = await ProductOrderModel.findById(orderId).lean();
  if (!order) return null;
  return {
    fulfilment_status: order.fulfilment_status,
    fulfilment_method: order.fulfilment_method,
    currency_symbol: order.currency_symbol,
    total: order.total,
    payment_ref: order.payment_ref ?? '',
    courier_name: order.shiprocket?.courier_name ?? '',
    awb: order.shiprocket?.awb ?? '',
    placed_at: order.created_at.toISOString(),
    delivered_at: order.delivered_at?.toISOString() ?? null,
  };
}
