/**
 * @duncit/slack/mui — the MUI face of Slack alerts, for the Support and
 * Finance portals.
 *
 * Behind a subpath so anything importing only the framework-free root (the
 * native app, other packages) never has to resolve @mui, @apollo or react-hook-form.
 */
export { SlackAlertRouteCard } from './SlackAlertRouteCard';
export type { SlackAlertRouteCardProps } from './SlackAlertRouteCard';
export { SlackAlertEventRow } from './SlackAlertEventRow';
export type { SlackAlertEventRowProps } from './SlackAlertEventRow';
export { SEND_SLACK_ALERT_TEST, SLACK_ALERT_SETTINGS, UPDATE_SLACK_ALERT_ROUTES } from './queries';
export { useSlackAlertRoutes } from './useSlackAlertRoutes';
export type { SlackAlertFormValues } from './useSlackAlertRoutes';
export { SLACK_ALERTS_FALLBACK_FLAT, useTranslation as useSlackAlertsTranslation } from './useTranslation';
