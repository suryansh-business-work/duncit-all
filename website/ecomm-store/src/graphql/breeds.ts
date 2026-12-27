import { gql, type TypedDocumentNode } from '@apollo/client';

import type { NoVars } from './types';

export type StoreBreedPet = 'DOG' | 'CAT';

/** A breed, and how many shoppers say they have one. */
export interface StoreBreed {
  id: string;
  name: string;
  pet: StoreBreedPet;
  image_url: string;
  votes: number;
}

export const BREED_FIELDS = 'id name pet image_url votes';

export const STORE_BREEDS: TypedDocumentNode<{ storeBreeds: StoreBreed[] }, NoVars> = gql`
  query EcommStoreBreeds {
    storeBreeds { ${BREED_FIELDS} }
  }
`;

export const MY_BREEDS: TypedDocumentNode<{ storeMyBreeds: string[] }, { cart_token: string }> = gql`
  query EcommStoreMyBreeds($cart_token: String) {
    storeMyBreeds(cart_token: $cart_token)
  }
`;

export const VOTE_BREED: TypedDocumentNode<{ storeVoteBreed: StoreBreed }, { cart_token: string; breed_id: string; voted: boolean }> = gql`
  mutation EcommStoreVoteBreed($cart_token: String, $breed_id: ID!, $voted: Boolean!) {
    storeVoteBreed(cart_token: $cart_token, breed_id: $breed_id, voted: $voted) { ${BREED_FIELDS} }
  }
`;
