import { gql, type TypedDocumentNode } from '@apollo/client';
import { BRAND_LIST_ROW, type BrandListRow } from '../brand-list-page/queries';

/** One own brand at any status, for the details page (Partner Brand). Native twin: MyBrandDetailsDocument. */
export interface BrandDetails extends Omit<BrandListRow, 'integrations'> {
  contact_email: string | null;
  reviewer_notes: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  live_since: string | null;
  integrations: {
    shiprocket: { connected: boolean } | null;
    razorpay: { connected: boolean; identifier: string | null } | null;
  } | null;
}

export const MY_BRAND_DETAILS: TypedDocumentNode<{ myEcommBrand: BrandDetails | null }, { id: string }> = gql`
  query MwebMyEcommBrand($id: ID!) {
    myEcommBrand(brand_doc_id: $id) {
      ...MwebBrandListRow
      contact_email
      reviewer_notes
      submitted_at
      approved_at
      live_since
      integrations {
        razorpay {
          identifier
        }
      }
    }
  }
  ${BRAND_LIST_ROW}
`;
