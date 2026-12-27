import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { sameSecret } from '@modules/commerce/store/store.shared';

/** Who is asking: a signed-in account, or a guest holding the key their checkout gave them. */
export interface OrderClaim {
  userId: string | null;
  accessKey?: string | null;
}

/** A pet-store order by its number, and whether the person asking has proved it is theirs. */
export async function claimedOrder(orderNo: string, { userId, accessKey }: OrderClaim) {
  const order = await ProductOrderModel.findOne({ channel: 'PET_STORE', order_no: orderNo }).select('+access_key').lean();
  if (!order) return null;
  const owned = order.buyer_id ? String(order.buyer_id) === userId : sameSecret(accessKey ?? '', order.access_key);
  return { id: order._id, owned };
}
