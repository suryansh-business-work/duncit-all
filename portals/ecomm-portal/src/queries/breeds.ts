import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreBreed as Breed } from '@duncit/gql-types';

/** A breed on the store's breed page. Its votes come only from shoppers. */
export type StoreBreed = Omit<Breed, '__typename'>;

const BREED_FIELDS = 'id name slug pet image_url votes is_active sort_order';

export const STORE_BREEDS: TypedDocumentNode<{ storeAdminBreeds: StoreBreed[] }> = gql`
  query StoreAdminBreeds {
    storeAdminBreeds { ${BREED_FIELDS} }
  }
`;

export const SAVE_BREED = gql`
  mutation StoreSaveBreed($id: ID, $input: StoreBreedInput!) {
    storeSaveBreed(id: $id, input: $input) { ${BREED_FIELDS} }
  }
`;

export const DELETE_BREED = gql`
  mutation StoreDeleteBreed($id: ID!) {
    storeDeleteBreed(id: $id)
  }
`;

export const REORDER_BREEDS = gql`
  mutation StoreReorderBreeds($ids: [ID!]!) {
    storeReorderBreeds(ids: $ids)
  }
`;
