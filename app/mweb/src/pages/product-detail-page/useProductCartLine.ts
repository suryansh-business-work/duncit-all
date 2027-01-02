import { cartLineKey, useCart } from '../../components/cart/CartContext';
import { variantName } from '../ProductDetailPage/VariantPills';

/** The cart line for the shown variant of a product in the pod that sells it:
 * its key, the quantity already in the cart, and the way to set it. */
export function useProductCartLine(productId: string, pod: any, variant: any) {
  const { lines, setLine } = useCart();
  const variantId: string = variant?.id ?? '';
  const lineKey = cartLineKey({ product_id: productId, variant_id: variantId });
  const lineQuantity = pod
    ? (lines.find((l) => l.pod_id === pod.pod_id && cartLineKey(l) === lineKey)?.quantity ?? 0)
    : 0;

  const updateQuantity = (quantity: number) => {
    if (!pod) return;
    setLine(
      {
        pod_id: pod.pod_id,
        pod_title: pod.pod_title,
        club_slug: pod.club_slug,
        product_id: productId,
        variant_id: variantId,
        variant_label: variant ? variantName(variant) : '',
        product_name: pod.product_name,
        image_url: variant?.images?.[0] || pod.image_url,
        unit_cost: variant?.unit_cost ?? pod.unit_cost,
        max_quantity: pod.available_count,
        free_delivery_above: pod.free_delivery_above ?? null,
      },
      quantity,
    );
  };

  return { lineKey, lineQuantity, updateQuantity };
}
