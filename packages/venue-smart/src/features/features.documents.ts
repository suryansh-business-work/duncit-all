import { gql, type TypedDocumentNode } from '@apollo/client';
import type { MutationSetMyVenueOptionArgs } from '@duncit/gql-types';

export interface HiddenVenueOptions {
  myHiddenVenueOptions: string[];
}

/** The Venue Studio options the signed-in owner switched off. */
export const MY_HIDDEN_VENUE_OPTIONS: TypedDocumentNode<HiddenVenueOptions, Record<string, never>> = gql`
  query MyHiddenVenueOptions {
    myHiddenVenueOptions
  }
`;

export const SET_MY_VENUE_OPTION: TypedDocumentNode<{ setMyVenueOption: string[] }, MutationSetMyVenueOptionArgs> = gql`
  mutation SetMyVenueOption($option_key: String!, $shown: Boolean!) {
    setMyVenueOption(option_key: $option_key, shown: $shown)
  }
`;
