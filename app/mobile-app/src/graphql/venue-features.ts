import { gql } from '@/generated/graphql';

/** The Venue Studio options the signed-in owner switched off. mWeb twin: MyHiddenVenueOptions. */
export const MyHiddenVenueOptionsDocument = gql(`
  query MobileMyHiddenVenueOptions {
    myHiddenVenueOptions
  }
`);

export const SetMyVenueOptionDocument = gql(`
  mutation MobileSetMyVenueOption($option_key: String!, $shown: Boolean!) {
    setMyVenueOption(option_key: $option_key, shown: $shown)
  }
`);
