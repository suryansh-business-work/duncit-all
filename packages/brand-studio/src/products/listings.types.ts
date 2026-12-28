import type { ComponentType } from 'react';
import type { ProductListingRow } from './queries';

/** What the last action on a listing said. */
export interface ListingNotice {
  tone: 'success' | 'error';
  text: string;
}

export interface ProductListingsProps {
  brandId: string;
  canManageProducts?: boolean;
  onEdit: (product: ProductListingRow) => void;
  onView?: (product: ProductListingRow) => void;
  onSettings?: (product: ProductListingRow) => void;
}

export type ProductListingsComponent = ComponentType<ProductListingsProps>;
