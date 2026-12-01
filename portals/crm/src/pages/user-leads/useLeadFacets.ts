import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { RhfSelectOption } from '@duncit/forms';
import { WA_LEAD_LISTS, type WaLeadListRow } from '../../components/wa-shared/waOps.gql';
import type { WaLeadSuggestions } from '../../forms/wa-lead-edit';
import { WA_LEAD_FACETS, type FacetValue, type LeadFacets } from './waLeads.gql';

const labels = (values: readonly FacetValue[] | undefined): string[] => (values ?? []).map((item) => item.value);

/** What the leads hold now, for filter pickers and for the words the forms offer while typing. */
export function useLeadFacets() {
  const { data, refetch } = useQuery<{ waLeadFacets: LeadFacets }>(WA_LEAD_FACETS, { fetchPolicy: 'cache-and-network' });
  const facets = data?.waLeadFacets ?? null;
  const suggestions = useMemo<WaLeadSuggestions>(
    () => ({
      cities: labels(facets?.cities),
      areas: labels(facets?.areas),
      states: labels(facets?.states),
      userTypes: labels(facets?.user_types),
      languages: labels(facets?.languages),
      tags: labels(facets?.tags),
    }),
    [facets],
  );
  return { facets, suggestions, refetch };
}

/** Every lead list, and the manual ones as picker options (the only kind leads are put in by hand). */
export function useLeadLists() {
  const { data, loading, error, refetch } = useQuery<{ waLeadLists: WaLeadListRow[] }>(WA_LEAD_LISTS, { fetchPolicy: 'cache-and-network' });
  const lists = useMemo(() => data?.waLeadLists ?? [], [data]);
  const manualOptions = useMemo<RhfSelectOption[]>(
    () => lists.filter((list) => list.kind === 'MANUAL').map((list) => ({ value: list.id, label: list.name })),
    [lists],
  );
  return { lists, manualOptions, loading, error, refetch };
}
