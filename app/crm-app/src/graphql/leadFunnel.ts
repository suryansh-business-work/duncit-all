import { gql } from '@/generated/graphql';

/** CRM › Leads › CRM Leads Funnel — the portal page's read, for every lead type or one. */
export const CrmAppLeadFunnelDocument = gql(`
  query CrmAppLeadFunnel($input: CrmLeadFunnelInput) {
    crmLeadFunnel(input: $input) {
      entity_type
      bottleneck
      truncated
      generated_at
      stages {
        id name tone phase outcome probability target_days current reached
        conversion_from_previous conversion_from_top drop_off lost_here stale avg_days_in_stage
      }
      lost { name tone count }
      totals {
        leads open won lost unstaged stale win_rate conversion_rate expected_wins avg_days_to_win
      }
      by_type { entity_type leads open won lost conversion_rate truncated }
    }
  }
`);

/** The funnel's AI reading: nothing is changed, the same filters as the funnel. */
export const CrmAppLeadFunnelInsightsDocument = gql(`
  mutation CrmAppLeadFunnelInsights($input: CrmLeadFunnelInput) {
    crmLeadFunnelInsights(input: $input) {
      summary
      bottleneck
      risks
      generated_at
      actions { title detail stage priority }
    }
  }
`);

/** The funnel filter's lead sources (the portal's useCrmConfig list). */
export const CrmAppFunnelSourcesDocument = gql(`
  query CrmAppFunnelSources {
    crmLeadConfig { lead_sources }
  }
`);
