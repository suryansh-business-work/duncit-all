import { useMemo } from 'react';

import { CrmAppFunnelSourcesDocument, CrmAppLeadFunnelDocument } from '@/graphql/leadFunnel';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { toFunnelInput, type FunnelChoice, type FunnelFilters } from './funnelFilters';

const NO_VARS = {};

/** The funnel for a lead type (or all) and its filters, read again whenever either changes. */
export function useLeadFunnel(choice: FunnelChoice, filters: FunnelFilters, fallbackError: string) {
  const input = useMemo(() => toFunnelInput(choice, filters), [choice, filters]);
  const variables = useMemo(() => ({ input }), [input]);
  const query = useGqlQuery(CrmAppLeadFunnelDocument, variables, { fallbackError });
  return { input, ...query, funnel: query.data?.crmLeadFunnel ?? null };
}

/**
 * The lead sources the filter offers (crmLeadConfig.lead_sources). The filter
 * is optional: a failed read leaves the list empty, it never blocks the funnel.
 */
export function useFunnelSources(): readonly string[] {
  const { data } = useGqlQuery(CrmAppFunnelSourcesDocument, NO_VARS);
  return data?.crmLeadConfig.lead_sources ?? [];
}
