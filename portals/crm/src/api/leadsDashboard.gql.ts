import { gql } from '@apollo/client';
import type { CrmLeadsDashboard } from '@duncit/gql-types';

/**
 * CRM › Leads › Leads Dashboard. One read answers every widget, counted on the
 * server, so the page never downloads the leads themselves. Slices are read
 * without ids on purpose: the same key carries different counts under each
 * filter.
 */
export const LEADS_DASHBOARD = gql`
  query CrmLeadsDashboard($input: CrmLeadsDashboardInput) {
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
      owners { owner_id: id name total open won overdue }
      generated_at
    }
  }
`;

/** The owner's id is read as owner_id, so the cache never merges one filter's counts into another's. */
export type DashboardOwner = Omit<CrmLeadsDashboard['owners'][number], 'id'> & { owner_id: string };
export type LeadsDashboard = Omit<CrmLeadsDashboard, 'owners'> & { owners: DashboardOwner[] };
export type DashboardSlice = LeadsDashboard['priorities'][number];
export type DashboardTrendPoint = LeadsDashboard['trend'][number];
export type DashboardTypeRow = LeadsDashboard['by_type'][number];
export type DashboardStage = LeadsDashboard['stages'][number];
