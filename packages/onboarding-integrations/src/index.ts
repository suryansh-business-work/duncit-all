/**
 * `@duncit/onboarding-integrations` — Onboarding APIs & Integrations for the
 * portals. The Onboarding portal mounts every tab plus the logs page; the
 * Developers portal mounts the same workspace without the event channels
 * (applicant messaging stays with the onboarding team).
 */
export { default as OnboardingIntegrationsWorkspace, WORKSPACE_TABS, type WorkspaceTab } from './Workspace';
export { default as IntegrationLogsTable } from './logs/IntegrationLogsTable';
export { default as IntegrationLogsPage } from './logs/IntegrationLogsPage';
export { default as CheckList } from './CheckList';
export { scopeLabel, eventLabel } from './labels';
export { useTranslation as useOnboardingIntegrationsTranslation, fallbackT as onboardingIntegrationsFallbackT } from './i18n';
export { LIMITS, MESSAGE_PLACEHOLDERS, statusTone, prettyJson, kindLabel, logKindLabel } from './labels';
export { makeApiClientSchema, API_CLIENT_DEFAULTS, type ApiClientValues } from './integrations/api-client-form';
export { makeCallbackHookSchema, hookValuesFrom, type CallbackHookValues } from './hooks/callback-hook-form';
export { makeChannelMapSchema, channelValuesFrom, type ChannelMapValues } from './channels/channel-map-form';
export { isJsonObject, paramsTemplate } from './api/api-test';
export type { ApiCatalogue, ApiEndpoint, CallbackHook, ChannelSettings, Integration, IntegrationLog } from './types';
