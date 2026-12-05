import { gql } from '@/generated/graphql';

/** CRM › Leads › Leads Dashboard — the portal page's one read, every widget counted on the server. */
export const CrmAppLeadsDashboardDocument = gql(`
  query CrmAppLeadsDashboard($input: CrmLeadsDashboardInput) {
    crmLeadsDashboard(input: $input) {
      entity_type
      grand_total
      totals {
        total open won lost conversion_rate win_rate unassigned high_priority overdue_follow_ups scored qualified avg_quality_score
      }
      whatsapp {
        total replied converted not_interested
        by_stage { key count }
      }
      by_type { entity_type total open won lost conversion_rate avg_quality_score }
      trend_bucket
      trend {
        period total won
        by_type { entity_type count }
      }
      stages { name tone outcome count }
      priorities { key count }
      sources { key count }
      cities { key count }
      quality_bands { key count }
      follow_ups { key count }
      ages { key count }
      contact { with_phone with_email with_instagram with_website }
      owners { id name total open won overdue }
      generated_at
    }
  }
`);

/** The dashboard filter's lead sources and priorities (the portal's useCrmConfig lists). */
export const CrmAppLeadsDashboardOptionsDocument = gql(`
  query CrmAppLeadsDashboardOptions {
    crmLeadConfig { lead_sources priorities }
  }
`);
