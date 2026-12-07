import { gql } from '@apollo/client';

/**
 * The Slack alert settings operations the Support and Finance portals send.
 *
 * Written as `gql` templates here, not built from SDL strings, so the MCP
 * portal-parity test reads them as part of both consoles: whatever these
 * screens can do, the console's MCP connector must be able to do too.
 */
const SETTINGS_FIELDS = gql`
  fragment SlackAlertSettingsFields on SlackAlertSettings {
    portal
    slack_configured
    error
    channels {
      id
      name
      is_private
      is_member
    }
    routes {
      event
      channel_id
      channel_name
      updated_at
    }
  }
`;

export const SLACK_ALERT_SETTINGS = gql`
  query SlackAlertSettings($portal: SlackAlertPortal!) {
    slackAlertSettings(portal: $portal) {
      ...SlackAlertSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_SLACK_ALERT_ROUTES = gql`
  mutation UpdateSlackAlertRoutes($portal: SlackAlertPortal!, $routes: [SlackAlertRouteInput!]!) {
    updateSlackAlertRoutes(portal: $portal, routes: $routes) {
      ...SlackAlertSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const SEND_SLACK_ALERT_TEST = gql`
  mutation SendSlackAlertTest($portal: SlackAlertPortal!, $event: SlackAlertEvent!) {
    sendSlackAlertTest(portal: $portal, event: $event) {
      ok
      channel
      ts
    }
  }
`;
