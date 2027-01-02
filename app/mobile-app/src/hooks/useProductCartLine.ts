import { variantLabel, type Variant } from '@/components/details/ProductDetailSheet/types';
import type { PodOption } from '@/hooks/useProductPod';
import { cartLineKey, useCartStore } from '@/stores/cart.store';

/** The cart line for the shown variant of a product in the pod that sells it:
 * its key, the quantity already in the cart, and the way to set it. `max` is
 * the most that line may hold. RN twin of mWeb's useProductCartLine. */
export function useProductCartLine(
  productId: string,
  pod: PodOption | null,
  variant: Variant | null,
  max: number,
) {
  const lines = useCartStore((s) => s.lines);
  const setLine = useCartStore((s) => s.setLine);
  const variantId = variant?.id ?? '';
  const lineKey = cartLineKey({ product_id: productId, variant_id: variantId });
  const lineQuantity =
    lines.find((line) => line.pod_id === pod?.pod_id && cartLineKey(line) === lineKey)?.quantity ??
    0;

  const updateQuantity = (quantity: number) => {
    if (!pod) return;
    setLine(
      {
        pod_id: pod.pod_id,
        pod_title: pod.pod_title,
        club_slug: pod.club_slug,
        product_id: productId,
        variant_id: variantId,
        variant_label: variant ? variantLabel(variant) : '',
        product_name: pod.product_name,
        image_url: variant?.images?.[0] || pod.image_url,
        unit_cost: variant?.unit_cost ?? pod.unit_cost,
        max_quantity: max,
        free_delivery_above: pod.free_delivery_above ?? null,
      },
      quantity,
    );
  };

  return { lineKey, lineQuantity, updateQuantity };
}
