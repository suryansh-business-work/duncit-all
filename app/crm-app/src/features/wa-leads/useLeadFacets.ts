import { useMemo } from 'react';

import { CrmAppUserLeadFacetsDocument } from '@/graphql/userLeads';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import type { FacetValue, LeadFacets, LeadSuggestions } from './types';

const NO_VARS = {};
const values = (facet: readonly FacetValue[] | undefined): string[] =>
  (facet ?? []).map((item) => item.value);

/** What the leads hold now, for filter pickers and for the words the forms offer while typing. */
export function useLeadFacets() {
  const { data, refetch } = useGqlQuery(CrmAppUserLeadFacetsDocument, NO_VARS);
  const facets: LeadFacets | null = data?.waLeadFacets ?? null;
  const suggestions = useMemo<LeadSuggestions>(
    () => ({
      cities: values(facets?.cities),
      areas: values(facets?.areas),
      states: values(facets?.states),
      userTypes: values(facets?.user_types),
      languages: values(facets?.languages),
      tags: values(facets?.tags),
    }),
    [facets],
  );
  return { facets, suggestions, refetch };
}
