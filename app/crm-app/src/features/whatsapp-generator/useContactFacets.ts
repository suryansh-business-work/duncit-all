import { CrmAppWhatsappContactFacetsDocument } from '@/graphql/whatsappGenerator';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useRefreshAfterExtraction } from './useRefreshAfterExtraction';

/** What the extracted people hold, for the pickers: of one account, or of all of them (''). */
export function useContactFacets(account: string) {
  const { data, error, refetch } = useGqlQuery(CrmAppWhatsappContactFacetsDocument, {
    account: account || null,
  });
  useRefreshAfterExtraction(refetch);
  return { facets: data?.waContactFacets ?? null, failed: error !== null, refetch };
}

export type ContactFacetsState = ReturnType<typeof useContactFacets>;
