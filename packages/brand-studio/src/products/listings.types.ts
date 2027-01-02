import type { ComponentType, ReactNode } from 'react';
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

/** An app's own frame around the listings page, in place of the hero header. */
export interface ProductListFrameProps {
  canManageProducts: boolean;
  /** Opens the editor for a new listing. */
  onAdd: () => void;
  children: ReactNode;
}

/** An app's own frame around one listing's settings. */
export interface ProductSettingsFrameProps {
  title: string;
  /** The settings form's id, for a Save button drawn outside it; absent when there is nothing to save. */
  formId?: string;
  saving: boolean;
  children: ReactNode;
}

/** An app's own header around one listing's details. */
export interface ProductDetailFrameProps {
  /** Opens the editor; absent when there is nothing the partner may edit. */
  onEdit?: () => void;
  children: ReactNode;
}
