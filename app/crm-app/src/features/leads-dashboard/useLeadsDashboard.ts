import { useMemo } from 'react';
import { CRM_LEADS_DASHBOARD_ID, crmLeadsDashDefaults } from '@duncit/utils';

import { useDashboardOrder } from '@/features/dashboard/useDashboardOrder';
import {
  toDashboardInput,
  type FunnelChoice,
  type FunnelFilters,
} from '@/features/leads-funnel/funnelFilters';
import type { CrmAppLeadsDashboardQuery } from '@/generated/graphql/graphql';
import {
  CrmAppLeadsDashboardDocument,
  CrmAppLeadsDashboardOptionsDocument,
} from '@/graphql/leadsDashboard';
import { useGqlQuery } from '@/hooks/useGqlQuery';

export type LeadsDashboardData = CrmAppLeadsDashboardQuery['crmLeadsDashboard'];

const NO_VARS = {};
const DEFAULTS = crmLeadsDashDefaults();

/** The dashboard for a lead type (or all) and its filters, read again whenever either changes. */
export function useLeadsDashboard(
  choice: FunnelChoice,
  filters: FunnelFilters,
  fallbackError: string,
) {
  const input = useMemo(() => toDashboardInput(choice, filters), [choice, filters]);
  const variables = useMemo(() => ({ input }), [input]);
  const query = useGqlQuery(CrmAppLeadsDashboardDocument, variables, { fallbackError });
  return { ...query, dashboard: query.data?.crmLeadsDashboard ?? null };
}

/**
 * The lead sources and priorities the filter offers (crmLeadConfig). The
 * filter is optional: a failed read leaves the lists empty, it never blocks
 * the dashboard.
 */
export function useLeadsDashboardOptions(): {
  sources: readonly string[];
  priorities: readonly string[];
} {
  const { data } = useGqlQuery(CrmAppLeadsDashboardOptionsDocument, NO_VARS);
  return {
    sources: data?.crmLeadConfig.lead_sources ?? [],
    priorities: data?.crmLeadConfig.priorities ?? [],
  };
}

/** The order the sections stand in: the person's arrangement of the portal's Leads Dashboard. */
export const useLeadsDashboardOrder = () => useDashboardOrder(CRM_LEADS_DASHBOARD_ID, DEFAULTS);
