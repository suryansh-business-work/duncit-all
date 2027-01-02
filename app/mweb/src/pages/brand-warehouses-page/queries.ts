import { gql, type TypedDocumentNode } from '@apollo/client';

/**
 * Brand Studio → ShipRocket Warehouses: the partner's brands. The addresses, the
 * check against ShipRocket and every change to them are @duncit/brand-studio's,
 * the same operations the Partner app sends. Native twin: graphql/brand-warehouses.
 */

export interface BrandOption {
  id: string;
  brand_name: string;
}

export type { BrandWarehouse, WarehouseSyncResult as BrandPickupSync } from '@duncit/brand-studio';

/** Just the names — what the brand picker needs. */
export const MY_BRAND_OPTIONS: TypedDocumentNode<{ myEcommBrands: BrandOption[] }> = gql`
  query MwebBrandOptions {
    myEcommBrands {
      id
      brand_name
    }
  }
`;
