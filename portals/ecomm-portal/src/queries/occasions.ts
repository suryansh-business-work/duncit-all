import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreOccasion as Occasion } from '@duncit/gql-types';

/** A festive window of the pet store, keyed by its slug. */
export type StoreOccasion = Omit<Occasion, '__typename'>;

export const STORE_OCCASIONS: TypedDocumentNode<{ storeOccasions: StoreOccasion[] }> = gql`
  query StorePortalOccasions {
    storeOccasions {
      slug label theme effects_enabled greeting starts_at ends_at logo_url favicon_url
      background_url background_color announcement_text is_active sort_order
    }
  }
`;

export const SAVE_OCCASIONS = gql`
  mutation StorePortalSaveOccasions($input: [StoreOccasionInput!]!) {
    storeSaveOccasions(input: $input) { slug }
  }
`;
