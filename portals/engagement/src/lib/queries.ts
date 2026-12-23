import { gql } from '@apollo/client';
import type {
  EngagementAudienceInput,
  EngagementAudienceResult,
  EngagementCall,
  EngagementDashboard,
  EngagementPartner,
  EngagementPartnerActivity,
  EngagementPartnerIssues,
  EngagementPartnerKind,
  EngagementPartnerPods,
  EngagementSettings,
  EngagementSettingsInput,
  LogEngagementCallInput,
} from '@duncit/gql-types';

export type { EngagementPartner, EngagementPartnerKind };

/** The kinds the console tabs over, in the order the desk reads them. */
export const PARTNER_KINDS: readonly EngagementPartnerKind[] = ['HOST', 'VENUE', 'CLUB_ADMIN', 'BRAND'];

/** One partner's row: the same fields in the table and the drawer. */
const PARTNER_FIELDS = `
  id kind ref_id ref_no user_id name phone email city is_active onboarded_at
  pods_total pods_conducted pods_upcoming pods_last_30d last_pod_at next_pod_at clubs_count
  units_sold orders_count revenue last_sale_at
  last_seen_at platforms events_30d sessions_30d last_event_at
  errors_30d open_tickets tickets_total reports_total
  calls_count last_contacted_at last_activity_at inactive
`;

/** Engagement > Partners (DUNCIT TABLE CONTRACT v1). */
export const ENGAGEMENT_PARTNERS_TABLE = gql`
  query EngagementPartnersTable($query: TableQueryInput, $inactive_only: Boolean) {
    engagementPartnersTable(query: $query, inactive_only: $inactive_only) {
      total
      page
      page_size
      rows { ${PARTNER_FIELDS} }
    }
  }
`;

export const ENGAGEMENT_PARTNER = gql`
  query EngagementPartner($id: ID!) {
    engagementPartner(id: $id) { ${PARTNER_FIELDS} }
  }
`;

const KIND_STATS = 'kind partners inactive pods_total pods_conducted pods_last_30d units_sold revenue open_tickets never_contacted';

export const ENGAGEMENT_DASHBOARD = gql`
  query EngagementDashboard {
    engagementDashboard {
      kinds { ${KIND_STATS} }
      total { ${KIND_STATS} }
      inactive_after_days
      refreshed_at
    }
  }
`;

export const ENGAGEMENT_PARTNER_PODS = gql`
  query EngagementPartnerPods($id: ID!) {
    engagementPartnerPods(id: $id) {
      pods { id title starts_at completed_at attendees }
      months { month total conducted }
      products { id name units revenue }
    }
  }
`;

export const ENGAGEMENT_PARTNER_ACTIVITY = gql`
  query EngagementPartnerActivity($id: ID!) {
    engagementPartnerActivity(id: $id) {
      events { id type name screen platform at }
      sessions { id started_at ended_at events clicks errors platform }
      days { date events }
      top_screens { screen views }
    }
  }
`;

export const ENGAGEMENT_PARTNER_ISSUES = gql`
  query EngagementPartnerIssues($id: ID!) {
    engagementPartnerIssues(id: $id) {
      logs { id level page component platform message at }
      tickets { id subject status priority category created_at last_message_at }
      reports { id impact status message page_url created_at }
    }
  }
`;

export const ENGAGEMENT_PARTNER_CALLS = gql`
  query EngagementPartnerCalls($id: ID!) {
    engagementPartnerCalls(id: $id) { id type status target notes duration_seconds recording_url created_at by }
  }
`;

export const ENGAGEMENT_SETTINGS = gql`
  query EngagementSettings {
    engagementSettings { inactive_after_days highlight_inactive updated_at }
  }
`;

export const UPDATE_ENGAGEMENT_SETTINGS = gql`
  mutation UpdateEngagementSettings($input: EngagementSettingsInput!) {
    updateEngagementSettings(input: $input) { inactive_after_days highlight_inactive updated_at }
  }
`;

export const REFRESH_ENGAGEMENT_PARTNERS = gql`
  mutation RefreshEngagementPartners {
    refreshEngagementPartners
  }
`;

export const LOG_ENGAGEMENT_CALL = gql`
  mutation LogEngagementCall($input: LogEngagementCallInput!) {
    logEngagementCall(input: $input) { id }
  }
`;

export const START_ENGAGEMENT_CALL = gql`
  mutation StartEngagementCall($partner_id: ID!) {
    startEngagementCall(partner_id: $partner_id) { id }
  }
`;

export const CREATE_ENGAGEMENT_AUDIENCE = gql`
  mutation CreateEngagementAudience($input: EngagementAudienceInput!) {
    createEngagementAudience(input: $input) { list_id name added skipped }
  }
`;

export interface DashboardData {
  engagementDashboard: EngagementDashboard;
}
export interface PartnerData {
  engagementPartner: EngagementPartner;
}
export interface PodsData {
  engagementPartnerPods: EngagementPartnerPods;
}
export interface ActivityData {
  engagementPartnerActivity: EngagementPartnerActivity;
}
export interface IssuesData {
  engagementPartnerIssues: EngagementPartnerIssues;
}
export interface CallsData {
  engagementPartnerCalls: EngagementCall[];
}
export interface SettingsData {
  engagementSettings: EngagementSettings;
}
export interface UpdateSettingsData {
  updateEngagementSettings: EngagementSettings;
}
export interface UpdateSettingsVars {
  input: EngagementSettingsInput;
}
export interface RefreshData {
  refreshEngagementPartners: number;
}
export interface LogCallVars {
  input: LogEngagementCallInput;
}
export interface StartCallVars {
  partner_id: string;
}
export interface AudienceData {
  createEngagementAudience: EngagementAudienceResult;
}
export interface AudienceVars {
  input: EngagementAudienceInput;
}
export interface IdVars {
  id: string;
}
