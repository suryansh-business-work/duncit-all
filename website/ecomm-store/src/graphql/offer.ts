import { gql, type TypedDocumentNode } from '@apollo/client';

import type { NoVars } from './types';

/** The first-order popup, while the operator has it on. */
export interface StoreOfferPopup {
  discount_pct: number;
  min_order_amount: number;
  new_customers_only: boolean;
  delay_seconds: number;
  body: string;
  gift_label: string;
  /** The words beside each permission box; both boxes start empty. */
  whatsapp_text: string;
  email_text: string;
}

export const OFFER_POPUP: TypedDocumentNode<{ storeOfferPopup: StoreOfferPopup | null }, NoVars> = gql`
  query EcommStoreOfferPopup {
    storeOfferPopup { discount_pct min_order_amount new_customers_only delay_seconds body gift_label whatsapp_text email_text }
  }
`;

export interface StoreClaimOfferInput {
  name: string;
  contact: string;
  whatsapp_ok: boolean;
  email_ok: boolean;
}

export interface StoreClaimedOffer {
  code: string;
  discount_pct: number;
  gift_label: string;
  gift_url: string;
}

export const CLAIM_OFFER: TypedDocumentNode<{ storeClaimOffer: StoreClaimedOffer }, { input: StoreClaimOfferInput }> = gql`
  mutation EcommStoreClaimOffer($input: StoreClaimOfferInput!) {
    storeClaimOffer(input: $input) { code discount_pct gift_label gift_url }
  }
`;
