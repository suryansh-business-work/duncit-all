import { cartLineKey, useCart } from '../../components/cart/CartContext';
import { variantName, type VariantChoice } from '../ProductDetailPage/VariantPills';

/** The pod listing the product is sold through. */
export interface SellingPod {
  pod_id: string;
  pod_title: string;
  club_slug: string;
  product_name: string;
  image_url: string;
  unit_cost: number;
  available_count: number;
  free_delivery_above?: number | null;
}

/** The variant on screen, when the product has variants. */
export interface ShownVariant extends VariantChoice {
  images?: string[] | null;
  unit_cost?: number | null;
}

/** The cart line for the shown variant of a product in the pod that sells it:
 * its key, the quantity already in the cart, and the way to set it. */
export function useProductCartLine(productId: string, pod: SellingPod | null, variant: ShownVariant | null) {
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
