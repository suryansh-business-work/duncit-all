import { gql } from '@/generated/graphql';

/**
 * The CRM portal Dashboard's read: every venue and host lead, with only the
 * fields the counts use (stage, priority, created date, super category and
 * services) — the same two lists the portal's dashboard reads.
 */
export const CrmAppDashboardDocument = gql(`
  query CrmAppDashboard {
    venueLeads(filter: {}) { ...DashboardVenue }
    hostLeads(filter: {}) { ...DashboardHost }
  }
  fragment DashboardVenue on VenueLead { id lead_status priority created_at super_category_id super_category { name } services_offered { service custom_name } }
  fragment DashboardHost on HostLead { id lead_status priority created_at super_category_id super_category { name } services_offered { service custom_name } }
`);

/** The person's own arrangement of the dashboard, the one the portal saves and shows. */
export const CrmAppDashboardLayoutDocument = gql(`
  query CrmAppDashboardLayout($dashboard_id: ID!) {
    myDashboardLayout(dashboard_id: $dashboard_id) {
      items { widget_id x y w h }
    }
  }
`);

export const CrmAppSaveDashboardLayoutDocument = gql(`
  mutation CrmAppSaveDashboardLayout($dashboard_id: ID!, $items: [DashboardLayoutItemInput!]!) {
    saveDashboardLayout(dashboard_id: $dashboard_id, items: $items) {
      items { widget_id x y w h }
    }
  }
`);

export const CrmAppResetDashboardLayoutDocument = gql(`
  mutation CrmAppResetDashboardLayout($dashboard_id: ID!) {
    resetDashboardLayout(dashboard_id: $dashboard_id)
  }
`);
