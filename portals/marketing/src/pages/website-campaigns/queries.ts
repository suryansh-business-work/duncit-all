import { gql } from '@apollo/client';
import type { WebsiteCampaign, WebsiteCampaignAnalytics, WebsiteCampaignOverview, WebsiteCampaignTemplate } from '@duncit/gql-types';
import { COMPONENT_VALUES, CONFLICT_FIELDS, LOG_FIELDS, VERSION_FIELDS } from '../website-experience/queries';

const COMPONENT_FIELDS = gql`
  fragment WebsiteCampaignComponentFields on WebsiteCampaignComponent {
    id
    type
    enabled
    placement
    values {
      ...WebsiteComponentValueFields
    }
    site_overrides {
      site
      values {
        ...WebsiteComponentValueFields
      }
    }
    pages
    exclude_pages
    devices
    trigger
    delay_seconds
    scroll_percent
    frequency
    frequency_hours
    max_views
    dismissible
    dismiss_hours
    suppress_after_conversion
  }
  ${COMPONENT_VALUES}
`;

/** What every list and header shows of a campaign. */
const SUMMARY_FIELDS = gql`
  fragment WebsiteCampaignSummaryFields on WebsiteCampaign {
    id
    name
    description
    objective
    sites
    starts_at
    ends_at
    timezone
    priority
    utm_campaign
    goal
    status
    version
    live_version
    has_unpublished_changes
    live_starts_at
    live_ends_at
    has_history
    winner_variant
    created_by
    created_at
    updated_by
    updated_at
    published_at
  }
`;

const CAMPAIGN_FIELDS = gql`
  fragment WebsiteCampaignFields on WebsiteCampaign {
    ...WebsiteCampaignSummaryFields
    components {
      ...WebsiteCampaignComponentFields
    }
    variants {
      key
      name
      weight
      overrides {
        component_id
        values {
          ...WebsiteComponentValueFields
        }
      }
    }
  }
  ${SUMMARY_FIELDS}
  ${COMPONENT_FIELDS}
`;

export interface CampaignData {
  record: WebsiteCampaign | null;
}

export const WEBSITE_CAMPAIGN = gql`
  query WebsiteCampaign($id: ID!) {
    record: websiteCampaign(id: $id) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const WEBSITE_CAMPAIGNS_TABLE = gql`
  query WebsiteCampaignsTable($query: TableQueryInput) {
    websiteCampaignsTable(query: $query) {
      total
      page
      page_size
      rows {
        ...WebsiteCampaignSummaryFields
        components {
          id
          type
          enabled
        }
      }
    }
  }
  ${SUMMARY_FIELDS}
`;

export interface CampaignOverviewData {
  websiteCampaignOverview: WebsiteCampaignOverview;
}

export const WEBSITE_CAMPAIGN_OVERVIEW = gql`
  query WebsiteCampaignOverview {
    websiteCampaignOverview {
      draft
      scheduled
      active
      paused
      expired
      archived
      impressions_30d
      clicks_30d
      conversions_30d
      running {
        ...WebsiteCampaignSummaryFields
      }
      upcoming {
        ...WebsiteCampaignSummaryFields
      }
      ending {
        ...WebsiteCampaignSummaryFields
      }
    }
  }
  ${SUMMARY_FIELDS}
`;

export const WEBSITE_CAMPAIGN_CALENDAR = gql`
  query WebsiteCampaignCalendar($from: String!, $to: String!) {
    entries: websiteCampaignCalendar(from: $from, to: $to) {
      id
      name
      sites
      status
      starts_at
      ends_at
    }
  }
`;

export interface CampaignTemplatesData {
  websiteCampaignTemplates: WebsiteCampaignTemplate[];
}

export const WEBSITE_CAMPAIGN_TEMPLATES = gql`
  query WebsiteCampaignTemplates($site: WebsiteNavSite) {
    websiteCampaignTemplates(site: $site) {
      key
      name
      description
      objective
      sites
      components {
        ...WebsiteCampaignComponentFields
      }
    }
  }
  ${COMPONENT_FIELDS}
`;

export const VALIDATE_WEBSITE_CAMPAIGN = gql`
  query ValidateWebsiteCampaign($id: ID, $input: WebsiteCampaignInput) {
    validation: validateWebsiteCampaign(id: $id, input: $input) {
      ok
      issues {
        path
        message
      }
      conflicts {
        ...WebsiteConflictFields
      }
    }
  }
  ${CONFLICT_FIELDS}
`;

export interface CampaignAnalyticsData {
  websiteCampaignAnalytics: WebsiteCampaignAnalytics;
}

const FIGURES = gql`
  fragment WebsiteCampaignFigureFields on WebsiteCampaignFigures {
    key
    label
    impressions
    unique_impressions
    clicks
    cta_clicks
    dismissals
    submissions
    conversions
    ctr
    conversion_rate
  }
`;

export const WEBSITE_CAMPAIGN_ANALYTICS = gql`
  query WebsiteCampaignAnalytics($input: WebsiteExperienceAnalyticsInput) {
    websiteCampaignAnalytics(input: $input) {
      from
      to
      totals {
        ...WebsiteCampaignFigureFields
      }
      by_campaign {
        ...WebsiteCampaignFigureFields
      }
      by_site {
        ...WebsiteCampaignFigureFields
      }
      by_page {
        ...WebsiteCampaignFigureFields
      }
      by_device {
        ...WebsiteCampaignFigureFields
      }
      by_component {
        ...WebsiteCampaignFigureFields
      }
      by_variant {
        ...WebsiteCampaignFigureFields
      }
      by_day {
        ...WebsiteCampaignFigureFields
      }
    }
  }
  ${FIGURES}
`;

export const WEBSITE_CAMPAIGN_LEADS_TABLE = gql`
  query WebsiteCampaignLeadsTable($query: TableQueryInput) {
    websiteCampaignLeadsTable(query: $query) {
      total
      page
      page_size
      rows {
        id
        campaign_id
        campaign_name
        component_id
        variant
        site
        path
        device
        lead_type
        name
        email
        phone
        city
        message
        outcome
        crm_lead_id
        crm_url
        failure
        utm_source
        utm_medium
        utm_campaign
        created_at
      }
    }
  }
`;

export const WEBSITE_CAMPAIGN_VERSIONS = gql`
  query WebsiteCampaignVersions($id: ID!) {
    versions: websiteCampaignVersions(id: $id) {
      ...WebsiteVersionFields
    }
  }
  ${VERSION_FIELDS}
`;

export const WEBSITE_CAMPAIGN_LOGS_TABLE = gql`
  query WebsiteCampaignLogsTable($query: TableQueryInput) {
    websiteCampaignLogsTable(query: $query) {
      total
      page
      page_size
      rows {
        ...WebsiteLogFields
      }
    }
  }
  ${LOG_FIELDS}
`;

export const CREATE_WEBSITE_CAMPAIGN = gql`
  mutation CreateWebsiteCampaign($input: WebsiteCampaignInput!, $template: String, $client_key: String) {
    record: createWebsiteCampaign(input: $input, template: $template, client_key: $client_key) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const UPDATE_WEBSITE_CAMPAIGN = gql`
  mutation UpdateWebsiteCampaign($id: ID!, $expected_version: Int!, $input: WebsiteCampaignInput!) {
    record: updateWebsiteCampaign(id: $id, expected_version: $expected_version, input: $input) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const DUPLICATE_WEBSITE_CAMPAIGN = gql`
  mutation DuplicateWebsiteCampaign($id: ID!) {
    record: duplicateWebsiteCampaign(id: $id) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const PUBLISH_WEBSITE_CAMPAIGN = gql`
  mutation PublishWebsiteCampaign($id: ID!, $expected_version: Int!, $accept_conflicts: Boolean) {
    record: publishWebsiteCampaign(id: $id, expected_version: $expected_version, accept_conflicts: $accept_conflicts) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const SCHEDULE_WEBSITE_CAMPAIGN = gql`
  mutation ScheduleWebsiteCampaign($id: ID!, $expected_version: Int!, $starts_at: String!, $ends_at: String, $accept_conflicts: Boolean) {
    record: scheduleWebsiteCampaign(id: $id, expected_version: $expected_version, starts_at: $starts_at, ends_at: $ends_at, accept_conflicts: $accept_conflicts) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const PAUSE_WEBSITE_CAMPAIGN = gql`
  mutation PauseWebsiteCampaign($id: ID!, $expected_version: Int!) {
    record: pauseWebsiteCampaign(id: $id, expected_version: $expected_version) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const RESUME_WEBSITE_CAMPAIGN = gql`
  mutation ResumeWebsiteCampaign($id: ID!, $expected_version: Int!) {
    record: resumeWebsiteCampaign(id: $id, expected_version: $expected_version) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const ARCHIVE_WEBSITE_CAMPAIGN = gql`
  mutation ArchiveWebsiteCampaign($id: ID!, $expected_version: Int!) {
    record: archiveWebsiteCampaign(id: $id, expected_version: $expected_version) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const ROLLBACK_WEBSITE_CAMPAIGN = gql`
  mutation RollbackWebsiteCampaign($id: ID!, $expected_version: Int!, $to_version: Int!) {
    record: rollbackWebsiteCampaign(id: $id, expected_version: $expected_version, to_version: $to_version) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const SET_WEBSITE_CAMPAIGN_WINNER = gql`
  mutation SetWebsiteCampaignWinner($id: ID!, $expected_version: Int!, $variant: String) {
    record: setWebsiteCampaignWinner(id: $id, expected_version: $expected_version, variant: $variant) {
      ...WebsiteCampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const DELETE_WEBSITE_CAMPAIGN_DRAFT = gql`
  mutation DeleteWebsiteCampaignDraft($id: ID!) {
    deleteWebsiteCampaignDraft(id: $id)
  }
`;
