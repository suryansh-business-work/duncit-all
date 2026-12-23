import { gql } from '@apollo/client';

/** Every Slack alert Support, Finance, Onboarding and Venues posted or tried to, as a server-side table page. */
export const SLACK_ALERT_LOGS = gql`
  query SlackAlertLogs($query: TableQueryInput) {
    slackAlertLogs(query: $query) {
      total
      page
      page_size
      rows {
        id
        event
        portal
        status
        channel_name
        permalink
        error
        reference
        title
        summary
        link_url
        created_at
      }
    }
  }
`;

/** The counts above the table. */
export const SLACK_ALERT_LOG_SUMMARY = gql`
  query SlackAlertLogSummary {
    slackAlertLogSummary {
      total
      sent
      failed
      support
      finance
      onboarding
      venues
    }
  }
`;
