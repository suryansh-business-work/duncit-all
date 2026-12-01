import { gql } from '@apollo/client';
import type { WebsiteOccasion, WebsiteOccasionAnalytics, WebsiteOccasionOverview, WebsiteOccasionTemplate, WebsiteOccasionType } from '@duncit/gql-types';
import { COMPONENT_VALUES, CONFLICT_FIELDS, LOG_FIELDS, VERSION_FIELDS } from '../website-experience/queries';

const COMPONENT_FIELDS = gql`
  fragment WebsiteOccasionComponentFields on WebsiteOccasionComponent {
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
  }
  ${COMPONENT_VALUES}
`;

/** What every list and header shows of an occasion. */
const SUMMARY_FIELDS = gql`
  fragment WebsiteOccasionSummaryFields on WebsiteOccasion {
    id
    name
    occasion_type
    description
    sites
    pages
    exclude_pages
    starts_at
    ends_at
    timezone
    recurrence
    windows {
      starts_at
      ends_at
    }
    current_window {
      starts_at
      ends_at
    }
    priority
    enabled
    status
    version
    live_version
    has_unpublished_changes
    has_history
    created_by
    created_at
    updated_by
    updated_at
    published_at
  }
`;

const OCCASION_FIELDS = gql`
  fragment WebsiteOccasionFields on WebsiteOccasion {
    ...WebsiteOccasionSummaryFields
    components {
      ...WebsiteOccasionComponentFields
    }
  }
  ${SUMMARY_FIELDS}
  ${COMPONENT_FIELDS}
`;

export interface OccasionData {
  record: WebsiteOccasion | null;
}

export const WEBSITE_OCCASION = gql`
  query WebsiteOccasion($id: ID!) {
    record: websiteOccasion(id: $id) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const WEBSITE_OCCASIONS_TABLE = gql`
  query WebsiteOccasionsTable($query: TableQueryInput) {
    websiteOccasionsTable(query: $query) {
      total
      page
      page_size
      rows {
        ...WebsiteOccasionSummaryFields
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

export interface OccasionOverviewData {
  websiteOccasionOverview: WebsiteOccasionOverview;
}

export const WEBSITE_OCCASION_OVERVIEW = gql`
  query WebsiteOccasionOverview {
    websiteOccasionOverview {
      draft
      scheduled
      active
      paused
      expired
      archived
      eligible_visits_30d
      impressions_30d
      interactions_30d
      running {
        ...WebsiteOccasionSummaryFields
      }
      upcoming {
        ...WebsiteOccasionSummaryFields
      }
    }
  }
  ${SUMMARY_FIELDS}
`;

export const WEBSITE_OCCASION_CALENDAR = gql`
  query WebsiteOccasionCalendar($from: String!, $to: String!) {
    entries: websiteOccasionCalendar(from: $from, to: $to) {
      id
      name
      sites
      status
      starts_at
      ends_at
    }
  }
`;

export interface OccasionTypesData {
  websiteOccasionTypes: WebsiteOccasionType[];
}

export const WEBSITE_OCCASION_TYPES = gql`
  query WebsiteOccasionTypes {
    websiteOccasionTypes {
      key
      name
      movable
    }
  }
`;

export interface OccasionTemplatesData {
  websiteOccasionTemplates: WebsiteOccasionTemplate[];
}

export const WEBSITE_OCCASION_TEMPLATES = gql`
  query WebsiteOccasionTemplates {
    websiteOccasionTemplates {
      key
      name
      description
      occasion_type
      components {
        ...WebsiteOccasionComponentFields
      }
    }
  }
  ${COMPONENT_FIELDS}
`;

export const VALIDATE_WEBSITE_OCCASION = gql`
  query ValidateWebsiteOccasion($id: ID, $input: WebsiteOccasionInput) {
    validation: validateWebsiteOccasion(id: $id, input: $input) {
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

export interface OccasionAnalyticsData {
  websiteOccasionAnalytics: WebsiteOccasionAnalytics;
}

const FIGURES = gql`
  fragment WebsiteOccasionFigureFields on WebsiteOccasionFigures {
    key
    label
    eligible_visits
    impressions
    unique_impressions
    interactions
    cta_clicks
    dismissals
  }
`;

export const WEBSITE_OCCASION_ANALYTICS = gql`
  query WebsiteOccasionAnalytics($input: WebsiteExperienceAnalyticsInput) {
    websiteOccasionAnalytics(input: $input) {
      from
      to
      totals {
        ...WebsiteOccasionFigureFields
      }
      by_occasion {
        ...WebsiteOccasionFigureFields
      }
      by_site {
        ...WebsiteOccasionFigureFields
      }
      by_device {
        ...WebsiteOccasionFigureFields
      }
      by_component {
        ...WebsiteOccasionFigureFields
      }
      by_day {
        ...WebsiteOccasionFigureFields
      }
      durations {
        id
        name
        hours
      }
    }
  }
  ${FIGURES}
`;

export const WEBSITE_OCCASION_VERSIONS = gql`
  query WebsiteOccasionVersions($id: ID!) {
    versions: websiteOccasionVersions(id: $id) {
      ...WebsiteVersionFields
    }
  }
  ${VERSION_FIELDS}
`;

export const WEBSITE_OCCASION_LOGS_TABLE = gql`
  query WebsiteOccasionLogsTable($query: TableQueryInput) {
    websiteOccasionLogsTable(query: $query) {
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

export const CREATE_WEBSITE_OCCASION = gql`
  mutation CreateWebsiteOccasion($input: WebsiteOccasionInput!, $template: String, $client_key: String) {
    record: createWebsiteOccasion(input: $input, template: $template, client_key: $client_key) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const UPDATE_WEBSITE_OCCASION = gql`
  mutation UpdateWebsiteOccasion($id: ID!, $expected_version: Int!, $input: WebsiteOccasionInput!) {
    record: updateWebsiteOccasion(id: $id, expected_version: $expected_version, input: $input) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const DUPLICATE_WEBSITE_OCCASION = gql`
  mutation DuplicateWebsiteOccasion($id: ID!) {
    record: duplicateWebsiteOccasion(id: $id) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const PUBLISH_WEBSITE_OCCASION = gql`
  mutation PublishWebsiteOccasion($id: ID!, $expected_version: Int!, $accept_conflicts: Boolean) {
    record: publishWebsiteOccasion(id: $id, expected_version: $expected_version, accept_conflicts: $accept_conflicts) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const SCHEDULE_WEBSITE_OCCASION = gql`
  mutation ScheduleWebsiteOccasion($id: ID!, $expected_version: Int!, $starts_at: String!, $ends_at: String!, $accept_conflicts: Boolean) {
    record: scheduleWebsiteOccasion(id: $id, expected_version: $expected_version, starts_at: $starts_at, ends_at: $ends_at, accept_conflicts: $accept_conflicts) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const SET_WEBSITE_OCCASION_ENABLED = gql`
  mutation SetWebsiteOccasionEnabled($id: ID!, $expected_version: Int!, $enabled: Boolean!) {
    record: setWebsiteOccasionEnabled(id: $id, expected_version: $expected_version, enabled: $enabled) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const PAUSE_WEBSITE_OCCASION = gql`
  mutation PauseWebsiteOccasion($id: ID!, $expected_version: Int!) {
    record: pauseWebsiteOccasion(id: $id, expected_version: $expected_version) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const RESUME_WEBSITE_OCCASION = gql`
  mutation ResumeWebsiteOccasion($id: ID!, $expected_version: Int!) {
    record: resumeWebsiteOccasion(id: $id, expected_version: $expected_version) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const ARCHIVE_WEBSITE_OCCASION = gql`
  mutation ArchiveWebsiteOccasion($id: ID!, $expected_version: Int!) {
    record: archiveWebsiteOccasion(id: $id, expected_version: $expected_version) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const ROLLBACK_WEBSITE_OCCASION = gql`
  mutation RollbackWebsiteOccasion($id: ID!, $expected_version: Int!, $to_version: Int!) {
    record: rollbackWebsiteOccasion(id: $id, expected_version: $expected_version, to_version: $to_version) {
      ...WebsiteOccasionFields
    }
  }
  ${OCCASION_FIELDS}
`;

export const DELETE_WEBSITE_OCCASION_DRAFT = gql`
  mutation DeleteWebsiteOccasionDraft($id: ID!) {
    deleteWebsiteOccasionDraft(id: $id)
  }
`;
