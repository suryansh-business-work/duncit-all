import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreOfferContact as Contact, StoreOfferPopupSettings } from '@duncit/gql-types';

export type OfferPopup = Omit<StoreOfferPopupSettings, '__typename'>;
/** Someone who asked for the popup's code, and which offers they agreed to. */
export type OfferContact = Omit<Contact, '__typename'>;

const POPUP_FIELDS = 'enabled coupon_code delay_seconds body gift_label gift_url whatsapp_text email_text';

export const OFFER_POPUP: TypedDocumentNode<{ storeAdminOfferPopup: OfferPopup }> = gql`
  query StoreAdminOfferPopup {
    storeAdminOfferPopup { ${POPUP_FIELDS} }
  }
`;

export const SAVE_OFFER_POPUP: TypedDocumentNode<{ storeSaveOfferPopup: OfferPopup }, { input: Record<string, unknown> }> = gql`
  mutation StoreSaveOfferPopup($input: StoreOfferPopupInput!) {
    storeSaveOfferPopup(input: $input) { ${POPUP_FIELDS} }
  }
`;

export const OFFER_CONTACTS_TABLE = gql`
  query StoreOfferContactsTable($query: TableQueryInput, $agreed: StoreOfferChannel) {
    storeOfferContactsTable(query: $query, agreed: $agreed) {
      total
      rows { id name email phone whatsapp_agreed_at whatsapp_text email_agreed_at email_text coupon_code created_at }
    }
  }
`;

export const DELETE_OFFER_CONTACT = gql`
  mutation StoreDeleteOfferContact($id: ID!) {
    storeDeleteOfferContact(id: $id)
  }
`;
