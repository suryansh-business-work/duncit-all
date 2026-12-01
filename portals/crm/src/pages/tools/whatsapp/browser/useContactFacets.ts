import { useQuery } from '@apollo/client/react';
import type { QueryWaContactFacetsArgs } from '@duncit/gql-types';
import { WA_CONTACT_FACETS, type ContactFacets } from './browser.gql';

/** What the extracted people hold, for the pickers: of one account, or of all of them (''). */
export function useContactFacets(account: string) {
  const { data, error, refetch } = useQuery<{ waContactFacets: ContactFacets }, QueryWaContactFacetsArgs>(WA_CONTACT_FACETS, {
    variables: { account: account || null },
    fetchPolicy: 'cache-and-network',
  });
  return { facets: data?.waContactFacets, error, refetch };
}

export type ContactFacetsState = ReturnType<typeof useContactFacets>;
