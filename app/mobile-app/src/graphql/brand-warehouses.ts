import { gql } from '@/generated/graphql';

/**
 * Brand Studio → ShipRocket Warehouses: the partner's brands, one brand's
 * pickup addresses, and the check against ShipRocket. RN twin of mWeb's
 * pages/brand-warehouses-page/queries.
 */

/** Just the names — what the brand picker needs. */
export const MyBrandOptionsDocument = gql(`
  query MobileBrandOptions {
    myEcommBrands {
      id
      brand_name
    }
  }
`);

export const BrandWarehouseFieldsFragment = gql(`
  fragment MobileBrandWarehouse on BrandPickupLocation {
    id
    nickname
    contact_name
    phone
    email
    address_line1
    address_line2
    city
    state
    pincode
    country
    is_default
    is_active
    review_status
    shiprocket_registered
    shiprocket_error
  }
`);

export const MyBrandWarehousesDocument = gql(`
  query MobileBrandWarehouses($brandId: ID!) {
    myBrandPickupLocations(brand_doc_id: $brandId) {
      ...MobileBrandWarehouse
    }
  }
`);

export const SyncMyBrandWarehousesDocument = gql(`
  mutation MobileSyncBrandWarehouses($brandId: ID!) {
    syncMyBrandPickupLocations(brand_doc_id: $brandId) {
      shiprocket_error
      adopted
      synced_at
      warehouses {
        ...MobileBrandWarehouse
      }
    }
  }
`);

/** Add or edit one pickup address. A save sends it back to the Duncit review. */
export const SaveMyBrandWarehouseDocument = gql(`
  mutation MobileSaveBrandWarehouse($brand_doc_id: ID!, $id: ID, $input: BrandPickupLocationInput!) {
    saveMyBrandPickupLocation(brand_doc_id: $brand_doc_id, id: $id, input: $input) {
      ...MobileBrandWarehouse
    }
  }
`);

export const DeleteMyBrandWarehouseDocument = gql(`
  mutation MobileDeleteBrandWarehouse($brandId: ID!, $id: ID!) {
    deleteMyBrandPickupLocation(brand_doc_id: $brandId, id: $id)
  }
`);

export const SetDefaultMyBrandWarehouseDocument = gql(`
  mutation MobileSetDefaultBrandWarehouse($brandId: ID!, $id: ID!) {
    setDefaultMyBrandPickupLocation(brand_doc_id: $brandId, id: $id) {
      ...MobileBrandWarehouse
    }
  }
`);

export const SetMyBrandWarehouseActiveDocument = gql(`
  mutation MobileSetBrandWarehouseActive($brandId: ID!, $id: ID!, $active: Boolean!) {
    setMyBrandPickupLocationActive(brand_doc_id: $brandId, id: $id, active: $active) {
      ...MobileBrandWarehouse
    }
  }
`);

/** The products shipping from one pickup address — what must move before it can be disabled or deleted. */
export const MyBrandWarehouseUsageDocument = gql(`
  query MobileBrandWarehouseUsage($brandId: ID!, $id: ID!) {
    myBrandPickupLocationUsage(brand_doc_id: $brandId, id: $id) {
      count
      products {
        id
        name
        status
      }
    }
  }
`);
