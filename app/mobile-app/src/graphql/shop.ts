import { gql } from '@/generated/graphql';

/** Every approved, pod-available product platform-wide — the Pod Shop browse
 * catalogue (sidebar). Category filter/search/sort run client-side; the
 * "Deliver to" pincode leaves out brands that do not deliver there. RN twin of
 * mWeb's SHOP_PRODUCTS. */
export const ShopProductsDocument = gql(`
  query MobileShopProducts($deliveryPincode: String) {
    availablePodProducts(delivery_pincode: $deliveryPincode) {
      id
      product_name
      brand_name
      image_url
      images
      unit_cost
      pod_available_count
      category_id
      super_category_id
      sub_category_id
      created_at
      review_summary {
        average_rating
        total
      }
    }
  }
`);

/** The global Pod Shop top slider (image/video) — admin-managed from the
 * products portal, shown above the Pod Shop grid. RN twin of mWeb's shop-page
 * slider read. */
export const PodShopSliderDocument = gql(`
  query MobilePodShopSlider {
    branding {
      pod_shop_slider {
        url
        type
        order
        heading
        subheading
        cta_label
        cta_url
      }
    }
  }
`);

/** Whether the shop takes orders or is view only ("Coming soon"). RN twin of
 * mWeb's POD_SHOP_ORDERING. */
export const PodShopOrderingDocument = gql(`
  query MobilePodShopOrdering {
    podShopOrdering {
      open
      closed_product_ids
    }
  }
`);
