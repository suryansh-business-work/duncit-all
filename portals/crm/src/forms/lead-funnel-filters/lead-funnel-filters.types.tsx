import type { LeadFunnelFilterValues } from './lead-funnel-filters.schema';

/** One CRM team member the Assigned to filter offers. */
export interface FunnelAssigneeOption {
  id: string;
  label: string;
}

export interface LeadFunnelFiltersFormProps {
  /** The filters the funnel is drawn with now; the form starts from them. */
  value: LeadFunnelFilterValues;
  /** crmLeadConfig.lead_sources. */
  leadSources: readonly string[];
  assignees: readonly FunnelAssigneeOption[];
  /** crmLeadConfig.priorities; given, the form offers a Priority filter too (the Leads Dashboard). */
  priorities?: readonly string[];
  /** Called with valid filters on Apply, and with no filters on Clear filters. */
  onApply: (values: LeadFunnelFilterValues) => void;
}

export type { LeadFunnelFilterValues };
